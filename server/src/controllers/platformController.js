import { createNotification } from '../services/notificationService.js';

export const DEFAULT_CREDIT_PRICING = {
  custom_unit_price: 500,
  min_custom_credits: 10,
  payment_instructions:
    'Transfer ke rekening platform atau QRIS resmi HolistiCare, lalu cantumkan nama klinik/akun dan kode referensi transfer saat mengajukan top-up.',
  packages: [
    { id: 'starter', name: 'Starter 50', credits: 50, price: 25000, badge: 'Pemula' },
    { id: 'praktek', name: 'Praktek 150', credits: 150, price: 60000, badge: 'Hemat 20%' },
    { id: 'klinik', name: 'Klinik 500', credits: 500, price: 150000, badge: 'Terlaris • Hemat 40%' }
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
      ai_credits: provider.ai_credits ?? 10,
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
      const minCustom = Math.max(1, parseInt(pricing.min_custom_credits, 10) || 10);
      const unitPrice = Math.max(100, parseInt(pricing.custom_unit_price, 10) || 500);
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
    const [providersRes, ordersRes, reportsRes, bookingsCountRes, patientsCountRes, pricing] =
      await Promise.all([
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
        loadCreditPricing(req.db)
      ]);

    const providers = providersRes.error ? [] : (providersRes.data || []);
    const creditOrders = ordersRes.error ? [] : (ordersRes.data || []);
    const reports = reportsRes.error ? [] : (reportsRes.data || []);

    const approvedCreditRevenue = creditOrders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + (Number(o.price_idr) || 0), 0);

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
        approvedCreditRevenue
      },
      providers,
      creditOrders,
      reports,
      pricing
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
      custom_unit_price: Math.max(50, parseInt(custom_unit_price, 10) || 500),
      min_custom_credits: Math.max(1, parseInt(min_custom_credits, 10) || 10),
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
