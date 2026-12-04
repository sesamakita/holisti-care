import crypto from 'crypto';
import { createNotification } from '../services/notificationService.js';
import { supabaseAdmin } from '../services/supabaseService.js';
import {
  DEFAULT_BOOKING_FEE_CONFIG,
  loadBookingFeeConfig,
  sanitizeBookingFeeConfig,
  verifyWebhookSignature,
  parseQrisListenerAmount,
  settleBookingFeeTransaction,
  refundBookingFeeTransaction
} from '../services/paymentGatewayService.js';
import { settleWalletTopupByCode } from './walletController.js';

export const DEFAULT_CREDIT_PRICING = {
  custom_unit_price: 5000,
  min_custom_credits: 5,
  payment_instructions:
    'Transfer ke rekening platform atau QRIS resmi LayananSehat, lalu cantumkan nama klinik/akun dan kode referensi transfer saat mengajukan top-up.',
  packages: [
    { id: 'starter', name: 'Starter 20', credits: 20, price: 95000, badge: 'Pemula' },
    { id: 'praktek', name: 'Praktek 50', credits: 50, price: 225000, badge: 'Hemat 10%' },
    { id: 'klinik', name: 'Klinik 150', credits: 150, price: 600000, badge: 'Terlaris • Hemat 20%' }
  ]
};

export async function loadCreditPricing(db) {
  try {
    const { data, error } = await db
      .from('platform_settings')
      .select('value')
      .eq('key', 'ai_credit_pricing')
      .maybeSingle();

    if (!error && data?.value) {
      return {
        ...DEFAULT_CREDIT_PRICING,
        ...data.value,
        packages: Array.isArray(data.value.packages) && data.value.packages.length > 0
          ? data.value.packages
          : DEFAULT_CREDIT_PRICING.packages
      };
    }
  } catch {
    // Fallback ke default jika tabel platform_settings belum dimigrasi
  }
  return DEFAULT_CREDIT_PRICING;
}

