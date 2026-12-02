import { getJakartaDateString, generateNextQueueNumber } from '../utils/clinicHelpers.js';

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
      .select('id, provider_kind, schedule_info, homecare_fee')
      .eq('id', provider_id)
      .single();

    if (provError || !provider) {
      return res.status(404).json({ success: false, message: 'Penyedia layanan tidak ditemukan.' });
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
      .select('*, providers(id, name, provider_kind, specialty, city, district, address, phone, verification_status), services(id, title, price, service_mode), invoices(id, invoice_number, total_amount, payment_status, payment_method)')
      .eq('patient_user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.json({ success: true, bookings: data || [] });
  } catch (err) {
    console.error('getMyBookings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelMyBooking(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await req.db
      .from('bookings')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .in('status', ['pending', 'accepted'])
      .select()
      .single();

    if (error) throw error;
    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('cancelMyBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
