import { createNotification } from '../services/notificationService.js';
import {
  loadBookingFeeConfig,
  generateWalletTopupCode,
  allocateUniquePaymentAmount,
  createGatewayCharge
} from '../services/paymentGatewayService.js';

export const WALLET_POLICY = {
  min_topup_idr: 20000,
  max_topup_idr: 10000000,
  quick_amounts: [25000, 50000, 100000, 250000, 500000],
  closed_loop: true,
  note: 'Saldo LayananSehat bersifat Closed-Loop (khusus transaksi di dalam platform LayananSehat dan tidak mendukung transfer antar-pengguna atau tarik tunai bebas).'
};

function isMissingWalletSchemaError(err) {
  const msg = String(err?.message || '');
  return (
    msg.includes('user_wallets') ||
    msg.includes('wallet_topup_orders') ||
    msg.includes('wallet_transactions') ||
    msg.includes('settle_wallet_topup_order') ||
    msg.includes('admin_adjust_user_wallet')
  );
}

export async function settleWalletTopupByCode(
  db,
  { orderCode, gatewayTransactionId = null, paymentChannel = null, rawPayload = null, adminNote = null }
) {
  const { data: rpcRes, error: rpcErr } = await db.rpc('settle_wallet_topup_order', {
    p_order_code: orderCode,
    p_gateway_tx_id: gatewayTransactionId,
    p_payment_channel: paymentChannel,
    p_raw_payload: rawPayload,
    p_admin_note: adminNote
  });

  if (rpcErr) {
    throw rpcErr;
  }

  if (rpcRes && !rpcRes.already_paid && rpcRes.user_id) {
    await createNotification(db, {
      userId: rpcRes.user_id,
      type: 'wallet_topup_paid',
      title: 'Top-Up Saldo LayananSehat Lunas',
      message: `Saldo sebesar Rp ${Number(rpcRes.amount_idr || 0).toLocaleString('id-ID')} (${rpcRes.order_code}) telah ditambahkan. Saldo Anda kini Rp ${Number(rpcRes.balance_after || 0).toLocaleString('id-ID')}.`,
      targetTab: 'patient'
    });
  }

  return rpcRes;
}

