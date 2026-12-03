import { v4 as uuidv4 } from 'uuid';
import { processAnamnesisTurn, generateSoapReport } from '../services/aiService.js';
import { 
  syncSessionToSupabase, 
  fetchHistoryFromSupabase, 
  fetchSessionDetailFromSupabase,
  upsertPatient,
  fetchPatientDetail,
  findExistingPatientForProvider
} from '../services/supabaseService.js';

// In-memory cache untuk performa tinggi selama sesi aktif
const sessions = new Map();

const DEFAULT_GREETING = 'Halo, selamat datang di sesi anamnesis klinis. Apa keluhan utama yang dirasakan pasien hari ini?';

function getProviderCreditBlock(req) {
  if (req.provider?.is_suspended === true) {
    return {
      status: 403,
      body: {
        success: false,
        message: 'Akun praktek Anda sedang disuspend oleh Admin Platform. Layanan AI Co-Pilot dinonaktifkan sementara.'
      }
    };
  }
  const credits = req.provider?.ai_credits;
  if (req.provider && credits !== undefined && credits !== null && Number(credits) <= 0) {
    return {
      status: 402,
      body: {
        success: false,
        code: 'INSUFFICIENT_AI_CREDITS',
        message:
          'Saldo Kredit AI Co-Pilot Anda habis (0 kredit). Silakan ajukan top-up atau tukar voucher di tab Kredit AI pada Dashboard Praktek.'
      }
    };
  }
  return null;
}

async function isSessionAlreadyCharged(req, session) {
  if (session?.creditCharged) return true;
  if (!req.provider?.id || !session?.sessionId) return false;

  try {
    const { data } = await req.db
      .from('ai_credit_ledger')
      .select('id')
      .eq('provider_id', req.provider.id)
      .eq('reference_id', session.sessionId)
      .lt('delta', 0)
      .limit(1)
      .maybeSingle();

    if (data?.id) {
      session.creditCharged = true;
      return true;
    }
  } catch {
    // Non-blocking bila tabel ledger belum tersedia
  }
  return false;
}

async function chargeSessionCreditOnce(req, session) {
  const remainingCredits = req.provider?.ai_credits;
  if (!req.provider || remainingCredits === undefined || remainingCredits === null) {
    return null;
  }
  if (await isSessionAlreadyCharged(req, session)) {
    return Number(remainingCredits);
  }

  let currentBalance = Number(remainingCredits);
  try {
    const { data: freshProv } = await req.db
      .from('providers')
      .select('ai_credits')
      .eq('id', req.provider.id)
      .maybeSingle();
    if (freshProv && freshProv.ai_credits !== undefined && freshProv.ai_credits !== null) {
      currentBalance = Number(freshProv.ai_credits);
    }
  } catch {
    // Gunakan snapshot req.provider.ai_credits
  }

  const nextCreditsBalance = Math.max(0, currentBalance - 1);
  const { error: creditErr } = await req.db
    .from('providers')
    .update({ ai_credits: nextCreditsBalance, updated_at: new Date().toISOString() })
    .eq('id', req.provider.id);

  if (!creditErr) {
    session.creditCharged = true;
    req.provider.ai_credits = nextCreditsBalance;
    try {
      await req.db.from('ai_credit_ledger').insert({
        provider_id: req.provider.id,
        delta: -1,
        balance_after: nextCreditsBalance,
        reason: `Pemakaian 1 Sesi AI Co-Pilot (${session.patientInfo?.name || 'Pasien'})`,
        reference_id: session.sessionId
      });
    } catch {
      // Non-blocking jika tabel ledger belum dimigrasikan
    }
    return nextCreditsBalance;
  }

  return currentBalance;
}

/**
 * Memulai sesi wawancara klinis baru (dengan opsional data registrasi pasien, booking, & tanda vital)
 */
