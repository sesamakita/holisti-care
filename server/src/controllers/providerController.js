import {
  getJakartaDateString,
  getJakartaTimeString,
  generateNextQueueNumber
} from '../utils/clinicHelpers.js';
import { createNotification } from '../services/notificationService.js';
import { refundBookingFeeTransaction } from '../services/paymentGatewayService.js';

/**
 * Helper memastikan provider milik user sudah ada (auto-create jika belum)
 */
async function ensureMyProvider(req) {
  if (req.provider) return req.provider;

  const role = req.profile?.role;
  const defaultKind = role === 'homecare' ? 'nurse_homecare' : 'clinic';

  const { data, error } = await req.db
    .from('providers')
    .insert({
      owner_id: req.user.id,
      name: req.profile?.full_name || 'Praktek Baru',
      provider_kind: defaultKind,
      specialty: role === 'homecare' ? 'Perawat / Bidan Homecare' : 'Klinik & Praktek Umum',
      province: req.profile?.province || null,
      city: req.profile?.city || 'Jakarta',
      district: req.profile?.district || 'Pusat',
      village: req.profile?.village || null,
      address: req.profile?.address || '',
      phone: req.profile?.phone || '',
      schedule_info: {
        days: 'Senin - Sabtu',
        hours: '08:00 - 20:00',
        accepts_walkin: role !== 'homecare',
        accepts_homecare: role === 'homecare'
      }
    })
    .select()
    .single();

  if (error) throw error;
  req.provider = data;
  return data;
}

