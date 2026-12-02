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
      .select('id, provider_kind')
      .eq('id', provider_id)
      .single();

    if (provError || !provider) {
      return res.status(404).json({ success: false, message: 'Penyedia layanan tidak ditemukan.' });
    }

    const isHomecare = provider.provider_kind === 'nurse_homecare' || provider.provider_kind === 'midwife_homecare';
    const resolvedType = booking_type || (isHomecare ? 'homecare_visit' : 'clinic_appointment');
    const targetDate = scheduled_date || getJakartaDateString();

    let queueNumber = null;
    if (resolvedType === 'clinic_appointment') {
      queueNumber = await generateNextQueueNumber(req.db, provider_id, targetDate, 'B');
    }

    // Tautkan otomatis ke record master pasien jika pasien sudah pernah terdaftar di provider ini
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
