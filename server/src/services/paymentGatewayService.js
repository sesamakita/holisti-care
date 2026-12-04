import crypto from 'crypto';
import { getJakartaDateString } from '../utils/clinicHelpers.js';
import { createNotification } from './notificationService.js';

export const DEFAULT_BOOKING_FEE_CONFIG = {
  enabled: true,
  fee_percent: 5,
  min_fee_idr: 2500,
  max_fee_idr: 25000,
  flat_fallback_idr: 5000,
  charge_homecare_transport: true,
  payment_gateway_provider: 'manual_ready',
  payment_expiry_minutes: 60,
  payment_instructions:
    'Selesaikan biaya layanan reservasi platform melalui QRIS / Virtual Account agar jadwal Anda langsung diteruskan ke antrean klinik.'
};

export function sanitizeBookingFeeConfig(raw = {}) {
  const feePercent = Math.min(30, Math.max(0, Number(raw.fee_percent ?? DEFAULT_BOOKING_FEE_CONFIG.fee_percent) || 0));
  const minFee = Math.max(0, parseInt(raw.min_fee_idr ?? DEFAULT_BOOKING_FEE_CONFIG.min_fee_idr, 10) || 0);
  const rawMax = Math.max(0, parseInt(raw.max_fee_idr ?? DEFAULT_BOOKING_FEE_CONFIG.max_fee_idr, 10) || 0);
  const maxFee = rawMax > 0 && rawMax < minFee ? minFee : rawMax;
  const flatFallback = Math.max(0, parseInt(raw.flat_fallback_idr ?? DEFAULT_BOOKING_FEE_CONFIG.flat_fallback_idr, 10) || 0);
  const expiryMinutes = Math.min(1440, Math.max(10, parseInt(raw.payment_expiry_minutes ?? DEFAULT_BOOKING_FEE_CONFIG.payment_expiry_minutes, 10) || 60));
  const gateway = ['manual_ready', 'midtrans', 'xendit'].includes(raw.payment_gateway_provider)
    ? raw.payment_gateway_provider
    : DEFAULT_BOOKING_FEE_CONFIG.payment_gateway_provider;

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_BOOKING_FEE_CONFIG.enabled,
    fee_percent: Number(feePercent.toFixed(2)),
    min_fee_idr: minFee,
    max_fee_idr: maxFee,
    flat_fallback_idr: flatFallback,
    charge_homecare_transport:
      raw.charge_homecare_transport !== undefined
        ? Boolean(raw.charge_homecare_transport)
        : DEFAULT_BOOKING_FEE_CONFIG.charge_homecare_transport,
    payment_gateway_provider: gateway,
    payment_expiry_minutes: expiryMinutes,
    payment_instructions: String(raw.payment_instructions || DEFAULT_BOOKING_FEE_CONFIG.payment_instructions).trim()
  };
}

export async function loadBookingFeeConfig(db) {
  try {
    const { data, error } = await db
      .from('platform_settings')
      .select('value')
      .eq('key', 'booking_fee_config')
      .maybeSingle();

    if (!error && data?.value) {
      return sanitizeBookingFeeConfig(data.value);
    }
  } catch {
    // Fallback ke default jika tabel platform_settings belum dimigrasi
  }
  return { ...DEFAULT_BOOKING_FEE_CONFIG };
}

/**
 * Menghitung Biaya Layanan Platform (Opsi A1: dibayar pasien di muka di luar tarif klinik).
 * Walk-in oleh klinik selalu gratis (0%).
 */