export async function getMyProvider(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { data: services } = await req.db
      .from('services')
      .select('*')
      .eq('provider_id', provider.id)
      .order('created_at', { ascending: false });

    return res.json({
      success: true,
      provider,
      services: services || []
    });
  } catch (err) {
    console.error('getMyProvider error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

function cleanNullableString(val) {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
}

const DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;

function sanitizeProviderImageUrl(val) {
  const cleaned = cleanNullableString(val);
  if (!cleaned) return { ok: true, value: null };
  if (cleaned.startsWith('data:')) {
    if (!DATA_IMAGE_RE.test(cleaned)) {
      return { ok: false, message: 'Format gambar harus PNG, JPG/JPEG, atau WebP.' };
    }
    if (cleaned.length > 350000) {
      return { ok: false, message: 'Ukuran gambar terlalu besar. Gunakan gambar di bawah 250 KB.' };
    }
    return { ok: true, value: cleaned };
  }
  if (/^https?:\/\/\S+$/i.test(cleaned) || cleaned.startsWith('/')) {
    if (cleaned.length > 1000) {
      return { ok: false, message: 'URL gambar terlalu panjang (maksimal 1000 karakter).' };
    }
    return { ok: true, value: cleaned };
  }
  return { ok: false, message: 'URL gambar harus diawali https:// atau berupa unggahan foto PNG/JPG/WebP.' };
}

export async function updateMyProvider(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const {
      name,
      provider_kind,
      specialty,
      province,
      city,
      district,
      village,
      address,
      phone,
      bio,
      str_number,
      sip_number,
      schedule_info,
      homecare_fee,
      homecare_coverage,
      image_url,
      avatar_url,
      str_doc_url,
      sip_doc_url,
      is_active
    } = req.body || {};

    const nextStr = str_number !== undefined ? cleanNullableString(str_number) : provider.str_number;
    const nextSip = sip_number !== undefined ? cleanNullableString(sip_number) : provider.sip_number;

    const mediaFields = { image_url, avatar_url, str_doc_url, sip_doc_url };
    const sanitizedMedia = {};
    for (const [field, rawValue] of Object.entries(mediaFields)) {
      if (rawValue === undefined) continue;
      const parsedImg = sanitizeProviderImageUrl(rawValue);
      if (!parsedImg.ok) {
        return res.status(400).json({ success: false, message: parsedImg.message });
      }
      sanitizedMedia[field] = parsedImg.value;
    }

    const credentialsChanged =
      nextStr !== (provider.str_number ?? null) ||
      nextSip !== (provider.sip_number ?? null) ||
      (sanitizedMedia.str_doc_url !== undefined && sanitizedMedia.str_doc_url !== (provider.str_doc_url ?? null)) ||
      (sanitizedMedia.sip_doc_url !== undefined && sanitizedMedia.sip_doc_url !== (provider.sip_doc_url ?? null));

    const nextVerificationStatus = credentialsChanged
      ? 'pending'
      : (provider.verification_status || 'pending');

    const updatePayload = {
      name: cleanNullableString(name) || provider.name,
      provider_kind: provider_kind || provider.provider_kind,
      specialty: cleanNullableString(specialty) || provider.specialty,
      province: province !== undefined ? cleanNullableString(province) : provider.province,
      city: cleanNullableString(city) || provider.city,
      district: cleanNullableString(district) || provider.district,
      village: village !== undefined ? cleanNullableString(village) : provider.village,
      address: address !== undefined ? cleanNullableString(address) : provider.address,
      phone: phone !== undefined ? cleanNullableString(phone) : provider.phone,
      bio: bio !== undefined ? cleanNullableString(bio) : provider.bio,
      str_number: nextStr,
      sip_number: nextSip,
      verification_status: nextVerificationStatus,
      schedule_info: schedule_info || provider.schedule_info,
      homecare_fee: homecare_fee !== undefined ? Math.max(0, parseInt(homecare_fee, 10) || 0) : (provider.homecare_fee || 0),
      homecare_coverage: homecare_coverage !== undefined ? cleanNullableString(homecare_coverage) : provider.homecare_coverage,
      is_active: is_active !== undefined ? Boolean(is_active) : provider.is_active,
      updated_at: new Date().toISOString()
    };

    for (const [field, val] of Object.entries(sanitizedMedia)) {
      if (val !== (provider[field] ?? null)) {
        updatePayload[field] = val;
      }
    }

    const { data, error } = await req.db
      .from('providers')
      .update(updatePayload)
      .eq('id', provider.id)
      .select()
      .single();

    if (error) {
      if (
        error.message &&
        (error.message.includes('image_url') ||
          error.message.includes('avatar_url') ||
          error.message.includes('str_doc_url') ||
          error.message.includes('sip_doc_url'))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Kolom media/dokumen belum ada di tabel providers Supabase. Jalankan migrasi SQL schema.sql terbaru terlebih dahulu.'
        });
      }
      throw error;
    }
    return res.json({ success: true, provider: data });
  } catch (err) {
    console.error('updateMyProvider error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function upsertService(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id, title, description, service_mode, price, duration_minutes, is_active } = req.body || {};

    if (!title || title.trim() === '') {
      return res.status(400).json({ success: false, message: 'Nama layanan wajib diisi.' });
    }

    const allowedModes = ['clinic', 'homecare', 'both'];
    const resolvedMode = allowedModes.includes(service_mode)
      ? service_mode
      : (req.profile.role === 'homecare' ? 'homecare' : 'clinic');

    const payload = {
      provider_id: provider.id,
      title: title.trim(),
      description: description?.trim() || '',
      service_mode: resolvedMode,
      price: parseInt(price, 10) || 0,
      duration_minutes: parseInt(duration_minutes, 10) || 30,
      is_active: is_active !== undefined ? Boolean(is_active) : true
    };
    if (id) payload.id = id;

    const { data, error } = await req.db
      .from('services')
      .upsert(payload)
      .select()
      .single();

    if (error) throw error;
    return res.json({ success: true, service: data });
  } catch (err) {
    console.error('upsertService error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteService(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id } = req.params;
    const { error } = await req.db
      .from('services')
      .delete()
      .eq('id', id)
      .eq('provider_id', provider.id);

    if (error) throw error;
    return res.json({ success: true, message: 'Layanan berhasil dihapus.' });
  } catch (err) {
    console.error('deleteService error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getProviderBookings(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { date, status } = req.query;

    let query = req.db
      .from('bookings')
      .select('*, services(id, title, price, service_mode), invoices(id, invoice_number, total_amount, payment_status, payment_method)')
      .eq('provider_id', provider.id)
      .order('scheduled_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (date) query = query.eq('scheduled_date', date);
    if (status && status !== 'all') {
      query = query.eq('status', status);
    } else {
      query = query.neq('status', 'awaiting_payment');
    }

    const { data, error } = await query;
    if (error) throw error;

    return res.json({ success: true, bookings: data || [] });
  } catch (err) {
    console.error('getProviderBookings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function addWalkinBooking(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const {
      patient_id,
      patient_name,
      patient_phone,
      chief_complaint,
      service_id,
      scheduled_date,
      scheduled_time,
      booking_type
    } = req.body || {};

    let resolvedPatientId = patient_id || null;
    let resolvedPatientUserId = null;
    let resolvedName = patient_name?.trim() || '';
    let resolvedPhone = patient_phone?.trim() || null;

    if (resolvedPatientId) {
      const { data: patientRow } = await req.db
        .from('patients')
        .select('id, user_id, name, phone')
        .eq('id', resolvedPatientId)
        .eq('provider_id', provider.id)
        .maybeSingle();

      if (patientRow) {
        resolvedPatientUserId = patientRow.user_id || null;
        resolvedName = resolvedName || patientRow.name;
        resolvedPhone = resolvedPhone || patientRow.phone || null;
      }
    }

    if (!resolvedName || !chief_complaint) {
      return res.status(400).json({
        success: false,
        message: 'Nama pasien dan keluhan utama wajib diisi untuk antrean walk-in.'
      });
    }

    const today = scheduled_date || getJakartaDateString();
    const resolvedType = booking_type === 'clinic_appointment' ? 'clinic_appointment' : 'clinic_walkin';
    const queuePrefix = resolvedType === 'clinic_appointment' ? 'B' : 'A';
    const queueNumber = await generateNextQueueNumber(req.db, provider.id, today, queuePrefix);

    const { data, error } = await req.db
      .from('bookings')
      .insert({
        provider_id: provider.id,
        service_id: service_id || null,
        patient_id: resolvedPatientId,
        patient_user_id: resolvedPatientUserId,
        booking_type: resolvedType,
        queue_number: queueNumber,
        patient_name: resolvedName,
        patient_phone: resolvedPhone,
        chief_complaint: chief_complaint.trim(),
        scheduled_date: today,
        scheduled_time: scheduled_time || getJakartaTimeString(),
        status: 'accepted'
      })
      .select('*, services(id, title, price, service_mode)')
      .single();

    if (error) throw error;

    if (resolvedPatientUserId && resolvedType === 'clinic_appointment') {
      await createNotification(req.db, {
        userId: resolvedPatientUserId,
        type: 'booking_followup',
        title: 'Jadwal Kontrol Ulang Dibuat',
        message: `${provider.name} menjadwalkan kontrol ulang Anda pada ${today} pukul ${data.scheduled_time} WIB (Antrean ${queueNumber}).`,
        targetTab: 'patient',
        bookingId: data.id
      });
    }

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('addWalkinBooking error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateBookingStatus(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id } = req.params;
    const {
      status,
      notes,
      rejection_reason,
      checkin_pin,
      consultation_session_id,
      scheduled_date,
      scheduled_time
    } = req.body || {};

    const { data: existing, error: fetchErr } = await req.db
      .from('bookings')
      .select('*')
      .eq('id', id)
      .eq('provider_id', provider.id)
      .single();

    if (fetchErr || !existing) {
      return res.status(404).json({ success: false, message: 'Data booking tidak ditemukan.' });
    }

    if (existing.status === 'awaiting_payment') {
      return res.status(400).json({
        success: false,
        message: 'Pasien belum menyelesaikan pembayaran biaya layanan platform untuk booking ini.'
      });
    }

    const isCounterReschedule = Boolean(scheduled_date && scheduled_time);
    if (isCounterReschedule && !['pending', 'accepted'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: 'Penyesuaian jadwal hanya dapat dilakukan pada booking Menunggu atau Diterima.'
      });
    }

    if (status === 'cancelled' && (!rejection_reason || !rejection_reason.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Alasan penolakan/pembatalan wajib diisi agar pasien mendapat kejelasan.'
      });
    }

    if (status === 'no_show' && !['accepted', 'on_the_way'].includes(existing.status)) {
      return res.status(400).json({
        success: false,
        message: 'Status Tidak Hadir (No-Show) hanya berlaku untuk jadwal Diterima atau Dalam Perjalanan.'
      });
    }

    if (
      status === 'in_progress' &&
      existing.booking_type === 'homecare_visit' &&
      existing.checkin_pin &&
      String(checkin_pin || '').trim() !== String(existing.checkin_pin).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'PIN Kedatangan tidak cocok dengan kode yang dimiliki pasien.'
      });
    }

    if (status === 'completed') {
      const hasNotes = Boolean((notes !== undefined ? notes : existing.notes)?.trim());
      const hasSession = Boolean(consultation_session_id || existing.consultation_session_id);
      if (!hasNotes && !hasSession) {
        return res.status(400).json({
          success: false,
          message: 'Kunjungan wajib memiliki catatan tindakan/edukasi pasien atau sesi Co-Pilot sebelum diselesaikan.'
        });
      }
    }

    const updatePayload = { updated_at: new Date().toISOString() };
    if (status) updatePayload.status = status;
    if (isCounterReschedule) {
      updatePayload.scheduled_date = scheduled_date;
      updatePayload.scheduled_time = scheduled_time;
      if (!status) updatePayload.status = 'accepted';
    }
    if (notes !== undefined) updatePayload.notes = notes;
    if (rejection_reason !== undefined) updatePayload.rejection_reason = rejection_reason.trim() || null;
    if (consultation_session_id) updatePayload.consultation_session_id = consultation_session_id;

    const { data, error } = await req.db
      .from('bookings')
      .update(updatePayload)
      .eq('id', id)
      .eq('provider_id', provider.id)
      .select('*, services(id, title, price, service_mode), invoices(id, invoice_number, total_amount, payment_status, payment_method)')
      .single();

    if (error) {
      if (error.message && error.message.includes('bookings_status_check')) {
        return res.status(400).json({
          success: false,
          message: 'Status no_show belum aktif di constraint database. Jalankan migrasi SQL schema.sql terbaru.'
        });
      }
      throw error;
    }

    if (status === 'cancelled' && existing.platform_fee_status === 'paid') {
      await refundBookingFeeTransaction(req.db, {
        bookingId: id,
        reason: rejection_reason?.trim() || `Dibatalkan oleh ${provider.name}`
      });
    }

    if (existing.patient_user_id && (status || isCounterReschedule)) {
      const finalStatus = updatePayload.status || status;
      const statusMessages = {
        accepted: {
          title: isCounterReschedule ? 'Jadwal Disesuaikan Penyedia' : 'Booking Anda Diterima',
          message: isCounterReschedule
            ? `${provider.name} menyesuaikan jadwal Anda ke ${scheduled_date} pukul ${scheduled_time} WIB.${notes ? ` Catatan: ${notes}` : ''}`
            : `${provider.name} menerima jadwal ${existing.scheduled_date} (${existing.scheduled_time} WIB)${existing.queue_number ? ` dengan antrean ${existing.queue_number}` : ''}.`
        },
        on_the_way: {
          title: 'Nakes Homecare Sedang Berangkat',
          message: `Tenaga kesehatan dari ${provider.name} sedang menuju lokasi Anda. Siapkan PIN kedatangan 4-digit untuk diverifikasi saat tiba.`
        },
        in_progress: {
          title: existing.booking_type === 'homecare_visit' ? 'Kunjungan Homecare Dimulai' : 'Pemeriksaan Dimulai',
          message: `Layanan Anda di ${provider.name} sedang berlangsung.`
        },
        completed: {
          title: 'Kunjungan Selesai',
          message: `Pemeriksaan di ${provider.name} telah selesai. Cek catatan/resume dan invoice di Portal Pasien.`
        },
        cancelled: {
          title: 'Booking Dibatalkan Penyedia',
          message: `${provider.name} membatalkan/menolak jadwal. Alasan: ${rejection_reason?.trim() || 'Jadwal tidak tersedia.'}`
        },
        no_show: {
          title: 'Kunjungan Ditandai Tidak Hadir',
          message: `${provider.name} menandai jadwal ${existing.scheduled_date} sebagai Tidak Hadir (No-Show).${notes ? ` Catatan: ${notes}` : ''}`
        }
      };

      const notifMeta = statusMessages[finalStatus];
      if (notifMeta) {
        await createNotification(req.db, {
          userId: existing.patient_user_id,
          type: `booking_${finalStatus}`,
          title: notifMeta.title,
          message: notifMeta.message,
          targetTab: 'patient',
          bookingId: existing.id
        });
      }
    }

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('updateBookingStatus error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function replyBookingReview(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id } = req.params;
    const { reply } = req.body || {};

    if (!reply || !reply.trim()) {
      return res.status(400).json({ success: false, message: 'Isi balasan ulasan tidak boleh kosong.' });
    }

    const { data: existing } = await req.db
      .from('bookings')
      .select('id, patient_user_id, patient_rating')
      .eq('id', id)
      .eq('provider_id', provider.id)
      .maybeSingle();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Data booking tidak ditemukan.' });
    }
    if (!existing.patient_rating) {
      return res.status(400).json({ success: false, message: 'Booking ini belum memiliki ulasan pasien.' });
    }

    const { data, error } = await req.db
      .from('bookings')
      .update({
        provider_reply: reply.trim(),
        provider_replied_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('provider_id', provider.id)
      .select('*, services(id, title, price, service_mode), invoices(id, invoice_number, total_amount, payment_status, payment_method)')
      .single();

    if (error) {
      if (error.message && error.message.includes('provider_reply')) {
        return res.status(400).json({
          success: false,
          message: 'Kolom provider_reply belum ada di tabel bookings Supabase. Jalankan migrasi SQL schema.sql terbaru.'
        });
      }
      throw error;
    }

    if (existing.patient_user_id) {
      await createNotification(req.db, {
        userId: existing.patient_user_id,
        type: 'review_replied',
        title: `${provider.name} Membalas Ulasan Anda`,
        message: `"${reply.trim()}"`,
        targetTab: 'patient',
        bookingId: existing.id
      });
    }

    return res.json({ success: true, booking: data });
  } catch (err) {
    console.error('replyBookingReview error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function callBookingPatient(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id } = req.params;

    const { data: booking, error } = await req.db
      .from('bookings')
      .select('id, patient_user_id, patient_name, queue_number')
      .eq('id', id)
      .eq('provider_id', provider.id)
      .single();

    if (error || !booking) {
      return res.status(404).json({ success: false, message: 'Data antrean tidak ditemukan.' });
    }

    if (booking.patient_user_id) {
      await createNotification(req.db, {
        userId: booking.patient_user_id,
        type: 'queue_called',
        title: `Giliran Antrean ${booking.queue_number || ''} Dipanggil!`.trim(),
        message: `${provider.name} memanggil atas nama ${booking.patient_name}. Silakan menuju ruang pemeriksaan.`,
        targetTab: 'patient',
        bookingId: booking.id
      });
    }

    return res.json({ success: true, notified: Boolean(booking.patient_user_id) });
  } catch (err) {
    console.error('callBookingPatient error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getProviderInvoices(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { data, error } = await req.db
      .from('invoices')
      .select('*, bookings(queue_number, booking_type, scheduled_date, status)')
      .eq('provider_id', provider.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return res.json({ success: true, invoices: data || [] });
  } catch (err) {
    console.error('getProviderInvoices error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createInvoice(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { booking_id, patient_user_id, patient_name, items, payment_method = 'cash', payment_status = 'unpaid' } = req.body || {};

    if (!patient_name || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Nama pasien dan minimal 1 item layanan wajib diisi.'
      });
    }

    let resolvedPatientUserId = patient_user_id || null;
    if (!resolvedPatientUserId && booking_id) {
      const { data: linkedBooking } = await req.db
        .from('bookings')
        .select('patient_user_id')
        .eq('id', booking_id)
        .eq('provider_id', provider.id)
        .maybeSingle();
      resolvedPatientUserId = linkedBooking?.patient_user_id || null;
    }

    const totalAmount = Math.max(
      0,
      items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1), 0)
    );
    const invNumber = `INV-${getJakartaDateString().replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data, error } = await req.db
      .from('invoices')
      .insert({
        invoice_number: invNumber,
        booking_id: booking_id || null,
        provider_id: provider.id,
        patient_user_id: resolvedPatientUserId,
        patient_name: patient_name.trim(),
        items,
        total_amount: totalAmount,
        payment_status,
        payment_method,
        paid_at: payment_status === 'paid' ? new Date().toISOString() : null
      })
      .select()
      .single();

    if (error) throw error;

    if (resolvedPatientUserId) {
      await createNotification(req.db, {
        userId: resolvedPatientUserId,
        type: payment_status === 'paid' ? 'invoice_paid' : 'invoice_issued',
        title: payment_status === 'paid' ? `Kwitansi Lunas (${invNumber})` : `Tagihan Baru (${invNumber})`,
        message: `${provider.name} menerbitkan tagihan Rp ${Number(totalAmount).toLocaleString('id-ID')} (${payment_status === 'paid' ? `Lunas via ${payment_method}` : 'Belum Bayar'}).`,
        targetTab: 'patient',
        bookingId: booking_id || null
      });
    }

    return res.json({ success: true, invoice: data });
  } catch (err) {
    console.error('createInvoice error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function markInvoicePaid(req, res) {
  try {
    const provider = await ensureMyProvider(req);
    const { id } = req.params;
    const { payment_method = 'cash' } = req.body || {};

    const { data, error } = await req.db
      .from('invoices')
      .update({
        payment_status: 'paid',
        payment_method,
        paid_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('provider_id', provider.id)
      .select()
      .single();

    if (error) throw error;

    if (data?.patient_user_id) {
      await createNotification(req.db, {
        userId: data.patient_user_id,
        type: 'invoice_paid',
        title: `Pembayaran Lunas (${data.invoice_number})`,
        message: `Tagihan Rp ${Number(data.total_amount).toLocaleString('id-ID')} di ${provider.name} telah dilunasi (${payment_method.toUpperCase()}).`,
        targetTab: 'patient',
        bookingId: data.booking_id || null
      });
    }

    return res.json({ success: true, invoice: data });
  } catch (err) {
    console.error('markInvoicePaid error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
