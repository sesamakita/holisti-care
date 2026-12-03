import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || 'https://ltvsjksybqrfwdplmpdr.supabase.co';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx0dnNqa3N5YnFyZndkcGxtcGRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM2NDYwMTAsImV4cCI6MjEwOTIyMjAxMH0.SKMcIyv8dNili0HIQ-m6yQKK13E9URB0YNtT3mulo64';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export const supabaseAdmin = supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey)
  : supabase;

/**
 * Membuat instance Supabase client terautentikasi per-request agar RLS bekerja sesuai user JWT
 */
export function createUserSupabase(accessToken) {
  if (!accessToken) return supabase;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  });
}

/**
 * ========================================================
 * LAYANAN MASTER DATA PASIEN (PATIENT MANAGEMENT)
 * ========================================================
 */

export async function fetchPatientsList(searchQuery = '', limit = 50, { db = supabase, providerId = null } = {}) {
  try {
    let query = db
      .from('patients')
      .select('*, consultation_sessions(count)')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (providerId) {
      query = query.eq('provider_id', providerId);
    }

    if (searchQuery && searchQuery.trim() !== '') {
      const q = searchQuery.trim();
      query = query.or(`name.ilike.%${q}%,no_rm.ilike.%${q}%,occupation.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('Gagal fetchPatientsList:', error.message);
      return [];
    }
    return data || [];
  } catch (err) {
    console.error('Error fetchPatientsList:', err);
    return [];
  }
}

export async function fetchPatientDetail(patientId, { db = supabase } = {}) {
  try {
    const { data: patient, error: pError } = await db
      .from('patients')
      .select('*')
      .eq('id', patientId)
      .single();

    if (pError) throw pError;

    const { data: sessions, error: sError } = await db
      .from('consultation_sessions')
      .select('id, created_at, chief_complaint, turn, urgency_level, is_concluded, is_locked, locked_at, locked_by, addendums, booking_id, vital_signs, soap_report')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false });

    if (sError) console.warn('Gagal fetch sessions for patient:', sError.message);

    return {
      ...patient,
      sessions: sessions || []
    };
  } catch (err) {
    console.error('Error fetchPatientDetail:', err);
    return null;
  }
}

/**
 * Mencari pasien terdaftar milik provider berdasarkan id, user_id, no HP, atau nama persis
 */
export async function findExistingPatientForProvider({ db = supabase, providerId = null, patientId = null, userId = null, phone = null, name = null } = {}) {
  try {
    if (patientId) {
      const { data } = await db.from('patients').select('*').eq('id', patientId).maybeSingle();
      if (data) return data;
    }

    if (!providerId) return null;

    if (userId) {
      const { data } = await db
        .from('patients')
        .select('*')
        .eq('provider_id', providerId)
        .eq('user_id', userId)
        .maybeSingle();
      if (data) return data;
    }

    if (phone && phone.trim() !== '') {
      const { data } = await db
        .from('patients')
        .select('*')
        .eq('provider_id', providerId)
        .eq('phone', phone.trim())
        .limit(1)
        .maybeSingle();
      if (data) return data;
    }

    if (name && name.trim() !== '') {
      const { data } = await db
        .from('patients')
        .select('*')
        .eq('provider_id', providerId)
        .ilike('name', name.trim())
        .limit(1)
        .maybeSingle();
      if (data) return data;
    }

    return null;
  } catch (err) {
    console.warn('Error findExistingPatientForProvider:', err.message);
    return null;
  }
}

export async function upsertPatient(patientData, { db = supabase, providerId = null } = {}) {
  try {
    let noRm = patientData.no_rm;
    if (!noRm && !patientData.id) {
      const year = new Date().getFullYear();
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      noRm = `RM-${year}-${randomSuffix}`;
    }

    const parsedAge = patientData.age !== undefined && patientData.age !== null && patientData.age !== ''
      ? parseInt(patientData.age, 10)
      : null;

    const payload = {
      name: patientData.name?.trim(),
      gender: patientData.gender === 'L' || patientData.gender === 'P' ? patientData.gender : null,
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      occupation: patientData.occupation?.trim() || 'Umum',
      phone: patientData.phone?.trim() || null,
      address: patientData.address?.trim() || null,
      allergies: patientData.allergies?.trim() || 'Tidak ada riwayat alergi',
      chronic_conditions: patientData.chronic_conditions?.trim() || 'Tidak ada'
    };

    if (noRm) {
      payload.no_rm = noRm;
    }

    if (patientData.user_id) {
      payload.user_id = patientData.user_id;
    }

    if (providerId || patientData.provider_id) {
      payload.provider_id = providerId || patientData.provider_id;
    }

    if (patientData.id) {
      payload.id = patientData.id;
    }

    const { data, error } = await db
      .from('patients')
      .upsert(payload)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Error upsertPatient:', err);
    throw err;
  }
}

export async function deletePatientById(patientId, { db = supabase } = {}) {
  try {
    const { error } = await db
      .from('patients')
      .delete()
      .eq('id', patientId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Error deletePatientById:', err);
    throw err;
  }
}

/**
 * ========================================================
 * LAYANAN SESI KONSULTASI & REKAM MEDIS
 * ========================================================
 */

export async function syncSessionToSupabase(sessionData, { db = supabase } = {}) {
  if (!supabaseUrl || !supabaseAnonKey) return null;

  try {
    const record = {
      id: sessionData.sessionId,
      provider_id: sessionData.providerId || null,
      patient_id: sessionData.patientId || null,
      booking_id: sessionData.bookingId || null,
      turn: sessionData.turn || 1,
      urgency_level: sessionData.urgencyLevel || 'routine',
      is_concluded: Boolean(sessionData.isConcluded),
      chief_complaint: sessionData.chiefComplaint || (sessionData.history?.[1]?.content || null),
      vital_signs: sessionData.vitalSigns || null,
      identified_symptoms: sessionData.liveAnalysis?.identifiedSymptoms || [],
      hypotheses: sessionData.liveAnalysis?.currentHypotheses || [],
      history: sessionData.history || [],
      soap_report: sessionData.soapReport || null,
      is_locked: Boolean(sessionData.isLocked),
      locked_at: sessionData.lockedAt || null,
      locked_by: sessionData.lockedBy || null,
      addendums: sessionData.addendums || [],
      updated_at: new Date().toISOString()
    };

    const { data, error } = await db
      .from('consultation_sessions')
      .upsert(record, { onConflict: 'id' })
      .select();

    if (error) {
      console.warn('⚠️ Gagal sinkronisasi ke Supabase:', error.message);
      return null;
    }

    return data?.[0] || null;
  } catch (err) {
    console.error('Error syncSessionToSupabase:', err);
    return null;
  }
}

export async function fetchHistoryFromSupabase(limit = 40, { db = supabase, providerId = null } = {}) {
  try {
    let query = db
      .from('consultation_sessions')
      .select('id, created_at, updated_at, turn, urgency_level, is_concluded, is_locked, locked_at, locked_by, addendums, chief_complaint, vital_signs, identified_symptoms, hypotheses, soap_report, patient_id, provider_id, booking_id, patients(id, no_rm, name, age, gender, occupation)')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (providerId) {
      query = query.eq('provider_id', providerId);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('Gagal mengambil riwayat dari Supabase:', error.message);
      return [];
    }

    return data || [];
  } catch (err) {
    console.error('Error fetchHistoryFromSupabase:', err);
    return [];
  }
}

export async function fetchSessionDetailFromSupabase(sessionId, { db = supabase } = {}) {
  try {
    const { data, error } = await db
      .from('consultation_sessions')
      .select('*, patients(*)')
      .eq('id', sessionId)
      .single();

    if (error) {
      console.warn('Gagal mengambil detail sesi dari Supabase:', error.message);
      return null;
    }

    return data;
  } catch (err) {
    console.error('Error fetchSessionDetailFromSupabase:', err);
    return null;
  }
}