export async function getMyWallet(req, res) {
  try {
    const userId = req.user.id;
    const [walletRes, ordersRes, txRes, feeConfig] = await Promise.all([
      req.db.from('user_wallets').select('*').eq('user_id', userId).maybeSingle(),
      req.db
        .from('wallet_topup_orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(25),
      req.db
        .from('wallet_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40),
      loadBookingFeeConfig(req.db)
    ]);

    const schemaMissing =
      Boolean(walletRes.error && isMissingWalletSchemaError(walletRes.error)) ||
      Boolean(ordersRes.error && isMissingWalletSchemaError(ordersRes.error)) ||
      Boolean(txRes.error && isMissingWalletSchemaError(txRes.error));

    const wallet = walletRes.data || {
      user_id: userId,
      balance_idr: 0,
      total_topup_idr: 0,
      total_spent_idr: 0,
      total_refunded_idr: 0
    };

    return res.json({
      success: true,
      wallet,
      topupOrders: ordersRes.error ? [] : (ordersRes.data || []),
      transactions: txRes.error ? [] : (txRes.data || []),
      policy: WALLET_POLICY,
      gatewayConfig: feeConfig,
      schemaReady: !schemaMissing
    });
  } catch (err) {
    console.error('getMyWallet error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createWalletTopupOrder(req, res) {
  try {
    const userId = req.user.id;
    const { amount_idr, payment_channel = 'qris_dana', payment_proof_note } = req.body || {};
    const parsedAmount = parseInt(amount_idr, 10) || 0;

    if (parsedAmount < WALLET_POLICY.min_topup_idr || parsedAmount > WALLET_POLICY.max_topup_idr) {
      return res.status(400).json({
        success: false,
        message: `Nominal top-up Saldo LayananSehat minimal Rp ${WALLET_POLICY.min_topup_idr.toLocaleString('id-ID')} dan maksimal Rp ${WALLET_POLICY.max_topup_idr.toLocaleString('id-ID')}.`
      });
    }

    const feeConfig = await loadBookingFeeConfig(req.db);
    const orderCode = generateWalletTopupCode();
    const useUnique = feeConfig.payment_gateway_provider === 'qris_listener';
    const allocated = useUnique
      ? await allocateUniquePaymentAmount(req.db, parsedAmount)
      : { baseAmount: parsedAmount, uniqueCode: 0, expectedAmount: parsedAmount };

    const gatewayCharge = await createGatewayCharge({
      orderCode,
      amountIdr: allocated.expectedAmount,
      uniqueCode: allocated.uniqueCode,
      preferredChannel: payment_channel,
      customer: {
        name: req.profile?.full_name || 'Pengguna LayananSehat',
        phone: req.profile?.phone || undefined,
        email: req.user?.email || undefined
      },
      itemName: `Top-Up Saldo LayananSehat Rp ${allocated.expectedAmount.toLocaleString('id-ID')}`,
      config: feeConfig
    });

    const safeChannel = gatewayCharge.gateway_name === 'manual_ready'
      ? (['qris', 'transfer', 'va', 'dana', 'qris_dana'].includes(payment_channel) ? payment_channel : 'qris')
      : gatewayCharge.payment_channel;

    const insertPayload = {
      order_code: orderCode,
      user_id: userId,
      amount_idr: allocated.expectedAmount,
      base_amount_idr: allocated.baseAmount,
      unique_code: allocated.uniqueCode,
      expected_amount_idr: allocated.expectedAmount,
      ...gatewayCharge,
      payment_channel: safeChannel,
      payment_proof_note: payment_proof_note?.trim() || null,
      status: 'pending'
    };

    let { data, error } = await req.db
      .from('wallet_topup_orders')
      .insert(insertPayload)
      .select()
      .single();

    if (error && (error.message?.includes('expected_amount_idr') || error.message?.includes('base_amount_idr'))) {
      const { base_amount_idr, unique_code, expected_amount_idr, ...legacyPayload } = insertPayload;
      const retry = await req.db
        .from('wallet_topup_orders')
        .insert(legacyPayload)
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (isMissingWalletSchemaError(error)) {
        return res.status(400).json({
          success: false,
          message: 'Tabel Saldo LayananSehat belum aktif di Supabase. Jalankan migrasi SQL server/schema.sql terbaru.'
        });
      }
      throw error;
    }

    return res.json({
      success: true,
      order: {
        ...data,
        base_amount_idr: data.base_amount_idr ?? allocated.baseAmount,
        unique_code: data.unique_code ?? allocated.uniqueCode,
        expected_amount_idr: data.expected_amount_idr ?? allocated.expectedAmount
      },
      gatewayConfig: feeConfig
    });
  } catch (err) {
    console.error('createWalletTopupOrder error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getMyTopupOrderStatus(req, res) {
  try {
    const { id } = req.params;
    const [orderRes, walletRes] = await Promise.all([
      req.db
        .from('wallet_topup_orders')
        .select('*')
        .eq('id', id)
        .eq('user_id', req.user.id)
        .maybeSingle(),
      req.db
        .from('user_wallets')
        .select('balance_idr')
        .eq('user_id', req.user.id)
        .maybeSingle()
    ]);

    if (orderRes.error) throw orderRes.error;
    if (!orderRes.data) {
      return res.status(404).json({ success: false, message: 'Order top-up tidak ditemukan.' });
    }

    return res.json({
      success: true,
      order: orderRes.data,
      wallet_balance_idr: Number(walletRes.data?.balance_idr || 0)
    });
  } catch (err) {
    console.error('getMyTopupOrderStatus error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelMyTopupOrder(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await req.db
      .from('wallet_topup_orders')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', req.user.id)
      .eq('status', 'pending')
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(404).json({
        success: false,
        message: 'Order top-up pending tidak ditemukan atau sudah diproses.'
      });
    }

    return res.json({ success: true, order: data });
  } catch (err) {
    console.error('cancelMyTopupOrder error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminProcessWalletTopup(req, res) {
  try {
    const { id } = req.params;
    const { action, admin_note } = req.body || {};

    if (!['mark_paid', 'mark_expired', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Aksi top-up wallet tidak valid.' });
    }

    const { data: order, error: fetchErr } = await req.db
      .from('wallet_topup_orders')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order top-up Saldo LayananSehat tidak ditemukan.' });
    }

    if (action === 'mark_paid') {
      const settled = await settleWalletTopupByCode(req.db, {
        orderCode: order.order_code,
        paymentChannel: order.payment_channel || 'manual_admin',
        rawPayload: {
          verified_by_admin: req.user.id,
          verified_at: new Date().toISOString()
        },
        adminNote: admin_note
      });
      return res.json({ success: true, settled });
    }

    const nextStatus = action === 'reject' ? 'failed' : 'expired';
    const { data: updated, error: updErr } = await req.db
      .from('wallet_topup_orders')
      .update({
        status: nextStatus,
        admin_note: admin_note?.trim() || null,
        approved_by: req.user.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('status', 'pending')
      .select()
      .maybeSingle();

    if (updErr) throw updErr;
    if (!updated) {
      return res.status(400).json({ success: false, message: 'Order top-up sudah bukan berstatus pending.' });
    }

    await createNotification(req.db, {
      userId: order.user_id,
      type: 'wallet_topup_rejected',
      title: action === 'reject' ? 'Top-Up Saldo Ditolak' : 'Order Top-Up Kedaluwarsa',
      message: `Order top-up ${order.order_code} sebesar Rp ${Number(order.amount_idr || 0).toLocaleString('id-ID')} berstatus ${nextStatus}.${admin_note ? ` Catatan: ${admin_note.trim()}` : ''}`,
      targetTab: 'patient'
    });

    return res.json({ success: true, order: updated });
  } catch (err) {
    console.error('adminProcessWalletTopup error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminAdjustWallet(req, res) {
  try {
    const { user_id, direction = 'credit', amount_idr, description } = req.body || {};
    const parsedAmount = parseInt(amount_idr, 10) || 0;

    if (!user_id || !['credit', 'debit'].includes(direction) || parsedAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'User ID, arah mutasi (credit/debit), dan nominal positif wajib diisi.'
      });
    }

    const { data, error } = await req.db.rpc('admin_adjust_user_wallet', {
      p_target_user_id: user_id,
      p_direction: direction,
      p_amount_idr: parsedAmount,
      p_description: description?.trim() || 'Penyesuaian Saldo LayananSehat oleh Admin'
    });

    if (error) {
      if (error.message?.includes('INSUFFICIENT_WALLET_BALANCE')) {
        return res.status(400).json({
          success: false,
          message: 'Saldo user tidak mencukupi untuk dilakukan pengurangan.'
        });
      }
      throw error;
    }

    await createNotification(req.db, {
      userId: user_id,
      type: 'wallet_adjusted',
      title: direction === 'credit' ? 'Penambahan Saldo LayananSehat' : 'Penyesuaian Saldo LayananSehat',
      message: `${direction === 'credit' ? '+' : '-'}Rp ${parsedAmount.toLocaleString('id-ID')}: ${description?.trim() || 'Penyesuaian oleh Admin Platform'}. Saldo kini Rp ${Number(data?.balance_after || 0).toLocaleString('id-ID')}.`,
      targetTab: 'patient'
    });

    return res.json({ success: true, adjustment: data });
  } catch (err) {
    console.error('adminAdjustWallet error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
