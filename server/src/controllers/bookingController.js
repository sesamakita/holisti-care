import { getJakartaDateString, generateNextQueueNumber } from '../utils/clinicHelpers.js';
import { createNotification } from '../services/notificationService.js';

function buildPatientSummaryFromSession(session) {
  if (!session) return null;
  const soap = session.soap_report || {};
  const ps = soap.patientSummary || null;
  const plan = soap.plan || {};

  if (!ps && !plan.anjuranGayaHidup && !plan.tandaWaspada) {
    return null;
  }

  return {
    sessionId: session.id,
    createdAt: session.created_at,
    chiefComplaint: session.chief_complaint || soap.subjective?.keluhanUtama || null,
    urgencyLevel: session.urgency_level || 'routine',
    isLocked: Boolean(session.is_locked),
    lockedAt: session.locked_at || null,
    ringkasan: ps?.ringkasan || soap.assessment?.diagnosisKerja || 'Pemeriksaan klinis telah dilakukan.',
    anjuranRumah: ps?.anjuranRumah || plan.anjuranGayaHidup || null,
    tandaWaspada: ps?.tandaWaspada || plan.tandaWaspada || null
  };
}

export async function createBooking(req, res) {
  try {
    const {
      provider_id,
      service_id,
      booking_type,
      patient_name,
      patient_phone,
      patient_address,
      location_landmark,
      companion_name,
      companion_phone,
      allergies_info,
      is_emergency_cleared,
      consent_accepted,
      chief_complaint,
      scheduled_date,
      scheduled_time
    } = req.body || {};

    if (!provider_id || !chief_complaint) {
      return res.status(400).json({
        success: false,
        message: 'Penyedia layanan dan keluhan utama wajib diisi.'
      });
    }

    const { data: provider, error: provError } = await req.db
      .from('providers')
      .select('*')
      .eq('id', provider_id)
      .single();

    if (provError || !provider) {
      return res.status(404).json({ success: false, message: 'Penyedia layanan tidak ditemukan.' });
    }

    if (provider.is_suspended === true) {
      return res.status(403).json({
        success: false,
        message: 'Penyedia layanan ini sedang dinonaktifkan sementara oleh Admin Platform.'
      });
    }

    if (provider.is_active === false) {
      return res.status(400).json({
        success: false,
        message:
          provider.schedule_info?.closed_reason ||
          'Praktek penyedia layanan ini sedang tutup sementara. Silakan pilih jadwal atau penyedia lain.'
      });
    }

    const isDedicatedHomecare =
      provider.provider_kind === 'nurse_homecare' || provider.provider_kind === 'midwife_homecare';
    const supportsHomecare = isDedicatedHomecare || Boolean(provider.schedule_info?.accepts_homecare);
    const resolvedType = booking_type || (isDedicatedHomecare ? 'homecare_visit' : 'clinic_appointment');

    if (service_id) {
      const { data: providerServices } = await req.db
        .from('services')
        .select('id, service_mode')
        .eq('provider_id', provider_id);

      const selectedSvc = (providerServices || []).find((s) => s.id === service_id);
      if (!selectedSvc) {
        return res.status(400).json({
          success: false,
          message: 'Layanan yang dipilih tidak ditemukan pada penyedia ini.'
        });
      }

      const hasHomecareCapable = (providerServices || []).some(
        (s) => s.service_mode === 'homecare' || s.service_mode === 'both'
      );

      if (resolvedType === 'homecare_visit' && selectedSvc.service_mode === 'clinic' && hasHomecareCapable) {
        return res.status(400).json({
          success: false,
          message: 'Layanan yang dipilih hanya tersedia untuk kunjungan di klinik, bukan panggilan ke rumah.'
        });
      }
      if (resolvedType === 'clinic_appointment' && selectedSvc.service_mode === 'homecare') {
        return res.status(400).json({
          success: false,
          message: 'Layanan yang dipilih khusus untuk kunjungan homecare (panggilan ke rumah).'
        });
      }
    }

    // Guardrail aturan Homecare (Layanan di Rumah)
    if (resolvedType === 'homecare_visit') {
      if (!supportsHomecare) {
        return res.status(400).json({
          success: false,
          message: 'Penyedia layanan ini saat ini hanya menerima kunjungan di klinik/praktek.'
        });
      }
      if (!is_emergency_cleared) {
        return res.status(400).json({
          success: false,
          message: 'Konfirmasi bebas kondisi gawat darurat (IGD) wajib dicentang untuk layanan homecare.'
        });
      }
      if (!consent_accepted) {
        return res.status(400).json({
          success: false,
          message: 'Persetujuan tindakan di rumah (Informed Consent) wajib disetujui.'
        });
      }
      if (!patient_address || !patient_address.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Alamat lengkap rumah wajib diisi untuk kunjungan homecare.'
        });
      }
      if (!companion_name || !companion_name.trim() || !companion_phone || !companion_phone.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Nama dan No. HP pendamping keluarga di rumah wajib diisi demi keselamatan kunjungan.'
        });
      }
    }

    const targetDate = scheduled_date || getJakartaDateString();

    const dailyQuota = Number(provider.schedule_info?.daily_quota) || 0;
    if (dailyQuota > 0) {
      const { count } = await req.db
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('provider_id', provider_id)
        .eq('scheduled_date', targetDate)
        .in('status', ['pending', 'accepted', 'on_the_way', 'in_progress', 'completed']);

      if ((count || 0) >= dailyQuota) {
        return res.status(400).json({
          success: false,
          message: `Kuota antrean harian (${dailyQuota} pasien) untuk tanggal ${targetDate} sudah penuh. Silakan pilih tanggal lain.`
        });
      }
    }

    let queueNumber = null;
    if (resolvedType === 'clinic_appointment') {
      queueNumber = await generateNextQueueNumber(req.db, provider_id, targetDate, 'B');
    }

    const checkinPin =
      resolvedType === 'homecare_visit'
        ? String(Math.floor(1000 + Math.random() * 9000))
        : null;

    const { data: existingPatient } = await req.db
      .from('patients')
      .select('id')
      .eq('provider_id', provider_id)
      .eq('user_id', req.user.id)
      .maybeSingle();

    const { data, error } = await req.db
      .from('bookings')
      .insert({
        provider_id,
        service_id: service_id || null,
        patient_user_id: req.user.id,
        patient_id: existingPatient?.id || null,
        booking_type: resolvedType,
        queue_number: queueNumber,
        patient_name: (patient_name || req.profile?.full_name || 'Pasien').trim(),
        patient_phone: (patient_phone || req.profile?.phone || '').trim() || null,
        patient_address: (patient_address || req.profile?.address || '').trim() || null,
        location_landmark: location_landmark?.trim() || null,
        companion_name: companion_name?.trim() || null,
        companion_phone: companion_phone?.trim() || null,
        allergies_info: allergies_info?.trim() || null,
        is_emergency_cleared: Boolean(is_emergency_cleared),
        consent_accepted: Boolean(consent_accepted),
        checkin_pin: checkinPin,
        homecare_fee: resolvedType === 'homecare_visit' ? (Number(provider.homecare_fee) || 0) : 0,
        chief_complaint: chief_complaint.trim(),
        scheduled_date: targetDate,
        scheduled_time: scheduled_time || '09:00',
        status: 'pending'
      })
      .select('*, providers(id, name, provider_kind, city, district, address, phone), services(id, title, price, service_mode)')
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: provider.owner_id,
      type: 'booking_new',
      title: resolvedType === 'homecare_visit' ? 'Permintaan Homecare Baru' : 'Booking Antrean Baru',
      message: `${data.patient_name} mengajukan ${resolvedType === 'homecare_visit' ? 'kunjungan ke rumah' : 'jadwal klinik'} pada ${data.scheduled_date} pukul ${data.scheduled_time} WIB.`,
      targetTab: 'provider',
      bookingId: data.id
    });

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('createBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getMyBookings(req, res) {
  try {
    const { data, error } = await req.db
      .from('bookings')
      .select('*, providers(id, name, provider_kind, specialty, city, district, address, phone, verification_status, str_number, sip_number), services(id, title, price, service_mode), invoices(id, invoice_number, items, total_amount, payment_status, payment_method, paid_at, created_at)')
      .eq('patient_user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const rows = data || [];
    const sessionIds = [...new Set(rows.map((r) => r.consultation_session_id).filter(Boolean))];
    const sessionSummaryMap = new Map();

    if (sessionIds.length > 0) {
      try {
        const { data: sessRows } = await req.db
          .from('consultation_sessions')
          .select('id, chief_complaint, urgency_level, is_locked, locked_at, soap_report, created_at')
          .in('id', sessionIds);

        (sessRows || []).forEach((sess) => {
          const summary = buildPatientSummaryFromSession(sess);
          if (summary) sessionSummaryMap.set(sess.id, summary);
        });
      } catch (sessErr) {
        console.warn('getMyBookings session summary skip:', sessErr.message);
      }
    }

    const enriched = rows.map((row) => ({
      ...row,
      patient_summary: row.consultation_session_id
        ? sessionSummaryMap.get(row.consultation_session_id) || null
        : null
    }));

    return res.json({ success: true, bookings: enriched });
  } catch (err) {
    console.error('getMyBookings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelMyBooking(req, res) {
  try {
    const { id } = req.params;
    const { cancellation_reason } = req.body || {};

    const { data: existing } = await req.db
      .from('bookings')
      .select('id, patient_name, scheduled_date, scheduled_time, status, providers(owner_id, name, schedule_info)')
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .maybeSingle();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }
    if (!['pending', 'accepted'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message:
          existing.status === 'on_the_way'
            ? 'Nakes sudah dalam perjalanan menuju lokasi Anda. Pembatalan sepihak tidak diizinkan; silakan hubungi penyedia layanan.'
            : 'Booking yang sedang berjalan atau sudah selesai tidak dapat dibatalkan.'
      });
    }

    const cutoffHours = Number(existing.providers?.schedule_info?.cancel_cutoff_hours) || 0;
    if (existing.status === 'accepted' && cutoffHours > 0 && existing.scheduled_date) {
      const timeStr = (existing.scheduled_time || '09:00').slice(0, 5);
      const scheduledMs = new Date(`${existing.scheduled_date}T${timeStr}:00+07:00`).getTime();
      if (!Number.isNaN(scheduledMs) && scheduledMs - Date.now() < cutoffHours * 3600000) {
        return res.status(400).json({
          success: false,
          message: `Pembatalan mandiri tidak dapat dilakukan kurang dari ${cutoffHours} jam sebelum jadwal yang sudah dikonfirmasi. Silakan hubungi penyedia layanan.`
        });
      }
    }

    const reasonText = cancellation_reason?.trim() || 'Dibatalkan oleh pasien';

    const { data, error } = await req.db
      .from('bookings')
      .update({
        status: 'cancelled',
        rejection_reason: reasonText,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .in('status', ['pending', 'accepted'])
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: existing.providers?.owner_id,
      type: 'booking_cancelled',
      title: 'Pasien Membatalkan Booking',
      message: `${existing.patient_name} membatalkan jadwal ${existing.scheduled_date}. Alasan: ${reasonText}.`,
      targetTab: 'provider',
      bookingId: id
    });

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('cancelMyBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function rescheduleMyBooking(req, res) {
  try {
    const { id } = req.params;
    const { scheduled_date, scheduled_time } = req.body || {};

    if (!scheduled_date || !scheduled_time) {
      return res.status(400).json({
        success: false,
        message: 'Tanggal dan jam jadwal ulang wajib diisi.'
      });
    }

    const { data: existing } = await req.db
      .from('bookings')
      .select('id, patient_name, scheduled_date, scheduled_time, status, providers(owner_id, name)')
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .maybeSingle();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }
    if (!['pending', 'accepted'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: 'Hanya booking berstatus Menunggu atau Diterima yang dapat dijadwalkan ulang.'
      });
    }

    const { data, error } = await req.db
      .from('bookings')
      .update({
        scheduled_date,
        scheduled_time,
        status: 'pending',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: existing.providers?.owner_id,
      type: 'booking_rescheduled',
      title: 'Permintaan Jadwal Ulang Pasien',
      message: `${existing.patient_name} mengajukan perubahan jadwal ke ${scheduled_date} pukul ${scheduled_time} WIB (menunggu konfirmasi ulang).`,
      targetTab: 'provider',
      bookingId: id
    });

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('rescheduleMyBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function reviewMyBooking(req, res) {
  try {
    const { id } = req.params;
    const { rating, review } = req.body || {};
    const numericRating = parseInt(rating, 10);

    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({
        success: false,
        message: 'Rating wajib berupa angka 1 sampai 5 bintang.'
      });
    }

    const { data: existing } = await req.db
      .from('bookings')
      .select('id, patient_name, status, providers(owner_id, name)')
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .maybeSingle();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }
    if (existing.status !== 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Ulasan hanya dapat dikirim setelah layanan selesai.'
      });
    }

    const { data, error } = await req.db
      .from('bookings')
      .update({
        patient_rating: numericRating,
        patient_review: review?.trim() || null,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: existing.providers?.owner_id,
      type: 'review_new',
      title: `Ulasan Baru Pasien (${numericRating}/5 ★)`,
      message: `${existing.patient_name} memberikan rating ${numericRating}/5${review?.trim() ? `: "${review.trim()}"` : '.'}`,
      targetTab: 'provider',
      bookingId: id
    });

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('reviewMyBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