export async function startSession(req, res) {
  try {
    const { patientId, patientData, vitalSigns, bookingId, initialComplaint } = req.body || {};
    const sessionId = 'ses_' + uuidv4().substring(0, 8);
    const providerId = req.provider?.id || null;
    const dbOpts = { db: req.db, providerId };

    const creditBlock = getProviderCreditBlock(req);
    if (creditBlock) {
      return res.status(creditBlock.status).json(creditBlock.body);
    }
    const remainingCredits = req.provider?.ai_credits;

    let booking = null;
    if (bookingId) {
      let bookingQuery = req.db
        .from('bookings')
        .select('*')
        .eq('id', bookingId);
      if (providerId) {
        bookingQuery = bookingQuery.eq('provider_id', providerId);
      }
      const { data: bData } = await bookingQuery.maybeSingle();
      booking = bData || null;
    }

    let activePatient = null;

    // 1. Jika ada patientId langsung, ambil detail pasien
    if (patientId) {
      activePatient = await fetchPatientDetail(patientId, dbOpts);
    }

    // 2. Jika belum ditemukan (misal dari booking), cari pasien terdaftar milik provider agar tidak duplikat
    if (!activePatient && (booking || (patientData && patientData.name && patientData.name.trim() !== ''))) {
      activePatient = await findExistingPatientForProvider({
        db: req.db,
        providerId,
        patientId: booking?.patient_id || null,
        userId: booking?.patient_user_id || null,
        phone: patientData?.phone || booking?.patient_phone || null,
        name: patientData?.name || booking?.patient_name || null
      });
    }

    // 3. Jika benar-benar pasien baru, daftarkan ke master data pasien
    if (!activePatient) {
      const sourceName = patientData?.name || booking?.patient_name;
      if (sourceName && sourceName.trim() !== '') {
        activePatient = await upsertPatient({
          ...(patientData || {}),
          name: sourceName,
          phone: patientData?.phone || booking?.patient_phone || null,
          address: patientData?.address || booking?.patient_address || null,
          user_id: booking?.patient_user_id || null
        }, dbOpts);
      }
    }

    // Tautkan booking ke sessionId & patient_id di Supabase
    if (booking) {
      await req.db
        .from('bookings')
        .update({
          consultation_session_id: sessionId,
          patient_id: activePatient?.id || booking.patient_id || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', booking.id);
    }

    const resolvedComplaint = (initialComplaint || booking?.chief_complaint || '').trim() || null;

    // 4. Susun sapaan awal yang personal dan kontekstual
    let greeting = DEFAULT_GREETING;
    if (activePatient) {
      const panggilan = activePatient.gender === 'P' ? 'Ibu' : activePatient.gender === 'L' ? 'Bpk' : 'Sdr/i';
      const umurStr = activePatient.age ? ` (${activePatient.age} th)` : '';
      const tensiStr = vitalSigns?.systolic && vitalSigns?.diastolic ? `, tensi tercatat ${vitalSigns.systolic}/${vitalSigns.diastolic} mmHg` : '';
      const pekerjaanStr = activePatient.occupation && activePatient.occupation !== 'Umum' ? ` (${activePatient.occupation})` : '';

      if (resolvedComplaint) {
        greeting = `Halo ${panggilan}. ${activePatient.name}${umurStr}. Pemeriksaan awal telah tercatat${tensiStr}${pekerjaanStr}. Keluhan awal tercatat: "${resolvedComplaint}". Bisa diceritakan sejak kapan keluhan ini mulai dirasakan dan bagaimana sifat keluhannya?`;
      } else {
        greeting = `Halo ${panggilan}. ${activePatient.name}${umurStr}. Pemeriksaan awal telah tercatat${tensiStr}${pekerjaanStr}. Apa keluhan utama yang Anda rasakan hari ini?`;
      }
    } else if (resolvedComplaint) {
      greeting = `Keluhan awal tercatat: "${resolvedComplaint}". Bisa diceritakan sejak kapan keluhan ini mulai dirasakan dan bagaimana sifat keluhannya?`;
    }

    const sessionData = {
      sessionId,
      providerId,
      bookingId: booking?.id || bookingId || null,
      patientId: activePatient?.id || null,
      patientInfo: activePatient || null,
      vitalSigns: vitalSigns || null,
      createdAt: new Date().toISOString(),
      turn: 1,
      isConcluded: false,
      chiefComplaint: resolvedComplaint,
      history: [
        {
          role: 'assistant',
          content: greeting
        }
      ],
      liveAnalysis: {
        identifiedSymptoms: [],
        redFlagDetected: false,
        redFlagDetails: null,
        confidenceScore: 10,
        currentHypotheses: []
      },
      urgencyLevel: 'routine',
      creditCharged: false
    };

    sessions.set(sessionId, sessionData);

    // Sinkronisasi awal ke Supabase (await agar aman di Vercel Serverless)
    await syncSessionToSupabase(sessionData, dbOpts).catch(err => console.error('Supabase sync error on start:', err));

    // Kredit TIDAK dipotong saat buka tab/startSession; baru dipotong 1x saat respons AI pertama berhasil.
    return res.json({
      success: true,
      sessionId,
      turn: 1,
      greeting,
      patient: activePatient,
      vitalSigns: vitalSigns || null,
      ai_credits_remaining: remainingCredits ?? null,
      session: sessionData
    });
  } catch (error) {
    console.error('Error startSession:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

function mapDbSessionToMemory(restored, fallbackProviderId = null) {
  if (!restored) return null;
  return {
    sessionId: restored.id,
    providerId: restored.provider_id || fallbackProviderId || null,
    bookingId: restored.booking_id || null,
    patientId: restored.patient_id || null,
    patientInfo: restored.patients || null,
    vitalSigns: restored.vital_signs || null,
    createdAt: restored.created_at,
    turn: restored.turn || 1,
    isConcluded: Boolean(restored.is_concluded),
    chiefComplaint: restored.chief_complaint || null,
    history: restored.history || [],
    liveAnalysis: {
      identifiedSymptoms: restored.identified_symptoms || [],
      redFlagDetected: restored.urgency_level === 'emergency',
      redFlagDetails: null,
      confidenceScore: restored.is_concluded ? 95 : 55,
      currentHypotheses: restored.hypotheses || []
    },
    urgencyLevel: restored.urgency_level || 'routine',
    soapReport: restored.soap_report || null,
    isLocked: Boolean(restored.is_locked),
    lockedAt: restored.locked_at || null,
    lockedBy: restored.locked_by || null,
    addendums: restored.addendums || [],
    creditCharged: Boolean((restored.turn || 1) > 1 || restored.is_concluded || restored.soap_report)
  };
}

async function resolveProviderSession(req, sessionId) {
  let session = sessions.get(sessionId);
  if (session && req.provider?.id && session.providerId && session.providerId !== req.provider.id) {
    return null;
  }

  if (!session) {
    const restored = await fetchSessionDetailFromSupabase(sessionId, { db: req.db });
    if (restored) {
      if (req.provider?.id && restored.provider_id && restored.provider_id !== req.provider.id) {
        return null;
      }
      session = mapDbSessionToMemory(restored, req.provider?.id);
      sessions.set(sessionId, session);
    }
  }

  return session || null;
}

/**
 * Mengirim respon pasien dan mendapatkan evaluasi + 1 pertanyaan lanjutan
 */
export async function handleMessage(req, res) {
  try {
    const { sessionId, patientResponse } = req.body;

    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'SessionId wajib diisi.' });
    }

    const session = await resolveProviderSession(req, sessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan atau sudah berakhir. Silakan mulai sesi baru.' });
    }

    if (session.isLocked) {
      return res.status(400).json({ success: false, message: 'Rekam medis sesi ini sudah dikunci (Sign & Lock). Gunakan catatan addendum atau mulai sesi baru.' });
    }

    if (!patientResponse || typeof patientResponse !== 'string' || patientResponse.trim() === '') {
      return res.status(400).json({ success: false, message: 'Respon pasien tidak boleh kosong.' });
    }

    const alreadyCharged = await isSessionAlreadyCharged(req, session);
    if (!alreadyCharged) {
      const creditBlock = getProviderCreditBlock(req);
      if (creditBlock) {
        return res.status(creditBlock.status).json(creditBlock.body);
      }
    } else if (req.provider?.is_suspended === true) {
      return res.status(403).json({
        success: false,
        message: 'Akun praktek Anda sedang disuspend oleh Admin Platform.'
      });
    }

    const cleanResponse = patientResponse.trim();

    // Catat keluhan utama jika ini respon pertama dari pasien
    if (!session.chiefComplaint) {
      session.chiefComplaint = cleanResponse;
    }

    // Tambahkan input pasien ke riwayat
    session.history.push({
      role: 'user',
      content: cleanResponse
    });

    // Panggil AI untuk memproses giliran ini dengan konteks pasien & tensi
    const aiResult = await processAnamnesisTurn({
      conversationHistory: session.history,
      patientResponse: cleanResponse,
      patientProfile: session.patientInfo,
      vitalSigns: session.vitalSigns
    });

    const nextCreditsBalance = await chargeSessionCreditOnce(req, session);

    session.turn += 1;
    session.liveAnalysis = aiResult.liveAnalysis || session.liveAnalysis;
    session.urgencyLevel = aiResult.urgencyLevel || session.urgencyLevel;
    session.isConcluded = Boolean(aiResult.isConcluded);

    // Simpan respon AI ke riwayat
    session.history.push({
      role: 'assistant',
      content: aiResult.nextQuestion || 'Apakah ada keluhan lain yang ingin disampaikan?'
    });

    // Sinkronisasi ke Supabase (await agar aman di Vercel Serverless)
    await syncSessionToSupabase(session, { db: req.db }).catch(err => console.error('Supabase sync error on message:', err));

    return res.json({
      success: true,
      sessionId,
      turn: session.turn,
      nextQuestion: aiResult.nextQuestion,
      questionRationale: aiResult.questionRationale || null,
      liveAnalysis: session.liveAnalysis,
      urgencyLevel: session.urgencyLevel,
      isConcluded: session.isConcluded,
      ai_credits_remaining: nextCreditsBalance
    });
  } catch (error) {
    console.error('Error handleMessage:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Menyimpulkan sesi dan menghasilkan SOAP Note
 */
export async function concludeSession(req, res) {
  try {
    const { sessionId } = req.body;

    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'SessionId wajib diisi.' });
    }

    const session = await resolveProviderSession(req, sessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    }

    if (session.isLocked && session.soapReport) {
      return res.status(400).json({
        success: false,
        message: 'Resume SOAP sudah ditandatangani & dikunci. Gunakan fitur Addendum untuk catatan tambahan.'
      });
    }

    const alreadyCharged = await isSessionAlreadyCharged(req, session);
    if (!alreadyCharged) {
      const creditBlock = getProviderCreditBlock(req);
      if (creditBlock) {
        return res.status(creditBlock.status).json(creditBlock.body);
      }
    } else if (req.provider?.is_suspended === true) {
      return res.status(403).json({
        success: false,
        message: 'Akun praktek Anda sedang disuspend oleh Admin Platform.'
      });
    }

    const therapyMode = req.body?.therapyMode === 'integrative' ? 'integrative' : 'adaptive';

    const soapReport = await generateSoapReport({
      conversationHistory: session.history,
      patientProfile: session.patientInfo,
      vitalSigns: session.vitalSigns,
      providerKind: req.provider?.provider_kind || null,
      therapyMode
    });

    const nextCreditsBalance = await chargeSessionCreditOnce(req, session);

    session.isConcluded = true;
    session.soapReport = soapReport;

    // Simpan hasil final ke Supabase
    await syncSessionToSupabase(session, { db: req.db });

    return res.json({
      success: true,
      sessionId,
      soapReport,
      isLocked: Boolean(session.isLocked),
      lockedAt: session.lockedAt || null,
      lockedBy: session.lockedBy || null,
      addendums: session.addendums || [],
      ai_credits_remaining: nextCreditsBalance
    });
  } catch (error) {
    console.error('Error concludeSession:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Mengunci Resume Medis SOAP (Sign & Lock)
 */
export async function lockSession(req, res) {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'SessionId wajib diisi.' });
    }

    const lockedAt = new Date().toISOString();
    const lockedBy = req.profile?.full_name || req.provider?.name || 'Tenaga Medis';

    const session = await resolveProviderSession(req, sessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    }

    if (session.isLocked) {
      return res.json({
        success: true,
        isLocked: true,
        lockedAt: session.lockedAt || lockedAt,
        lockedBy: session.lockedBy || lockedBy
      });
    }

    session.isLocked = true;
    session.lockedAt = lockedAt;
    session.lockedBy = lockedBy;

    await syncSessionToSupabase(session, { db: req.db });

    if (session.bookingId && session.soapReport?.assessment) {
      const assessmentText =
        typeof session.soapReport.assessment === 'string'
          ? session.soapReport.assessment
          : session.soapReport.assessment?.diagnosisKerja || JSON.stringify(session.soapReport.assessment);
      await req.db
        .from('bookings')
        .update({
          notes: `Diagnosa/Asesmen: ${assessmentText}`,
          updated_at: lockedAt
        })
        .eq('id', session.bookingId)
        .is('notes', null);
    }

    return res.json({
      success: true,
      isLocked: true,
      lockedAt,
      lockedBy
    });
  } catch (error) {
    console.error('Error lockSession:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Menambahkan catatan tambahan (Addendum) setelah SOAP dikunci
 */
export async function addSessionAddendum(req, res) {
  try {
    const { sessionId, note } = req.body || {};
    if (!sessionId || !note || !note.trim()) {
      return res.status(400).json({ success: false, message: 'SessionId dan isi catatan addendum wajib diisi.' });
    }

    const session = await resolveProviderSession(req, sessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    }

    const entry = {
      note: note.trim(),
      author: req.profile?.full_name || req.provider?.name || 'Tenaga Medis',
      created_at: new Date().toISOString()
    };

    session.addendums = [...(session.addendums || []), entry];
    await syncSessionToSupabase(session, { db: req.db });

    return res.json({
      success: true,
      addendums: session.addendums
    });
  } catch (error) {
    console.error('Error addSessionAddendum:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Mengambil daftar riwayat rekam medis seluruh pasien dari Supabase
 */
export async function getHistory(req, res) {
  try {
    const history = await fetchHistoryFromSupabase(40, {
      db: req.db,
      providerId: req.provider?.id || null
    });
    return res.json({ success: true, history });
  } catch (error) {
    console.error('Error getHistory:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
}

/**
 * Mengambil status/detail sesi saat ini
 */
export async function getSession(req, res) {
  try {
    const { sessionId } = req.params;
    const session = await resolveProviderSession(req, sessionId);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Sesi tidak ditemukan.' });
    }

    return res.json({ success: true, session });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}
