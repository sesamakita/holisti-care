import { getJakartaDateString, generateNextQueueNumber } from '../utils/clinicHelpers.js';
import { createNotification } from '../services/notificationService.js';
import {
  loadBookingFeeConfig,
  calculatePlatformBookingFee,
  generatePaymentOrderCode,
  allocateUniquePaymentAmount,
  createGatewayCharge,
  settleBookingFeeTransaction
} from '../services/paymentGatewayService.js';

async function createPendingBookingPaymentTx(
  db,
  { booking, providerName, serviceTitle, user, feeConfig, feeCalc, skipUniqueCode = false }
) {
  const orderCode = generatePaymentOrderCode();
  const useUnique = feeConfig?.payment_gateway_provider === 'qris_listener' && !skipUniqueCode;
  const allocated = useUnique
    ? await allocateUniquePaymentAmount(db, feeCalc.fee_amount)
    : { baseAmount: feeCalc.fee_amount, uniqueCode: 0, expectedAmount: feeCalc.fee_amount };

  const gatewayCharge = await createGatewayCharge({
    orderCode,
    amountIdr: allocated.expectedAmount,
    uniqueCode: allocated.uniqueCode,
    customer: {
      name: booking.patient_name,
      phone: booking.patient_phone,
      email: user?.email
    },
    itemName: `Biaya Reservasi ${serviceTitle || providerName || 'Klinik'}`.trim(),
    config: feeConfig
  });

  const baseInsert = {
    order_code: orderCode,
    booking_id: booking.id,
    provider_id: booking.provider_id,
    patient_user_id: user.id,
    amount_idr: allocated.expectedAmount,
    base_amount_idr: allocated.baseAmount,
    unique_code: allocated.uniqueCode,
    expected_amount_idr: allocated.expectedAmount,
    fee_breakdown: {
      ...feeCalc,
      base_amount_idr: allocated.baseAmount,
      unique_code: allocated.uniqueCode,
      expected_amount_idr: allocated.expectedAmount
    },
    ...gatewayCharge,
    status: 'pending'
  };

  let { data: txData, error: txErr } = await db
    .from('platform_payment_transactions')
    .insert(baseInsert)
    .select()
    .single();

  if (txErr && (txErr.message?.includes('expected_amount_idr') || txErr.message?.includes('base_amount_idr'))) {
    // Fallback apabila kolom baru 8H belum dijalankan di Supabase
    const { base_amount_idr, unique_code, expected_amount_idr, ...legacyInsert } = baseInsert;
    const retry = await db
      .from('platform_payment_transactions')
      .insert(legacyInsert)
      .select()
      .single();
    txData = retry.data;
    txErr = retry.error;
  }

  return { txData, txErr };
}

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
      scheduled_time,
      pay_with_wallet = false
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

    let selectedSvc = null;
    if (service_id) {
      const { data: providerServices } = await req.db
        .from('services')
        .select('id, title, price, service_mode')
        .eq('provider_id', provider_id);

      selectedSvc = (providerServices || []).find((s) => s.id === service_id) || null;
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

    const homecareFeeAmount = resolvedType === 'homecare_visit' ? (Number(provider.homecare_fee) || 0) : 0;
    const feeConfig = await loadBookingFeeConfig(req.db);
    const feeCalc = calculatePlatformBookingFee({
      servicePrice: Number(selectedSvc?.price) || 0,
      homecareFee: homecareFeeAmount,
      bookingType: resolvedType,
      config: feeConfig
    });
    const requiresUpfrontPayment = !feeCalc.waived && feeCalc.fee_amount > 0;
    const useWalletNow = requiresUpfrontPayment && Boolean(pay_with_wallet);

    if (useWalletNow) {
      const { data: walletRow, error: wErr } = await req.db
        .from('user_wallets')
        .select('balance_idr')
        .eq('user_id', req.user.id)
        .maybeSingle();

      if (wErr && wErr.message?.includes('user_wallets')) {
        return res.status(400).json({
          success: false,
          message: 'Fitur Saldo LayananSehat belum dimigrasi di Supabase. Jalankan server/schema.sql terbaru.'
        });
      }

      const currentBal = Number(walletRow?.balance_idr || 0);
      if (currentBal < feeCalc.fee_amount) {
        return res.status(400).json({
          success: false,
          code: 'INSUFFICIENT_WALLET_BALANCE',
          message: `Saldo LayananSehat Anda (Rp ${currentBal.toLocaleString('id-ID')}) tidak mencukupi untuk biaya reservasi Rp ${feeCalc.fee_amount.toLocaleString('id-ID')}.`
        });
      }
    }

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
        homecare_fee: homecareFeeAmount,
        estimated_service_price: feeCalc.basis_amount,
        platform_fee_rate: feeCalc.fee_rate,
        platform_fee_amount: feeCalc.fee_amount,
        platform_fee_status: requiresUpfrontPayment ? 'unpaid' : 'waived',
        chief_complaint: chief_complaint.trim(),
        scheduled_date: targetDate,
        scheduled_time: scheduled_time || '09:00',
        status: requiresUpfrontPayment ? 'awaiting_payment' : 'pending'
      })
      .select('*, providers(id, name, provider_kind, city, district, address, phone), services(id, title, price, service_mode)')
      .single();

    if (error) {
      if (error.message && (error.message.includes('platform_fee') || error.message.includes('bookings_status_check'))) {
        return res.status(400).json({
          success: false,
          message: 'Skema biaya platform & status awaiting_payment belum aktif di Supabase. Jalankan migrasi SQL server/schema.sql terbaru.'
        });
      }
      throw error;
    }

    let paymentTransaction = null;
    if (requiresUpfrontPayment) {
      const { txData, txErr } = await createPendingBookingPaymentTx(req.db, {
        booking: data,
        providerName: provider.name,
        serviceTitle: selectedSvc?.title,
        user: req.user,
        feeConfig,
        feeCalc,
        skipUniqueCode: useWalletNow
      });

      if (txErr) {
        if (txErr.message && txErr.message.includes('platform_payment_transactions')) {
          return res.status(400).json({
            success: false,
            message: 'Tabel platform_payment_transactions belum ada di Supabase. Jalankan migrasi SQL server/schema.sql terbaru.'
          });
        }
        throw txErr;
      }
      paymentTransaction = txData;

      if (useWalletNow) {
        const { data: rpcRes, error: rpcErr } = await req.db.rpc('pay_booking_with_wallet', {
          p_booking_id: data.id
        });
        if (rpcErr) {
          return res.status(400).json({
            success: false,
            booking: data,
            payment_transaction: txData,
            message: rpcErr.message?.includes('INSUFFICIENT_WALLET_BALANCE')
              ? 'Saldo LayananSehat tidak mencukupi. Booking tersimpan dan menunggu pembayaran di Portal Pasien.'
              : rpcErr.message
          });
        }

        const { data: paidBooking } = await req.db
          .from('bookings')
          .select('*, providers(id, name, provider_kind, city, district, address, phone), services(id, title, price, service_mode)')
          .eq('id', data.id)
          .single();

        const { data: paidTx } = await req.db
          .from('platform_payment_transactions')
          .select('*')
          .eq('id', txData.id)
          .maybeSingle();

        await createNotification(req.db, {
          userId: provider.owner_id,
          type: 'booking_new',
          title: resolvedType === 'homecare_visit' ? 'Permintaan Homecare Baru' : 'Booking Antrean Baru',
          message: `${data.patient_name} mengajukan ${resolvedType === 'homecare_visit' ? 'kunjungan ke rumah' : 'jadwal klinik'} pada ${data.scheduled_date} pukul ${data.scheduled_time} WIB.`,
          targetTab: 'provider',
          bookingId: data.id
        });

        await createNotification(req.db, {
          userId: req.user.id,
          type: 'booking_fee_paid',
          title: 'Booking Lunas via Saldo LayananSehat',
          message: `Biaya reservasi Rp ${Number(feeCalc.fee_amount).toLocaleString('id-ID')} dibayar dengan Saldo LayananSehat. Sisa saldo: Rp ${Number(rpcRes?.balance_after || 0).toLocaleString('id-ID')}.`,
          targetTab: 'patient',
          bookingId: data.id
        });

        return res.json({
          success: true,
          paid_with_wallet: true,
          wallet_balance_after: rpcRes?.balance_after ?? null,
          booking: paidBooking || { ...data, status: 'pending', platform_fee_status: 'paid' },
          payment_transaction: paidTx || { ...txData, status: 'paid', payment_channel: 'wallet' },
          booking_fee_config: feeConfig
        });
      }
    } else {
      await createNotification(req.db, {
        userId: provider.owner_id,
        type: 'booking_new',
        title: resolvedType === 'homecare_visit' ? 'Permintaan Homecare Baru' : 'Booking Antrean Baru',
        message: `${data.patient_name} mengajukan ${resolvedType === 'homecare_visit' ? 'kunjungan ke rumah' : 'jadwal klinik'} pada ${data.scheduled_date} pukul ${data.scheduled_time} WIB.`,
        targetTab: 'provider',
        bookingId: data.id
      });
    }

    return res.json({
      success: true,
      booking: data,
      payment_transaction: paymentTransaction,
      booking_fee_config: feeConfig
    });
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

    const bookingIds = rows.map((r) => r.id).filter(Boolean);
    const paymentTxMap = new Map();
    if (bookingIds.length > 0) {
      try {
        const { data: txRows } = await req.db
          .from('platform_payment_transactions')
          .select('*')
          .in('booking_id', bookingIds)
          .order('created_at', { ascending: false });

        (txRows || []).forEach((tx) => {
          if (!paymentTxMap.has(tx.booking_id)) {
            paymentTxMap.set(tx.booking_id, tx);
          }
        });
      } catch (txErr) {
        console.warn('getMyBookings payment tx skip:', txErr.message);
      }
    }

    const enriched = rows.map((row) => ({
      ...row,
      patient_summary: row.consultation_session_id
        ? sessionSummaryMap.get(row.consultation_session_id) || null
        : null,
      payment_transaction: paymentTxMap.get(row.id) || null
    }));

    return res.json({ success: true, bookings: enriched });
  } catch (err) {
    console.error('getMyBookings error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBookingPayment(req, res) {
  try {
    const { id } = req.params;
    const { data: booking, error } = await req.db
      .from('bookings')
      .select('*, providers(id, name), services(id, title, price)')
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .maybeSingle();

    if (error) throw error;
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    const feeConfig = await loadBookingFeeConfig(req.db);
    let { data: tx } = await req.db
      .from('platform_payment_transactions')
      .select('*')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!tx && booking.platform_fee_amount > 0 && booking.status === 'awaiting_payment') {
      const { txData: createdTx, txErr: createErr } = await createPendingBookingPaymentTx(req.db, {
        booking,
        providerName: booking.providers?.name,
        serviceTitle: booking.services?.title,
        user: req.user,
        feeConfig,
        feeCalc: {
          basis_amount: booking.estimated_service_price || 0,
          fee_rate: booking.platform_fee_rate || 0,
          fee_amount: booking.platform_fee_amount
        }
      });
      if (createErr) throw createErr;
      tx = createdTx;
    }

    const { data: walletRow } = await req.db
      .from('user_wallets')
      .select('balance_idr')
      .eq('user_id', req.user.id)
      .maybeSingle();

    return res.json({
      success: true,
      booking,
      payment_transaction: tx || null,
      booking_fee_config: feeConfig,
      wallet_balance_idr: Number(walletRow?.balance_idr || 0)
    });
  } catch (err) {
    console.error('getBookingPayment error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function confirmBookingPayment(req, res) {
  try {
    const { id } = req.params;
    const { payment_channel = 'qris', payment_method } = req.body || {};
    const useWallet = payment_channel === 'wallet' || payment_method === 'wallet';

    const { data: booking } = await req.db
      .from('bookings')
      .select('id, status, patient_user_id, patient_name, scheduled_date, scheduled_time, booking_type, platform_fee_amount, provider_id, providers(id, name, owner_id)')
      .eq('id', id)
      .eq('patient_user_id', req.user.id)
      .maybeSingle();

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
    }

    if (useWallet) {
      const { data: rpcRes, error: rpcErr } = await req.db.rpc('pay_booking_with_wallet', {
        p_booking_id: booking.id
      });

      if (rpcErr) {
        if (rpcErr.message?.includes('INSUFFICIENT_WALLET_BALANCE')) {
          return res.status(400).json({
            success: false,
            code: 'INSUFFICIENT_WALLET_BALANCE',
            message: 'Saldo LayananSehat tidak mencukupi untuk membayar biaya reservasi ini. Silakan top-up Saldo atau gunakan QRIS/Gateway.'
          });
        }
        if (rpcErr.message?.includes('pay_booking_with_wallet')) {
          return res.status(400).json({
            success: false,
            message: 'Fitur pembayaran via Saldo LayananSehat belum aktif di Supabase. Jalankan server/schema.sql terbaru.'
          });
        }
        throw rpcErr;
      }

      const { data: updatedBooking } = await req.db
        .from('bookings')
        .select('*, providers(id, name, owner_id, provider_kind, city, district, address, phone), services(id, title, price, service_mode)')
        .eq('id', booking.id)
        .single();

      const { data: updatedTx } = await req.db
        .from('platform_payment_transactions')
        .select('*')
        .eq('booking_id', booking.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!rpcRes?.already_paid) {
        if (booking.providers?.owner_id) {
          await createNotification(req.db, {
            userId: booking.providers.owner_id,
            type: 'booking_new',
            title: booking.booking_type === 'homecare_visit' ? 'Permintaan Homecare Baru' : 'Booking Antrean Baru',
            message: `${booking.patient_name} mengajukan ${booking.booking_type === 'homecare_visit' ? 'kunjungan ke rumah' : 'jadwal klinik'} pada ${booking.scheduled_date} pukul ${booking.scheduled_time} WIB.`,
            targetTab: 'provider',
            bookingId: booking.id
          });
        }

        await createNotification(req.db, {
          userId: req.user.id,
          type: 'booking_fee_paid',
          title: 'Biaya Reservasi Lunas via Saldo',
          message: `Biaya reservasi Rp ${Number(rpcRes?.amount_idr || booking.platform_fee_amount || 0).toLocaleString('id-ID')} dibayar dengan Saldo LayananSehat. Sisa saldo: Rp ${Number(rpcRes?.balance_after || 0).toLocaleString('id-ID')}.`,
          targetTab: 'patient',
          bookingId: booking.id
        });
      }

      return res.json({
        success: true,
        paid_with_wallet: true,
        wallet_balance_after: rpcRes?.balance_after ?? null,
        alreadyPaid: Boolean(rpcRes?.already_paid),
        booking: updatedBooking,
        transaction: updatedTx
      });
    }

    const { data: tx } = await req.db
      .from('platform_payment_transactions')
      .select('*')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!tx) {
      return res.status(404).json({ success: false, message: 'Transaksi pembayaran belum dibuat.' });
    }

    if (tx.gateway_name !== 'manual_ready') {
      return res.status(400).json({
        success: false,
        redirect_url: tx.gateway_payment_url,
        message:
          tx.gateway_name === 'qris_listener'
            ? 'Silakan selesaikan transfer QRIS / DANA sesuai nominal pas berkode unik. Status akan otomatis lunas setelah notifikasi masuk terdeteksi.'
            : 'Pembayaran harus diselesaikan melalui halaman Payment Gateway resmi (menunggu webhook konfirmasi).'
      });
    }

    const result = await settleBookingFeeTransaction(req.db, {
      orderCode: tx.order_code,
      paymentChannel: payment_channel,
      rawPayload: {
        mode: 'manual_ready_checkout_confirm',
        confirmed_by_patient: req.user.id,
        confirmed_at: new Date().toISOString()
      }
    });

    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('confirmBookingPayment error:', err);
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
    if (!['awaiting_payment', 'pending', 'accepted'].includes(existing.status)) {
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
      .in('status', ['awaiting_payment', 'pending', 'accepted'])
      .select()
      .single();

    if (error) throw error;

    if (existing.status === 'awaiting_payment') {
      try {
        await req.db
          .from('platform_payment_transactions')
          .update({ status: 'failed', updated_at: new Date().toISOString() })
          .eq('booking_id', id)
          .eq('status', 'pending');
      } catch {
        // non-blocking
      }
    } else {
      await createNotification(req.db, {
        userId: existing.providers?.owner_id,
        type: 'booking_cancelled',
        title: 'Pasien Membatalkan Booking',
        message: `${existing.patient_name} membatalkan jadwal ${existing.scheduled_date}. Alasan: ${reasonText}.`,
        targetTab: 'provider',
        bookingId: id
      });
    }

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