export function calculatePlatformBookingFee({
  servicePrice = 0,
  homecareFee = 0,
  bookingType = 'clinic_appointment',
  config = DEFAULT_BOOKING_FEE_CONFIG
}) {
  const safeCfg = sanitizeBookingFeeConfig(config);
  const numericServicePrice = Math.max(0, Number(servicePrice) || 0);
  const numericHomecareFee = bookingType === 'homecare_visit' ? Math.max(0, Number(homecareFee) || 0) : 0;

  if (bookingType === 'clinic_walkin' || !safeCfg.enabled) {
    return {
      waived: true,
      fee_amount: 0,
      fee_rate: 0,
      basis_amount: numericServicePrice + numericHomecareFee,
      service_price: numericServicePrice,
      homecare_fee: numericHomecareFee,
      computed_raw: 0,
      clamped_by: null
    };
  }

  const basisAmount = numericServicePrice + (safeCfg.charge_homecare_transport ? numericHomecareFee : 0);

  let rawFee = 0;
  if (basisAmount <= 0) {
    rawFee = safeCfg.flat_fallback_idr;
  } else {
    rawFee = Math.round((basisAmount * safeCfg.fee_percent) / 100);
  }

  let finalFee = rawFee;
  let clampedBy = null;
  if (safeCfg.min_fee_idr > 0 && finalFee < safeCfg.min_fee_idr) {
    finalFee = safeCfg.min_fee_idr;
    clampedBy = 'min';
  }
  if (safeCfg.max_fee_idr > 0 && finalFee > safeCfg.max_fee_idr) {
    finalFee = safeCfg.max_fee_idr;
    clampedBy = 'max';
  }

  return {
    waived: finalFee <= 0,
    fee_amount: finalFee,
    fee_rate: basisAmount > 0 ? safeCfg.fee_percent : 0,
    basis_amount: basisAmount,
    service_price: numericServicePrice,
    homecare_fee: numericHomecareFee,
    computed_raw: rawFee,
    clamped_by: clampedBy,
    min_fee_idr: safeCfg.min_fee_idr,
    max_fee_idr: safeCfg.max_fee_idr
  };
}

export function generatePaymentOrderCode() {
  const dateCompact = getJakartaDateString().replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `HC-FEE-${dateCompact}-${rand}`;
}

export function generateWalletTopupCode() {
  const dateCompact = getJakartaDateString().replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `HC-TOP-${dateCompact}-${rand}`;
}

/**
 * Adapter checkout Payment Gateway (Midtrans Snap, Xendit Invoice, atau Pra-Gateway Manual/Sandbox).
 */
export async function createGatewayCharge({
  orderCode,
  amountIdr,
  customer = {},
  itemName = 'Biaya Layanan Booking HolistiCare',
  config = DEFAULT_BOOKING_FEE_CONFIG
}) {
  const safeCfg = sanitizeBookingFeeConfig(config);
  const expiresAt = new Date(Date.now() + safeCfg.payment_expiry_minutes * 60000).toISOString();

  if (safeCfg.payment_gateway_provider === 'midtrans') {
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (serverKey) {
      const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
      const snapUrl = isProd
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
      const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;

      const resp = await fetch(snapUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: authHeader
        },
        body: JSON.stringify({
          transaction_details: { order_id: orderCode, gross_amount: amountIdr },
          item_details: [{ id: 'platform-booking-fee', price: amountIdr, quantity: 1, name: itemName.slice(0, 50) }],
          customer_details: {
            first_name: (customer.name || 'Pasien').slice(0, 40),
            phone: customer.phone || undefined,
            email: customer.email || undefined
          },
          expiry: { duration: safeCfg.payment_expiry_minutes, unit: 'minute' }
        })
      });

      const snapData = await resp.json();
      if (!resp.ok) {
        throw new Error(snapData?.error_messages?.[0] || 'Gagal membuat transaksi Midtrans.');
      }

      return {
        gateway_name: 'midtrans',
        payment_channel: 'snap_qris',
        gateway_transaction_id: snapData.token || null,
        gateway_payment_url: snapData.redirect_url || null,
        gateway_qr_string: null,
        gateway_raw_payload: snapData,
        expires_at: expiresAt
      };
    }
  }

  if (safeCfg.payment_gateway_provider === 'xendit') {
    const secretKey = process.env.XENDIT_SECRET_KEY;
    if (secretKey) {
      const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
      const resp = await fetch('https://api.xendit.co/v2/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader
        },
        body: JSON.stringify({
          external_id: orderCode,
          amount: amountIdr,
          description: itemName,
          invoice_duration: safeCfg.payment_expiry_minutes * 60,
          currency: 'IDR',
          customer: {
            given_names: customer.name || 'Pasien',
            mobile_number: customer.phone || undefined,
            email: customer.email || undefined
          }
        })
      });

      const xenditData = await resp.json();
      if (!resp.ok) {
        throw new Error(xenditData?.message || 'Gagal membuat invoice Xendit.');
      }

      return {
        gateway_name: 'xendit',
        payment_channel: 'xendit_invoice',
        gateway_transaction_id: xenditData.id || null,
        gateway_payment_url: xenditData.invoice_url || null,
        gateway_qr_string: null,
        gateway_raw_payload: xenditData,
        expires_at: xenditData.expiry_date || expiresAt
      };
    }
  }

  // Default: mode siap-gateway (QRIS/VA referensi internal sampai kredensial live diisi)
  return {
    gateway_name: safeCfg.payment_gateway_provider,
    payment_channel: 'qris',
    gateway_transaction_id: `PRE-${orderCode}`,
    gateway_payment_url: null,
    gateway_qr_string: `HOLISTICARE|${orderCode}|IDR|${amountIdr}`,
    gateway_raw_payload: {
      mode: safeCfg.payment_gateway_provider,
      ready_for_gateway: Boolean(process.env.MIDTRANS_SERVER_KEY || process.env.XENDIT_SECRET_KEY)
    },
    expires_at: expiresAt
  };
}