export async function getCreditPricing(req, res) {
  try {
    const pricing = await loadCreditPricing(req.db);
    return res.json({ success: true, pricing });
  } catch (err) {
    console.error('getCreditPricing error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getBookingFeeConfig(req, res) {
  try {
    const bookingFeeConfig = await loadBookingFeeConfig(req.db);
    return res.json({ success: true, bookingFeeConfig });
  } catch (err) {
    console.error('getBookingFeeConfig error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getMyCredits(req, res) {
  try {
    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }

    const pricing = await loadCreditPricing(req.db);
    const [ordersRes, ledgerRes] = await Promise.all([
      req.db
        .from('ai_credit_orders')
        .select('*')
        .eq('provider_id', provider.id)
        .order('created_at', { ascending: false })
        .limit(30),
      req.db
        .from('ai_credit_ledger')
        .select('*')
        .eq('provider_id', provider.id)
        .order('created_at', { ascending: false })
        .limit(30)
    ]);

    return res.json({
      success: true,
      ai_credits: provider.ai_credits ?? 5,
      pricing,
      orders: ordersRes.error ? [] : (ordersRes.data || []),
      ledger: ledgerRes.error ? [] : (ledgerRes.data || [])
    });
  } catch (err) {
    console.error('getMyCredits error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createCreditOrder(req, res) {
  try {
    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }

    const { package_id, custom_credits, payment_method = 'transfer', payment_proof_note } = req.body || {};

    if (payment_method === 'wallet') {
      const { data: walletOrderRes, error: rpcErr } = await req.db.rpc('buy_ai_credits_with_wallet', {
        p_provider_id: provider.id,
        p_package_id: package_id && package_id !== 'custom' ? package_id : null,
        p_custom_credits: !package_id || package_id === 'custom' ? (parseInt(custom_credits, 10) || 0) : null
      });

      if (rpcErr) {
        if (rpcErr.message?.includes('INSUFFICIENT_WALLET_BALANCE')) {
          return res.status(400).json({
            success: false,
            code: 'INSUFFICIENT_WALLET_BALANCE',
            message: 'Saldo LayananSehat Anda tidak mencukupi untuk membeli paket Kredit AI ini. Silakan top-up Saldo terlebih dahulu.'
          });
        }
        if (rpcErr.message?.includes('CREDIT_PACKAGE_NOT_FOUND')) {
          return res.status(400).json({ success: false, message: 'Paket kredit tidak ditemukan.' });
        }
        if (rpcErr.message?.includes('INVALID_CUSTOM_CREDITS')) {
          return res.status(400).json({ success: false, message: 'Jumlah kredit custom di luar batas ketentuan.' });
        }
        if (rpcErr.message?.includes('buy_ai_credits_with_wallet')) {
          return res.status(400).json({
            success: false,
            message: 'Fitur beli kredit instan via Saldo LayananSehat belum dimigrasi di Supabase. Jalankan server/schema.sql terbaru.'
          });
        }
        throw rpcErr;
      }

      await createNotification(req.db, {
        userId: req.user.id,
        type: 'credit_order_approved',
        title: 'Pembelian Kredit AI Lunas via Saldo',
        message: `${walletOrderRes.credits_amount} kredit (${walletOrderRes.package_name}) langsung ditambahkan ke akun praktek. Sisa Saldo LayananSehat: Rp ${Number(walletOrderRes.balance_after || 0).toLocaleString('id-ID')}.`,
        targetTab: 'provider'
      });

      return res.json({
        success: true,
        paid_with_wallet: true,
        result: walletOrderRes
      });
    }

    const pricing = await loadCreditPricing(req.db);

    let packageName = '';
    let creditsAmount = 0;
    let priceIdr = 0;

    if (package_id && package_id !== 'custom') {
      const pkg = (pricing.packages || []).find((p) => p.id === package_id);
      if (!pkg) {
        return res.status(400).json({ success: false, message: 'Paket kredit tidak ditemukan.' });
      }
      packageName = pkg.name;
      creditsAmount = parseInt(pkg.credits, 10) || 0;
      priceIdr = parseInt(pkg.price, 10) || 0;
    } else {
      const minCustom = Math.max(1, parseInt(pricing.min_custom_credits, 10) || 5);
      const unitPrice = Math.max(100, parseInt(pricing.custom_unit_price, 10) || 5000);
      const qty = parseInt(custom_credits, 10) || 0;
      if (qty < minCustom || qty > 10000) {
        return res.status(400).json({
          success: false,
          message: `Jumlah kredit pilihan sendiri minimal ${minCustom} dan maksimal 10.000 kredit.`
        });
      }
      packageName = `Kredit Custom (${qty} Kredit)`;
      creditsAmount = qty;
      priceIdr = qty * unitPrice;
    }

    const { data, error } = await req.db
      .from('ai_credit_orders')
      .insert({
        provider_id: provider.id,
        user_id: req.user.id,
        package_name: packageName,
        credits_amount: creditsAmount,
        price_idr: priceIdr,
        payment_method: ['transfer', 'qris', 'cash'].includes(payment_method) ? payment_method : 'transfer',
        payment_proof_note: payment_proof_note?.trim() || null,
        status: 'pending'
      })
      .select()
      .single();

    if (error) {
      if (error.message && error.message.includes('ai_credit_orders')) {
        return res.status(400).json({
          success: false,
          message: 'Tabel ai_credit_orders belum ada di Supabase. Jalankan migrasi SQL schema.sql terbaru.'
        });
      }
      throw error;
    }

    return res.json({ success: true, order: data });
  } catch (err) {
    console.error('createCreditOrder error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function redeemCreditVoucher(req, res) {
  try {
    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }

    const { code } = req.body || {};
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      return res.status(400).json({ success: false, message: 'Kode voucher wajib diisi.' });
    }

    const { data, error } = await req.db.rpc('redeem_ai_credit_voucher', {
      p_code: cleanCode,
      p_provider_id: provider.id
    });

    if (error) {
      const msg = error.message || '';
      if (msg.includes('redeem_ai_credit_voucher') || error.code === 'PGRST202') {
        return res.status(400).json({
          success: false,
          message: 'Fungsi voucher belum aktif di Supabase. Jalankan migrasi SQL server/schema.sql terbaru.'
        });
      }
      return res.status(400).json({ success: false, message: msg || 'Gagal menukarkan kode voucher.' });
    }

    return res.json({
      success: true,
      code: data?.code || cleanCode,
      credits_added: Number(data?.credits_added) || 0,
      balance_after: Number(data?.balance_after) ?? provider.ai_credits
    });
  } catch (err) {
    console.error('redeemCreditVoucher error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createReport(req, res) {
  try {
    const { target_provider_id, booking_id, category, description } = req.body || {};
    if (!category || !description || !description.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Kategori dan uraian pengaduan wajib diisi.'
      });
    }

    const { data, error } = await req.db
      .from('platform_reports')
      .insert({
        reporter_user_id: req.user.id,
        reporter_role: req.profile?.role || 'patient',
        target_provider_id: target_provider_id || null,
        booking_id: booking_id || null,
        category: category.trim(),
        description: description.trim(),
        status: 'open'
      })
      .select()
      .single();

    if (error) {
      if (error.message && error.message.includes('platform_reports')) {
        return res.status(400).json({
          success: false,
          message: 'Tabel platform_reports belum ada di Supabase. Jalankan migrasi SQL schema.sql terbaru.'
        });
      }
      throw error;
    }

    return res.json({ success: true, report: data });
  } catch (err) {
    console.error('createReport error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getMyReports(req, res) {
  try {
    const { data, error } = await req.db
      .from('platform_reports')
      .select('*, providers(name)')
      .eq('reporter_user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.json({ success: true, reports: [] });
    }
    return res.json({ success: true, reports: data || [] });
  } catch (err) {
    console.error('getMyReports error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/* ==================== ADMIN PLATFORM ==================== */

export async function getAdminOverview(req, res) {
  try {
    const [
      providersRes,
      ordersRes,
      reportsRes,
      bookingsCountRes,
      patientsCountRes,
      pricing,
      bookingFeeConfig,
      paymentTxRes,
      vouchersRes,
      credAssistRes,
      walletTopupsRes,
      walletsSummaryRes
    ] = await Promise.all([
      req.db
        .from('providers')
        .select('*')
        .order('created_at', { ascending: false }),
      req.db
        .from('ai_credit_orders')
        .select('*, providers(name, city, owner_id)')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db
        .from('platform_reports')
        .select('*, providers(name)')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db.from('bookings').select('id', { count: 'exact', head: true }),
      req.db.from('patients').select('id', { count: 'exact', head: true }),
      loadCreditPricing(req.db),
      loadBookingFeeConfig(req.db),
      req.db
        .from('platform_payment_transactions')
        .select('*, providers(name), bookings(patient_name, scheduled_date, status, booking_type)')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db
        .from('ai_credit_vouchers')
        .select('*, providers:redeemed_by_provider_id(name)')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db
        .from('credential_assist_requests')
        .select('*, providers(name, provider_kind, verification_status, str_number, sip_number)')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db
        .from('wallet_topup_orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      req.db
        .from('user_wallets')
        .select('user_id, balance_idr, total_topup_idr, total_spent_idr, total_refunded_idr')
    ]);

    const providers = providersRes.error ? [] : (providersRes.data || []);
    const creditOrders = ordersRes.error ? [] : (ordersRes.data || []);
    const reports = reportsRes.error ? [] : (reportsRes.data || []);
    const paymentTransactions = paymentTxRes.error ? [] : (paymentTxRes.data || []);
    const creditVouchers = vouchersRes.error ? [] : (vouchersRes.data || []);
    const credentialRequests = credAssistRes.error ? [] : (credAssistRes.data || []);
    const rawWalletTopups = walletTopupsRes.error ? [] : (walletTopupsRes.data || []);
    const walletRows = walletsSummaryRes.error ? [] : (walletsSummaryRes.data || []);

    // Perkaya walletTopupOrders & userWallets dengan profil pengguna
    const walletUserIds = [
      ...new Set([
        ...rawWalletTopups.map((t) => t.user_id).filter(Boolean),
        ...walletRows.map((w) => w.user_id).filter(Boolean)
      ])
    ];
    let profileMap = new Map();
    if (walletUserIds.length > 0) {
      const { data: profList } = await req.db
        .from('profiles')
        .select('id, full_name, phone, role')
        .in('id', walletUserIds);
      (profList || []).forEach((pr) => profileMap.set(pr.id, pr));
    }

    const walletTopupOrders = rawWalletTopups.map((ord) => ({
      ...ord,
      profile: profileMap.get(ord.user_id) || null
    }));

    const userWallets = walletRows
      .map((w) => ({
        ...w,
        profile: profileMap.get(w.user_id) || null
      }))
      .sort((a, b) => Number(b.balance_idr || 0) - Number(a.balance_idr || 0));

    const pendingWalletTopups = walletTopupOrders.filter((t) => t.status === 'pending').length;
    const paidWalletTopupsRevenue = walletTopupOrders
      .filter((t) => t.status === 'paid')
      .reduce((sum, t) => sum + (Number(t.amount_idr) || 0), 0);
    const totalWalletLiability = userWallets.reduce((sum, w) => sum + (Number(w.balance_idr) || 0), 0);

    const approvedCreditRevenue = creditOrders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (Number(o.price_idr) || 0), 0);

    const paidBookingFeeRevenue = paymentTransactions
      .filter((t) => t.status === 'paid')
      .reduce((sum, t) => sum + (Number(t.amount_idr) || 0), 0);

    const pendingPaymentTransactions = paymentTransactions.filter((t) => t.status === 'pending').length;
    const pendingCredentialRequests = credentialRequests.filter((r) =>
      ['review', 'awaiting_payment', 'in_progress'].includes(r.status)
    ).length;

    return res.json({
      success: true,
      stats: {
        totalProviders: providers.length,
        pendingVerifications: providers.filter((p) => p.verification_status === 'pending').length,
        suspendedProviders: providers.filter((p) => p.is_suspended === true).length,
        totalBookings: bookingsCountRes.count || 0,
        totalPatients: patientsCountRes.count || 0,
        pendingCreditOrders: creditOrders.filter((o) => o.status === 'pending').length,
        openReports: reports.filter((r) => ['open', 'investigating'].includes(r.status)).length,
        approvedCreditRevenue,
        paidBookingFeeRevenue,
        pendingPaymentTransactions,
        pendingCredentialRequests,
        pendingWalletTopups,
        paidWalletTopupsRevenue,
        totalWalletLiability
      },
      providers,
      creditOrders,
      reports,
      pricing,
      bookingFeeConfig,
      paymentTransactions,
      creditVouchers,
      credentialRequests,
      walletTopupOrders,
      userWallets
    });
  } catch (err) {
    console.error('getAdminOverview error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function verifyProvider(req, res) {
  try {
    const { id } = req.params;
    const { verification_status, verification_note } = req.body || {};

    if (!['verified', 'rejected', 'pending'].includes(verification_status)) {
      return res.status(400).json({ success: false, message: 'Status verifikasi tidak valid.' });
    }
    if (verification_status === 'rejected' && (!verification_note || !verification_note.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Catatan alasan wajib diisi saat menolak verifikasi STR/SIP.'
      });
    }

    const { data, error } = await req.db
      .from('providers')
      .update({
        verification_status,
        verification_note: verification_note?.trim() || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: data.owner_id,
      type: `provider_verification_${verification_status}`,
      title:
        verification_status === 'verified'
          ? 'Verifikasi STR/SIP Disetujui'
          : verification_status === 'rejected'
            ? 'Verifikasi STR/SIP Ditolak'
            : 'Status Verifikasi Diperbarui',
      message:
        verification_status === 'verified'
          ? `Selamat! Kredensial STR/SIP ${data.name} telah diverifikasi Admin Platform dan badge resmi aktif.`
          : `Pengajuan verifikasi ${data.name} berstatus ${verification_status}.${verification_note ? ` Catatan: ${verification_note.trim()}` : ''}`,
      targetTab: 'provider'
    });

    return res.json({ success: true, provider: data });
  } catch (err) {
    console.error('verifyProvider error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function toggleSuspendProvider(req, res) {
  try {
    const { id } = req.params;
    const { is_suspended, suspended_reason } = req.body || {};
    const suspendFlag = Boolean(is_suspended);

    if (suspendFlag && (!suspended_reason || !suspended_reason.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Alasan penonaktifan (suspend) wajib diisi.'
      });
    }

    const { data, error } = await req.db
      .from('providers')
      .update({
        is_suspended: suspendFlag,
        suspended_reason: suspendFlag ? suspended_reason.trim() : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: data.owner_id,
      type: suspendFlag ? 'provider_suspended' : 'provider_unsuspended',
      title: suspendFlag ? 'Akun Praktek Disuspend Admin Platform' : 'Suspend Praktek Dicabut',
      message: suspendFlag
        ? `${data.name} dinonaktifkan sementara oleh Admin Platform. Alasan: ${suspended_reason.trim()}`
        : `Suspend untuk ${data.name} telah dicabut dan layanan kembali aktif.`,
      targetTab: 'provider'
    });

    return res.json({ success: true, provider: data });
  } catch (err) {
    console.error('toggleSuspendProvider error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function processCreditOrder(req, res) {
  try {
    const { id } = req.params;
    const { status, admin_note } = req.body || {};

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status proses order tidak valid.' });
    }

    const { data: order, error: fetchErr } = await req.db
      .from('ai_credit_orders')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchErr || !order) {
      return res.status(404).json({ success: false, message: 'Order kredit tidak ditemukan.' });
    }
    if (order.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'Order kredit ini sudah diproses sebelumnya.' });
    }

    let nextBalance = null;
    if (status === 'approved') {
      const { data: prov } = await req.db
        .from('providers')
        .select('id, ai_credits')
        .eq('id', order.provider_id)
        .single();

      const current = Number(prov?.ai_credits) || 0;
      nextBalance = current + (Number(order.credits_amount) || 0);

      const { error: creditErr } = await req.db
        .from('providers')
        .update({ ai_credits: nextBalance, updated_at: new Date().toISOString() })
        .eq('id', order.provider_id);

      if (creditErr) throw creditErr;

      await req.db.from('ai_credit_ledger').insert({
        provider_id: order.provider_id,
        delta: Number(order.credits_amount),
        balance_after: nextBalance,
        reason: `Top-up disetujui: ${order.package_name}`,
        reference_id: order.id
      });
    }

    const { data: updatedOrder, error: updErr } = await req.db
      .from('ai_credit_orders')
      .update({
        status,
        admin_note: admin_note?.trim() || null,
        approved_by: req.user.id,
        approved_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (updErr) throw updErr;

    await createNotification(req.db, {
      userId: order.user_id,
      type: `credit_order_${status}`,
      title: status === 'approved' ? 'Top-Up Kredit AI Disetujui' : 'Top-Up Kredit AI Ditolak',
      message:
        status === 'approved'
          ? `${order.credits_amount} kredit (${order.package_name}) telah ditambahkan. Saldo kini: ${nextBalance} kredit.`
          : `Pengajuan top-up ${order.package_name} ditolak.${admin_note ? ` Catatan: ${admin_note.trim()}` : ''}`,
      targetTab: 'provider'
    });

    return res.json({ success: true, order: updatedOrder, balance_after: nextBalance });
  } catch (err) {
    console.error('processCreditOrder error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateCreditPricing(req, res) {
  try {
    const { packages, custom_unit_price, min_custom_credits, payment_instructions } = req.body || {};
    if (!Array.isArray(packages) || packages.length === 0) {
      return res.status(400).json({ success: false, message: 'Minimal harus ada 1 paket kredit AI.' });
    }

    const sanitizedPackages = packages.map((p, idx) => ({
      id: String(p.id || `pkg_${idx + 1}`).trim(),
      name: String(p.name || `Paket ${idx + 1}`).trim(),
      credits: Math.max(1, parseInt(p.credits, 10) || 10),
      price: Math.max(0, parseInt(p.price, 10) || 0),
      badge: String(p.badge || '').trim()
    }));

    const value = {
      custom_unit_price: Math.max(100, parseInt(custom_unit_price, 10) || 5000),
      min_custom_credits: Math.max(1, parseInt(min_custom_credits, 10) || 5),
      payment_instructions: String(payment_instructions || DEFAULT_CREDIT_PRICING.payment_instructions).trim(),
      packages: sanitizedPackages
    };

    const { data, error } = await req.db
      .from('platform_settings')
      .upsert({
        key: 'ai_credit_pricing',
        value,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return res.json({ success: true, pricing: data.value });
  } catch (err) {
    console.error('updateCreditPricing error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function generateCreditVouchers(req, res) {
  try {
    const { credits_amount, quantity = 1, prefix = 'HC', note = '' } = req.body || {};
    const credits = parseInt(credits_amount, 10);
    const qty = Math.min(50, Math.max(1, parseInt(quantity, 10) || 1));

    if (!Number.isInteger(credits) || credits < 1 || credits > 10000) {
      return res.status(400).json({
        success: false,
        message: 'Pilih jumlah kredit voucher yang valid (1 - 10.000 kredit).'
      });
    }

    const cleanPrefix = (String(prefix || 'HC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)) || 'HC';
    const cleanNote = note?.trim() || null;

    const rows = Array.from({ length: qty }, () => ({
      code: `${cleanPrefix}-${credits}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      credits_amount: credits,
      note: cleanNote,
      is_redeemed: false,
      created_by: req.user?.id || null
    }));

    const { data, error } = await req.db
      .from('ai_credit_vouchers')
      .insert(rows)
      .select();

    if (error) {
      if (error.message && error.message.includes('ai_credit_vouchers')) {
        return res.status(400).json({
          success: false,
          message: 'Tabel ai_credit_vouchers belum ada di Supabase. Jalankan migrasi SQL server/schema.sql terbaru.'
        });
      }
      throw error;
    }

    return res.json({ success: true, vouchers: data || [] });
  } catch (err) {
    console.error('generateCreditVouchers error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteCreditVoucher(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await req.db
      .from('ai_credit_vouchers')
      .delete()
      .eq('id', id)
      .eq('is_redeemed', false)
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(400).json({
        success: false,
        message: 'Voucher tidak ditemukan atau sudah pernah ditukarkan sehingga tidak dapat dihapus.'
      });
    }
    return res.json({ success: true, deletedId: id });
  } catch (err) {
    console.error('deleteCreditVoucher error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function resolveReport(req, res) {
  try {
    const { id } = req.params;
    const { status, admin_resolution } = req.body || {};

    if (!['open', 'investigating', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status pengaduan tidak valid.' });
    }

    const { data, error } = await req.db
      .from('platform_reports')
      .update({
        status,
        admin_resolution: admin_resolution?.trim() || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    await createNotification(req.db, {
      userId: data.reporter_user_id,
      type: 'report_updated',
      title: 'Pembaruan Pengaduan Platform',
      message: `Laporan Anda (${data.category}) kini berstatus "${status}".${admin_resolution ? ` Tindak lanjut: ${admin_resolution.trim()}` : ''}`,
      targetTab: data.reporter_role === 'patient' ? 'patient' : 'provider'
    });

    return res.json({ success: true, report: data });
  } catch (err) {
    console.error('resolveReport error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateBookingFeeConfig(req, res) {
  try {
    const raw = req.body || {};
    const sanitized = sanitizeBookingFeeConfig({
      ...DEFAULT_BOOKING_FEE_CONFIG,
      ...raw
    });

    const { data, error } = await req.db
      .from('platform_settings')
      .upsert({
        key: 'booking_fee_config',
        value: sanitized,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return res.json({ success: true, bookingFeeConfig: data.value });
  } catch (err) {
    console.error('updateBookingFeeConfig error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function processPaymentTransaction(req, res) {
  try {
    const { id } = req.params;
    const { action, reason } = req.body || {};

    if (!['mark_paid', 'mark_refunded', 'mark_expired'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Aksi transaksi tidak valid.' });
    }

    const { data: tx, error: txErr } = await req.db
      .from('platform_payment_transactions')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (txErr) throw txErr;
    if (!tx) {
      return res.status(404).json({ success: false, message: 'Transaksi pembayaran tidak ditemukan.' });
    }

    if (action === 'mark_paid') {
      const result = await settleBookingFeeTransaction(req.db, {
        orderCode: tx.order_code,
        paymentChannel: tx.payment_channel || 'manual_admin',
        rawPayload: { verified_by_admin: req.user?.id, verified_at: new Date().toISOString() }
      });
      return res.json({ success: true, ...result });
    }

    if (action === 'mark_refunded') {
      await refundBookingFeeTransaction(req.db, {
        bookingId: tx.booking_id,
        reason: reason?.trim() || 'Refund dikonfirmasi oleh Admin Platform.'
      });
      return res.json({ success: true, message: 'Transaksi ditandai refunded.' });
    }

    const { data: expiredTx, error: expErr } = await req.db
      .from('platform_payment_transactions')
      .update({ status: 'expired', updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (expErr) throw expErr;
    return res.json({ success: true, transaction: expiredTx });
  } catch (err) {
    console.error('processPaymentTransaction error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

async function processQrisListenerWebhook(req, res) {
  if (!process.env.PAYMENT_WEBHOOK_SECRET) {
    return res.status(503).json({
      success: false,
      matched: false,
      message: 'PAYMENT_WEBHOOK_SECRET belum dikonfigurasi pada environment server.'
    });
  }

  const isValid = verifyWebhookSignature({
    gateway: 'qris_listener',
    headers: req.headers,
    body: req.body || {}
  });
  if (!isValid) {
    return res.status(401).json({
      success: false,
      matched: false,
      message: 'Unauthorized webhook secret.'
    });
  }

  const body = req.body || {};
  const amount = parseQrisListenerAmount(body);
  if (!amount || amount <= 0) {
    return res.status(400).json({
      success: false,
      matched: false,
      message: 'Nominal transfer tidak ditemukan pada payload notifikasi.'
    });
  }

  const nowMs = Date.now();
  const cutoffIso = new Date(nowMs - 90 * 60 * 1000).toISOString();

  const [topupRes, bookingRes] = await Promise.all([
    supabaseAdmin
      .from('wallet_topup_orders')
      .select('*')
      .eq('status', 'pending')
      .eq('amount_idr', amount)
      .gte('created_at', cutoffIso)
      .order('created_at', { ascending: false }),
    supabaseAdmin
      .from('platform_payment_transactions')
      .select('*')
      .eq('status', 'pending')
      .eq('amount_idr', amount)
      .gte('created_at', cutoffIso)
      .order('created_at', { ascending: false })
  ]);

  const notExpired = (row) => !row.expires_at || new Date(row.expires_at).getTime() >= nowMs;
  const walletMatches = (topupRes.data || []).filter(notExpired).map((o) => ({ kind: 'wallet_topup', row: o }));
  const bookingMatches = (bookingRes.data || []).filter(notExpired).map((t) => ({ kind: 'booking_fee', row: t }));
  const allMatches = [...walletMatches, ...bookingMatches];

  if (allMatches.length === 1) {
    const match = allMatches[0];
    const rawPayload = {
      ...body,
      detected_amount: amount,
      listener_matched_at: new Date(nowMs).toISOString()
    };

    if (match.kind === 'wallet_topup') {
      const settled = await settleWalletTopupByCode(supabaseAdmin, {
        orderCode: match.row.order_code,
        gatewayTransactionId: `QRIS-${amount}-${nowMs}`,
        paymentChannel: 'qris_listener',
        rawPayload
      });
      return res.json({
        success: true,
        matched: true,
        type: 'wallet_topup',
        order_code: match.row.order_code,
        alreadyPaid: Boolean(settled?.already_paid)
      });
    }

    const settledBooking = await settleBookingFeeTransaction(supabaseAdmin, {
      orderCode: match.row.order_code,
      gatewayTransactionId: `QRIS-${amount}-${nowMs}`,
      paymentChannel: 'qris_listener',
      rawPayload
    });
    return res.json({
      success: true,
      matched: true,
      type: 'booking_fee',
      order_code: match.row.order_code,
      alreadyPaid: Boolean(settledBooking?.alreadyPaid)
    });
  }

  if (allMatches.length > 1) {
    return res.json({
      success: true,
      matched: false,
      ambiguous: true,
      count: allMatches.length,
      message: `Terdapat ${allMatches.length} transaksi pending dengan nominal identik Rp ${amount.toLocaleString('id-ID')}; butuh verifikasi manual Admin.`
    });
  }

  return res.json({
    success: true,
    matched: false,
    message: `Tidak ditemukan order pending aktif dengan nominal Rp ${amount.toLocaleString('id-ID')}.`
  });
}

export async function handlePaymentWebhook(req, res) {
  try {
    const { gateway } = req.params;
    if (gateway === 'qris_listener' || gateway === 'qris-listener') {
      return await processQrisListenerWebhook(req, res);
    }

    if (!['midtrans', 'xendit', 'manual_ready'].includes(gateway)) {
      return res.status(400).json({ success: false, message: 'Gateway tidak dikenali.' });
    }

    const isValid = verifyWebhookSignature({
      gateway,
      headers: req.headers,
      body: req.body || {}
    });

    if (!isValid) {
      return res.status(401).json({ success: false, message: 'Signature webhook tidak valid.' });
    }

    const body = req.body || {};
    let orderCode = null;
    let isPaid = false;
    let isFailedOrExpired = false;
    let gatewayTxId = null;
    let paymentChannel = gateway;

    if (gateway === 'midtrans') {
      orderCode = body.order_id;
      gatewayTxId = body.transaction_id || null;
      paymentChannel = body.payment_type || 'midtrans';
      const txStatus = String(body.transaction_status || '').toLowerCase();
      const fraudStatus = String(body.fraud_status || '').toLowerCase();
      isPaid = txStatus === 'settlement' || (txStatus === 'capture' && fraudStatus !== 'deny' && fraudStatus !== 'challenge');
      isFailedOrExpired = ['expire', 'cancel', 'deny', 'failure'].includes(txStatus);
    } else if (gateway === 'xendit') {
      orderCode = body.external_id;
      gatewayTxId = body.id || null;
      paymentChannel = body.payment_channel || body.payment_method || 'xendit';
      const txStatus = String(body.status || '').toUpperCase();
      isPaid = txStatus === 'PAID' || txStatus === 'SETTLED';
      isFailedOrExpired = ['EXPIRED', 'FAILED'].includes(txStatus);
    } else {
      orderCode = body.order_code;
      isPaid = body.status === 'paid';
      isFailedOrExpired = ['expired', 'failed'].includes(body.status);
    }

    if (!orderCode) {
      return res.status(400).json({ success: false, message: 'order_code / order_id tidak ditemukan di payload webhook.' });
    }

    if (isPaid) {
      if (String(orderCode).startsWith('HC-TOP-')) {
        const walletResult = await settleWalletTopupByCode(supabaseAdmin, {
          orderCode,
          gatewayTransactionId: gatewayTxId,
          paymentChannel,
          rawPayload: body
        });
        return res.json({
          success: true,
          settled: true,
          wallet_topup: true,
          alreadyPaid: Boolean(walletResult?.already_paid)
        });
      }

      const result = await settleBookingFeeTransaction(supabaseAdmin, {
        orderCode,
        gatewayTransactionId: gatewayTxId,
        paymentChannel,
        rawPayload: body
      });
      return res.json({ success: true, settled: true, alreadyPaid: result.alreadyPaid });
    }

    if (isFailedOrExpired) {
      if (String(orderCode).startsWith('HC-TOP-')) {
        await supabaseAdmin
          .from('wallet_topup_orders')
          .update({
            status: 'expired',
            gateway_raw_payload: body,
            updated_at: new Date().toISOString()
          })
          .eq('order_code', orderCode)
          .eq('status', 'pending');
      } else {
        await supabaseAdmin
          .from('platform_payment_transactions')
          .update({
            status: 'expired',
            gateway_raw_payload: body,
            updated_at: new Date().toISOString()
          })
          .eq('order_code', orderCode)
          .eq('status', 'pending');
      }
    }

    return res.json({ success: true, settled: false });
  } catch (err) {
    console.error('handlePaymentWebhook error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/* ==================== PENDAMPINGAN PERIZINAN RESMI (STR / SIP / SIPT-STPT) ==================== */

const CREDENTIAL_ASSIST_ENABLED = false;
const VALID_ASSIST_TYPES = ['str_seumur_hidup', 'sip_nakes', 'sipt_stpt', 'nib_izin_klinik'];
const VALID_ASSIST_STATUSES = ['review', 'awaiting_payment', 'in_progress', 'completed', 'rejected', 'cancelled'];
const ASSIST_TYPE_LABELS = {
  str_seumur_hidup: 'Pendampingan STR Seumur Hidup',
  sip_nakes: 'Pendampingan SIP / SIPP / SIPB',
  sipt_stpt: 'Pendampingan SIPT / STPT',
  nib_izin_klinik: 'Pendampingan NIB & Izin Klinik (OSS)'
};

export async function getMyCredentialAssistRequests(req, res) {
  try {
    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }

    const { data, error } = await req.db
      .from('credential_assist_requests')
      .select('*')
      .eq('provider_id', provider.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.json({ success: true, requests: [] });
    }
    return res.json({ success: true, requests: data || [] });
  } catch (err) {
    console.error('getMyCredentialAssistRequests error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function createCredentialAssistRequest(req, res) {
  try {
    if (!CREDENTIAL_ASSIST_ENABLED) {
      return res.status(503).json({
        success: false,
        message: 'Layanan pendampingan pengurusan STR / SIP / SIPT saat ini belum tersedia.'
      });
    }

    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }

    const {
      request_type,
      applicant_name,
      whatsapp_phone,
      profession_label,
      practice_city,
      has_education_certificate,
      has_ktp_and_domicile,
      applicant_notes
    } = req.body || {};

    if (!VALID_ASSIST_TYPES.includes(request_type)) {
      return res.status(400).json({ success: false, message: 'Jenis pengajuan perizinan tidak valid.' });
    }
    if (!applicant_name?.trim() || !whatsapp_phone?.trim() || !practice_city?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama pemohon, nomor WhatsApp aktif, dan Kota/Kabupaten praktik wajib diisi.'
      });
    }
    if (!has_education_certificate || !has_ktp_and_domicile) {
      return res.status(400).json({
        success: false,
        message:
          'Pendampingan perizinan resmi wajib memenuhi syarat kepemilikan ijazah/sertifikat kompetensi asli serta KTP & domisili praktik.'
      });
    }

    const { data: existingOpen } = await req.db
      .from('credential_assist_requests')
      .select('id')
      .eq('provider_id', provider.id)
      .eq('request_type', request_type)
      .in('status', ['review', 'awaiting_payment', 'in_progress'])
      .limit(1)
      .maybeSingle();

    if (existingOpen?.id) {
      return res.status(400).json({
        success: false,
        message: `Anda masih memiliki pengajuan aktif untuk ${ASSIST_TYPE_LABELS[request_type]}.`
      });
    }

    const { data, error } = await req.db
      .from('credential_assist_requests')
      .insert({
        provider_id: provider.id,
        user_id: req.user.id,
        request_type,
        applicant_name: applicant_name.trim(),
        whatsapp_phone: whatsapp_phone.trim(),
        profession_label: profession_label?.trim() || provider.specialty || null,
        practice_city: practice_city.trim(),
        has_education_certificate: true,
        has_ktp_and_domicile: true,
        applicant_notes: applicant_notes?.trim() || null,
        status: 'review'
      })
      .select()
      .single();

    if (error) {
      if (error.message && error.message.includes('credential_assist_requests')) {
        return res.status(400).json({
          success: false,
          message: 'Tabel credential_assist_requests belum aktif di Supabase. Jalankan migrasi server/schema.sql terbaru.'
        });
      }
      throw error;
    }

    return res.json({ success: true, request: data });
  } catch (err) {
    console.error('createCredentialAssistRequest error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelMyCredentialAssistRequest(req, res) {
  try {
    const provider = req.provider;
    if (!provider) {
      return res.status(404).json({ success: false, message: 'Profil penyedia jasa belum ditemukan.' });
    }
    const { id } = req.params;
    const { data, error } = await req.db
      .from('credential_assist_requests')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('provider_id', provider.id)
      .in('status', ['review', 'awaiting_payment'])
      .select()
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return res.status(400).json({
        success: false,
        message: 'Pengajuan tidak ditemukan atau sudah dalam tahap pemrosesan instansi.'
      });
    }
    return res.json({ success: true, request: data });
  } catch (err) {
    console.error('cancelMyCredentialAssistRequest error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function processCredentialAssistRequest(req, res) {
  try {
    const { id } = req.params;
    const { status, service_fee_idr, issued_number, admin_note, auto_verify_provider = false } = req.body || {};

    if (!VALID_ASSIST_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status pendampingan perizinan tidak valid.' });
    }
    if (status === 'rejected' && (!admin_note || !admin_note.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Catatan alasan wajib diisi saat menolak pengajuan pendampingan.'
      });
    }

    const { data: existing, error: fetchErr } = await req.db
      .from('credential_assist_requests')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) throw fetchErr;
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Pengajuan pendampingan tidak ditemukan.' });
    }

    const nowIso = new Date().toISOString();
    const updatePayload = {
      status,
      service_fee_idr:
        service_fee_idr !== undefined && service_fee_idr !== ''
          ? Math.max(0, parseInt(service_fee_idr, 10) || 0)
          : existing.service_fee_idr,
      issued_number: issued_number !== undefined ? (issued_number?.trim() || null) : existing.issued_number,
      admin_note: admin_note !== undefined ? (admin_note?.trim() || null) : existing.admin_note,
      processed_by: req.user?.id || existing.processed_by,
      completed_at: status === 'completed' ? nowIso : existing.completed_at,
      updated_at: nowIso
    };

    const { data: updated, error: updErr } = await req.db
      .from('credential_assist_requests')
      .update(updatePayload)
      .eq('id', id)
      .select('*, providers(name, owner_id)')
      .single();

    if (updErr) throw updErr;

    // Jika selesai & admin mencentang auto_verify_provider, salin nomor izin ke profil mitra dan verifikasi hijau
    if (status === 'completed' && auto_verify_provider) {
      const provUpdate = {
        verification_status: 'verified',
        verification_note: `Terverifikasi melalui layanan ${ASSIST_TYPE_LABELS[existing.request_type] || 'pendampingan perizinan'}.`,
        updated_at: nowIso
      };
      if (updatePayload.issued_number) {
        if (existing.request_type === 'str_seumur_hidup') {
          provUpdate.str_number = updatePayload.issued_number;
        } else {
          provUpdate.sip_number = updatePayload.issued_number;
        }
      }
      await req.db.from('providers').update(provUpdate).eq('id', existing.provider_id);
    }

    const label = ASSIST_TYPE_LABELS[existing.request_type] || 'Perizinan Praktik';
    const notifTitleMap = {
      awaiting_payment: `Tagihan Jasa ${label}`,
      in_progress: `Pengajuan ${label} Sedang Diproses`,
      completed: `${label} Selesai & Terbit`,
      rejected: `Pengajuan ${label} Ditolak`
    };
    const notifMsgMap = {
      awaiting_payment: `Kelayakan berkas disetujui. Biaya jasa pendampingan: Rp ${Number(updatePayload.service_fee_idr || 0).toLocaleString('id-ID')}.${updatePayload.admin_note ? ` Catatan: ${updatePayload.admin_note}` : ''}`,
      in_progress: `Tim konsultan sedang memproses pemberkasan ${label} Anda.${updatePayload.admin_note ? ` Progres: ${updatePayload.admin_note}` : ''}`,
      completed: `Dokumen ${label} telah selesai${updatePayload.issued_number ? ` (No: ${updatePayload.issued_number})` : ''}.${auto_verify_provider ? ' Akun praktek Anda kini terverifikasi hijau!' : ''}`,
      rejected: `Pengajuan ditolak. Alasan: ${updatePayload.admin_note || 'Syarat belum terpenuhi.'}`
    };

    if (notifTitleMap[status]) {
      await createNotification(req.db, {
        userId: existing.user_id,
        type: `credential_assist_${status}`,
        title: notifTitleMap[status],
        message: notifMsgMap[status],
        targetTab: 'provider'
      });
    }

    return res.json({ success: true, request: updated });
  } catch (err) {
    console.error('processCredentialAssistRequest error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