export function verifyWebhookSignature({ gateway, headers = {}, body = {} }) {
  if (gateway === 'midtrans') {
    const serverKey = process.env.MIDTRANS_SERVER_KEY;
    if (!serverKey) return false;
    const { order_id, status_code, gross_amount, signature_key } = body;
    if (!order_id || !status_code || !gross_amount || !signature_key) return false;
    const expected = crypto
      .createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${serverKey}`)
      .digest('hex');
    return expected === signature_key;
  }

  if (gateway === 'xendit') {
    const callbackToken = process.env.XENDIT_CALLBACK_TOKEN;
    if (!callbackToken) return false;
    return headers['x-callback-token'] === callbackToken;
  }

  const fallbackSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!fallbackSecret) return false;
  return headers['x-webhook-secret'] === fallbackSecret;
}

/**
 * Menyelesaikan transaksi biaya platform secara idempoten dan memindahkan booking ke antrean klinik ('pending').
 */
export async function settleBookingFeeTransaction(
  db,
  { orderCode, bookingId, gatewayTransactionId = null, paymentChannel = null, rawPayload = null }
) {
  let txQuery = db.from('platform_payment_transactions').select('*');
  if (orderCode) txQuery = txQuery.eq('order_code', orderCode);
  else if (bookingId) txQuery = txQuery.eq('booking_id', bookingId).order('created_at', { ascending: false }).limit(1);

  const { data: tx, error: txErr } = await txQuery.maybeSingle();
  if (txErr) throw txErr;
  if (!tx) {
    throw new Error('Transaksi pembayaran booking tidak ditemukan.');
  }

  if (tx.status === 'paid') {
    const { data: existingBooking } = await db
      .from('bookings')
      .select('*, providers(id, name, owner_id), services(id, title, price)')
      .eq('id', tx.booking_id)
      .maybeSingle();
    return { alreadyPaid: true, transaction: tx, booking: existingBooking };
  }

  const nowIso = new Date().toISOString();
  const { data: updatedTx, error: updTxErr } = await db
    .from('platform_payment_transactions')
    .update({
      status: 'paid',
      paid_at: nowIso,
      updated_at: nowIso,
      gateway_transaction_id: gatewayTransactionId || tx.gateway_transaction_id,
      payment_channel: paymentChannel || tx.payment_channel,
      gateway_raw_payload: rawPayload || tx.gateway_raw_payload
    })
    .eq('id', tx.id)
    .select()
    .single();

  if (updTxErr) throw updTxErr;

  const { data: bookingRow } = await db
    .from('bookings')
    .select('*, providers(id, name, owner_id)')
    .eq('id', tx.booking_id)
    .single();

  const nextStatus = bookingRow?.status === 'awaiting_payment' ? 'pending' : bookingRow?.status || 'pending';

  const { data: updatedBooking, error: updBookErr } = await db
    .from('bookings')
    .update({
      status: nextStatus,
      platform_fee_status: 'paid',
      platform_fee_paid_at: nowIso,
      updated_at: nowIso
    })
    .eq('id', tx.booking_id)
    .select('*, providers(id, name, owner_id, provider_kind, city, district, address, phone), services(id, title, price, service_mode)')
    .single();

  if (updBookErr) throw updBookErr;

  if (updatedBooking?.providers?.owner_id) {
    await createNotification(db, {
      userId: updatedBooking.providers.owner_id,
      type: 'booking_new',
      title: updatedBooking.booking_type === 'homecare_visit' ? 'Permintaan Homecare Baru' : 'Booking Antrean Baru',
      message: `${updatedBooking.patient_name} mengajukan ${
        updatedBooking.booking_type === 'homecare_visit' ? 'kunjungan ke rumah' : 'jadwal klinik'
      } pada ${updatedBooking.scheduled_date} pukul ${updatedBooking.scheduled_time} WIB.`,
      targetTab: 'provider',
      bookingId: updatedBooking.id
    });
  }

  if (updatedBooking?.patient_user_id) {
    await createNotification(db, {
      userId: updatedBooking.patient_user_id,
      type: 'booking_fee_paid',
      title: 'Pembayaran Biaya Reservasi Lunas',
      message: `Biaya layanan platform Rp ${Number(tx.amount_idr).toLocaleString('id-ID')} (${tx.order_code}) terkonfirmasi. Booking Anda diteruskan ke ${updatedBooking.providers?.name || 'klinik'}.`,
      targetTab: 'patient',
      bookingId: updatedBooking.id
    });
  }

  return { alreadyPaid: false, transaction: updatedTx, booking: updatedBooking };
}

/**
 * Mengembalikan status biaya platform ke refunded dan otomatis mengkreditkannya ke Saldo HolistiCare pasien.
 */
export async function refundBookingFeeTransaction(db, { bookingId, reason = 'Booking dibatalkan oleh penyedia layanan.' }) {
  const nowIso = new Date().toISOString();
  try {
    const { data: bookingInfo } = await db
      .from('bookings')
      .select('id, patient_user_id, platform_fee_amount, platform_fee_status')
      .eq('id', bookingId)
      .maybeSingle();

    const { data: rpcRes, error: rpcErr } = await db.rpc('refund_booking_to_wallet', {
      p_booking_id: bookingId,
      p_reason: reason
    });

    if (!rpcErr && rpcRes) {
      if (rpcRes.refunded === true && bookingInfo?.patient_user_id) {
        const refundedAmt = Number(rpcRes.amount_idr || bookingInfo.platform_fee_amount || 0);
        await createNotification(db, {
          userId: bookingInfo.patient_user_id,
          type: 'booking_fee_refunded',
          title: 'Refund Otomatis Masuk ke Saldo HolistiCare',
          message: `Biaya reservasi Rp ${refundedAmt.toLocaleString('id-ID')} otomatis dikembalikan ke Saldo HolistiCare Anda (Saldo kini: Rp ${Number(rpcRes.balance_after || 0).toLocaleString('id-ID')}) dan siap dipakai kembali.`,
          targetTab: 'patient',
          bookingId
        });
      }
      return rpcRes;
    }

    if (rpcErr && !rpcErr.message?.includes('refund_booking_to_wallet')) {
      console.warn('refund_booking_to_wallet warning:', rpcErr.message);
    }

    // Fallback apabila fungsi RPC wallet belum dijalankan di Supabase
    await db
      .from('bookings')
      .update({
        platform_fee_status: 'refunded',
        updated_at: nowIso
      })
      .eq('id', bookingId)
      .eq('platform_fee_status', 'paid');

    const { data: paidTx } = await db
      .from('platform_payment_transactions')
      .select('id, order_code, amount_idr, patient_user_id')
      .eq('booking_id', bookingId)
      .eq('status', 'paid')
      .maybeSingle();

    if (paidTx) {
      await db
        .from('platform_payment_transactions')
        .update({
          status: 'refunded',
          refunded_at: nowIso,
          refund_reason: reason,
          updated_at: nowIso
        })
        .eq('id', paidTx.id);

      if (paidTx.patient_user_id) {
        await createNotification(db, {
          userId: paidTx.patient_user_id,
          type: 'booking_fee_refunded',
          title: 'Biaya Reservasi Dikembalikan',
          message: `Karena booking dibatalkan penyedia, biaya layanan platform Rp ${Number(paidTx.amount_idr).toLocaleString('id-ID')} (${paidTx.order_code}) ditandai untuk pengembalian dana.`,
          targetTab: 'patient',
          bookingId
        });
      }
    }
  } catch (err) {
    console.warn('refundBookingFeeTransaction warning:', err.message);
  }
  return null;
}
