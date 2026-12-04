import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Coins,
  Flag,
  RefreshCw,
  CheckCircle2,
  Ban,
  Loader2,
  Plus,
  Trash2,
  Search,
  Eye,
  X,
  Percent,
  Ticket,
  Copy,
  FileCheck2,
  Wallet
} from 'lucide-react';
import {
  apiGetAdminOverview,
  apiAdminVerifyProvider,
  apiAdminToggleSuspend,
  apiAdminProcessCreditOrder,
  apiAdminUpdateCreditPricing,
  apiAdminGenerateCreditVouchers,
  apiAdminDeleteCreditVoucher,
  apiAdminUpdateBookingFeeConfig,
  apiAdminProcessPaymentTransaction,
  apiAdminProcessCredentialRequest,
  apiAdminResolveReport,
  apiAdminProcessWalletTopup,
  apiAdminAdjustWallet
} from '../services/api';
import {
  formatRupiah,
  PROVIDER_KIND_MAP,
  CREDENTIAL_ASSIST_TYPES,
  CREDENTIAL_ASSIST_STATUS_META,
  calculateClientBookingFee
} from '../utils/holisticareHelpers';
import { useUiDialog } from './UiDialogProvider';

export default function AdminDashboard() {
  const { uiAlert, uiConfirm, uiPrompt } = useUiDialog();
  const [subTab, setSubTab] = useState('providers');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({});
  const [providers, setProviders] = useState([]);
  const [creditOrders, setCreditOrders] = useState([]);
  const [reports, setReports] = useState([]);
  const [pricingForm, setPricingForm] = useState(null);
  const [savingPricing, setSavingPricing] = useState(false);
  const [bookingFeeForm, setBookingFeeForm] = useState(null);
  const [savingBookingFee, setSavingBookingFee] = useState(false);
  const [paymentTransactions, setPaymentTransactions] = useState([]);
  const [creditVouchers, setCreditVouchers] = useState([]);
  const [voucherCreditsAmount, setVoucherCreditsAmount] = useState(50);
  const [voucherQuantity, setVoucherQuantity] = useState(1);
  const [voucherNote, setVoucherNote] = useState('');
  const [generatingVoucher, setGeneratingVoucher] = useState(false);
  const [lastGeneratedVouchers, setLastGeneratedVouchers] = useState([]);
  const [credentialRequests, setCredentialRequests] = useState([]);
  const [credAssistDrafts, setCredAssistDrafts] = useState({});
  const [walletTopupOrders, setWalletTopupOrders] = useState([]);
  const [userWallets, setUserWallets] = useState([]);
  const [adjustUserId, setAdjustUserId] = useState('');
  const [adjustDirection, setAdjustDirection] = useState('credit');
  const [adjustAmount, setAdjustAmount] = useState('25000');
  const [adjustDesc, setAdjustDesc] = useState('');
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const [providerSearch, setProviderSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState('all');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [resolutionDrafts, setResolutionDrafts] = useState({});
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGetAdminOverview();
      setStats(res.stats || {});
      setProviders(res.providers || []);
      setCreditOrders(res.creditOrders || []);
      setReports(res.reports || []);
      setPricingForm(res.pricing || null);
      setBookingFeeForm(res.bookingFeeConfig || null);
      setPaymentTransactions(res.paymentTransactions || []);
      setCreditVouchers(res.creditVouchers || []);
      setCredentialRequests(res.credentialRequests || []);
      setWalletTopupOrders(res.walletTopupOrders || []);
      setUserWallets(res.userWallets || []);
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setLoading(false);
    }
  }, [uiAlert]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleVerify = async (prov, status) => {
    let note = '';
    if (status === 'rejected') {
      const input = await uiPrompt({
        title: 'Tolak Verifikasi STR/SIP',
        message: `Masukkan alasan penolakan verifikasi STR/SIP untuk ${prov.name}.`,
        label: 'Alasan Penolakan',
        placeholder: 'cth: Foto dokumen buram / nomor STR tidak sesuai',
        danger: true,
        confirmText: 'Tolak Verifikasi'
      });
      if (!input) return;
      note = input;
    }
    try {
      await apiAdminVerifyProvider(prov.id, {
        verification_status: status,
        verification_note: note.trim() || null
      });
      showToast(`Status verifikasi ${prov.name} diubah ke ${status}.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleSuspend = async (prov) => {
    const nextSuspend = !prov.is_suspended;
    let reason = '';
    if (nextSuspend) {
      const input = await uiPrompt({
        title: 'Suspend Mitra Sementara',
        message: `Masukkan alasan penangguhan akun sementara untuk ${prov.name}.`,
        label: 'Alasan Suspend',
        placeholder: 'cth: Sedang investigasi pengaduan pasien',
        danger: true,
        confirmText: 'Suspend Akun'
      });
      if (!input) return;
      reason = input;
    }
    try {
      await apiAdminToggleSuspend(prov.id, {
        is_suspended: nextSuspend,
        suspended_reason: reason.trim() || null
      });
      showToast(nextSuspend ? `${prov.name} disuspend.` : `Suspend ${prov.name} dicabut.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleProcessCreditOrder = async (order, status) => {
    let adminNote = '';
    if (status === 'rejected') {
      const input = await uiPrompt({
        title: 'Tolak Pengajuan Top-Up Kredit',
        message: `Catatan penolakan order ${order.package_name} (opsional).`,
        label: 'Catatan Admin',
        placeholder: 'cth: Bukti transfer belum ditemukan di mutasi bank',
        required: false,
        danger: true,
        confirmText: 'Tolak Order'
      });
      if (input === null) return;
      adminNote = input;
    }
    try {
      await apiAdminProcessCreditOrder(order.id, { status, admin_note: adminNote.trim() || null });
      showToast(
        status === 'approved'
          ? `Order disetujui & ${order.credits_amount} kredit ditambahkan.`
          : 'Order top-up kredit ditolak.'
      );
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    if (!pricingForm) return;
    setSavingPricing(true);
    try {
      const res = await apiAdminUpdateCreditPricing(pricingForm);
      setPricingForm(res.pricing);
      showToast('Harga & paket kredit AI berhasil diperbarui.');
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingPricing(false);
    }
  };

  const handleGenerateVouchers = async (e) => {
    e.preventDefault();
    const amount = parseInt(voucherCreditsAmount, 10);
    if (!amount || amount < 1) {
      uiAlert('Pilih atau masukkan jumlah kredit voucher terlebih dahulu (minimal 1).');
      return;
    }
    setGeneratingVoucher(true);
    try {
      const res = await apiAdminGenerateCreditVouchers({
        credits_amount: amount,
        quantity: parseInt(voucherQuantity, 10) || 1,
        note: voucherNote
      });
      setLastGeneratedVouchers(res.vouchers || []);
      setVoucherNote('');
      showToast(`${(res.vouchers || []).length} kode voucher (+${amount} Kredit) berhasil di-generate.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setGeneratingVoucher(false);
    }
  };

  const handleDeleteVoucher = async (v) => {
    const ok = await uiConfirm({
      title: 'Hapus Voucher Kredit AI',
      message: `Hapus kode voucher ${v.code}? Voucher yang sudah dihapus tidak dapat ditukarkan oleh mitra.`,
      confirmText: 'Ya, Hapus Voucher',
      danger: true
    });
    if (!ok) return;
    try {
      await apiAdminDeleteCreditVoucher(v.id);
      showToast(`Voucher ${v.code} dihapus.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleCopyVoucher = (code) => {
    navigator.clipboard?.writeText(code);
    showToast(`Kode ${code} disalin.`);
  };

  const handleSaveBookingFee = async (e) => {
    e.preventDefault();
    if (!bookingFeeForm) return;
    setSavingBookingFee(true);
    try {
      const res = await apiAdminUpdateBookingFeeConfig(bookingFeeForm);
      setBookingFeeForm(res.bookingFeeConfig);
      showToast('Pengaturan biaya layanan booking berhasil disimpan.');
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingBookingFee(false);
    }
  };

  const handleProcessPaymentTx = async (tx, action) => {
    let reason = '';
    if (action === 'mark_refunded') {
      const input = await uiPrompt({
        title: 'Konfirmasi Refund Transaksi',
        message: `Masukkan alasan refund untuk transaksi ${tx.order_code}.`,
        label: 'Alasan Refund',
        defaultValue: 'Dibatalkan penyedia',
        required: false,
        confirmText: 'Tandai Refund'
      });
      if (input === null) return;
      reason = input;
    }
    try {
      await apiAdminProcessPaymentTransaction(tx.id, {
        action,
        reason: reason.trim() || undefined
      });
      showToast(`Transaksi ${tx.order_code} diperbarui.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleUpdateReport = async (report, nextStatus) => {
    const resolution = resolutionDrafts[report.id] ?? report.admin_resolution ?? '';
    try {
      await apiAdminResolveReport(report.id, {
        status: nextStatus,
        admin_resolution: resolution
      });
      showToast(`Status pengaduan diperbarui ke ${nextStatus}.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleProcessCredentialAssist = async (reqItem, nextStatus, autoVerify = false) => {
    const draft = credAssistDrafts[reqItem.id] || {};
    const feeVal = draft.service_fee_idr !== undefined ? draft.service_fee_idr : reqItem.service_fee_idr;
    const issuedVal = draft.issued_number !== undefined ? draft.issued_number : reqItem.issued_number;
    let noteVal = draft.admin_note !== undefined ? draft.admin_note : reqItem.admin_note;

    if (nextStatus === 'rejected' && (!noteVal || !String(noteVal).trim())) {
      const input = await uiPrompt({
        title: 'Tolak Pengajuan Pendampingan Izin',
        message: 'Masukkan alasan penolakan agar penyedia jasa mengetahui kekurangannya.',
        label: 'Alasan Penolakan',
        placeholder: 'cth: Sertifikat pelatihan belum terstandar / lokasi di luar cakupan',
        danger: true,
        confirmText: 'Tolak Pengajuan'
      });
      if (!input) return;
      noteVal = input;
    }

    try {
      await apiAdminProcessCredentialRequest(reqItem.id, {
        status: nextStatus,
        service_fee_idr: feeVal,
        issued_number: issuedVal,
        admin_note: noteVal,
        auto_verify_provider: autoVerify
      });
      showToast(`Pengajuan pendampingan diperbarui ke status ${nextStatus}.`);
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleProcessWalletTopup = async (order, action) => {
    let adminNote = '';
    if (action === 'reject') {
      const input = await uiPrompt({
        title: 'Tolak Order Top-Up Saldo',
        message: `Masukkan alasan penolakan untuk ${order.order_code} (${formatRupiah(order.amount_idr)}).`,
        label: 'Alasan Penolakan',
        placeholder: 'cth: Dana transfer belum masuk / bukti tidak sesuai',
        danger: true,
        confirmText: 'Tolak Top-Up'
      });
      if (!input) return;
      adminNote = input;
    } else if (action === 'mark_paid') {
      const ok = await uiConfirm({
        title: 'Verifikasi Top-Up Lunas',
        message: `Kreditkan ${formatRupiah(order.amount_idr)} ke Saldo LayananSehat milik ${order.profile?.full_name || order.user_id}?`,
        confirmText: 'Ya, Kreditkan Saldo'
      });
      if (!ok) return;
    }

    try {
      await apiAdminProcessWalletTopup(order.id, { action, admin_note: adminNote });
      showToast(
        action === 'mark_paid'
          ? `Top-up ${order.order_code} diverifikasi lunas & dikreditkan.`
          : `Order top-up ${order.order_code} diperbarui.`
      );
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleAdminAdjustWallet = async (e) => {
    e.preventDefault();
    if (!adjustUserId.trim()) {
      uiAlert('Pilih user target terlebih dahulu.');
      return;
    }
    setSubmittingAdjust(true);
    try {
      const res = await apiAdminAdjustWallet({
        user_id: adjustUserId.trim(),
        direction: adjustDirection,
        amount_idr: Number(adjustAmount),
        description: adjustDesc
      });
      showToast(
        `Saldo berhasil disesuaikan. Saldo baru: ${formatRupiah(res?.adjustment?.balance_after || 0)}`
      );
      setAdjustDesc('');
      loadOverview();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const filteredProviders = providers.filter((p) => {
    if (providerFilter === 'pending' && p.verification_status !== 'pending') return false;
    if (providerFilter === 'verified' && p.verification_status !== 'verified') return false;
    if (providerFilter === 'suspended' && !p.is_suspended) return false;
    const q = providerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.city || '').toLowerCase().includes(q) ||
      (p.str_number || '').toLowerCase().includes(q) ||
      (p.sip_number || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 pb-24 md:pb-12">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-slate-900 border border-slate-700 text-white text-xs font-bold uppercase tracking-wider px-4 py-3 shadow-lg">
          {toast}
        </div>
      )}

      {/* Header & Global KPI */}
      <div className="border border-slate-300 bg-slate-300 gap-px grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 bg-slate-900 text-white p-5 flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.15em] text-emerald-400 block">
              Kendali Pemilik Platform
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">
              Admin LayananSehat
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              Moderasi STR/SIP, kredit AI klinik, dan penyelesaian pengaduan.
            </p>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="px-3 py-2.5 bg-slate-800 hover:bg-white hover:text-slate-900 border border-slate-600 text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 bg-slate-300 gap-px">
          <div className="bg-white p-4">
            <span className="swiss-label block">Mitra Terdaftar</span>
            <span className="text-xl font-extrabold font-mono text-slate-900 mt-1 block">
              {stats.totalProviders || 0}
            </span>
            <span className="text-[11px] text-amber-700 font-semibold">
              {stats.pendingVerifications || 0} pending verifikasi
            </span>
          </div>
          <div className="bg-white p-4">
            <span className="swiss-label block">Order Kredit</span>
            <span className="text-xl font-extrabold font-mono text-slate-900 mt-1 block">
              {stats.pendingCreditOrders || 0}
            </span>
            <span className="text-[11px] text-slate-500">menunggu ACC</span>
          </div>
          <div className="bg-white p-4">
            <span className="swiss-label block">Omzet Kredit & Fee</span>
            <span className="text-base sm:text-lg font-extrabold font-mono text-emerald-700 mt-1 block truncate">
              {formatRupiah((stats.approvedCreditRevenue || 0) + (stats.paidBookingFeeRevenue || 0))}
            </span>
            <span className="text-[11px] text-slate-500">
              Fee Order: {formatRupiah(stats.paidBookingFeeRevenue || 0)}
            </span>
          </div>
          <div className="bg-white p-4">
            <span className="swiss-label block">Aduan Terbuka</span>
            <span className="text-xl font-extrabold font-mono text-rose-700 mt-1 block">
              {stats.openReports || 0}
            </span>
            <span className="text-[11px] text-slate-500">{stats.suspendedProviders || 0} disuspend</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap border border-slate-300 bg-slate-300 gap-px">
        {[
          { id: 'providers', label: `Verifikasi STR/SIP (${stats.pendingVerifications || 0})`, icon: ShieldCheck },
          { id: 'credentials', label: `Pendampingan Izin (${stats.pendingCredentialRequests || 0}) • Belum Tersedia`, icon: FileCheck2 },
          { id: 'booking_fee', label: `Biaya Order (${stats.pendingPaymentTransactions || 0})`, icon: Percent },
          { id: 'wallet', label: `Saldo & Top-Up (${stats.pendingWalletTopups || 0})`, icon: Wallet },
          { id: 'credits', label: `Kredit AI & Harga (${stats.pendingCreditOrders || 0})`, icon: Coins },
          { id: 'reports', label: `Pengaduan (${stats.openReports || 0})`, icon: Flag }
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
                active ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: VERIFIKASI & SUSPEND MITRA */}
      {subTab === 'providers' && (
        <div className="bg-white border border-slate-300">
          <div className="p-4 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={providerSearch}
                onChange={(e) => setProviderSearch(e.target.value)}
                placeholder="Cari nama klinik/nakes, kota, no. STR/SIP..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'pending', label: 'Menunggu' },
                { id: 'verified', label: 'Terverifikasi' },
                { id: 'suspended', label: 'Disuspend' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setProviderFilter(f.id)}
                  className={`px-3 py-2 text-[11px] font-bold uppercase border cursor-pointer ${
                    providerFilter === f.id
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {filteredProviders.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">Tidak ada penyedia jasa pada filter ini.</div>
            ) : (
              filteredProviders.map((p) => (
                <div key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{p.name}</span>
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase border bg-slate-100 border-slate-300 text-slate-700">
                        {PROVIDER_KIND_MAP[p.provider_kind]?.label || p.provider_kind}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                          p.verification_status === 'verified'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : p.verification_status === 'rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-300'
                              : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}
                      >
                        {p.verification_status}
                      </span>
                      {p.is_suspended && (
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-rose-700 text-white">
                          DISUSPEND
                        </span>
                      )}
                      <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {p.ai_credits ?? 10} Kredit AI
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      {p.specialty} • {p.district}, {p.city} • {p.phone || '-'}
                    </p>
                    <p className="text-xs font-mono text-slate-700">
                      STR: <strong>{p.str_number || '-'}</strong> | SIP: <strong>{p.sip_number || '-'}</strong>
                      {p.schedule_info?.str_expiry ? ` (Exp STR: ${p.schedule_info.str_expiry})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {p.str_doc_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ title: `Dokumen STR — ${p.name}`, url: p.str_doc_url })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat Dokumen STR</span>
                        </button>
                      )}
                      {p.sip_doc_url && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ title: `Dokumen SIP — ${p.name}`, url: p.sip_doc_url })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Lihat Dokumen SIP</span>
                        </button>
                      )}
                    </div>
                    {p.suspended_reason && (
                      <p className="text-[11px] text-rose-700 font-semibold">
                        Alasan Suspend: {p.suspended_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {p.verification_status !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => handleVerify(p, 'verified')}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui STR/SIP</span>
                      </button>
                    )}
                    {p.verification_status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleVerify(p, 'rejected')}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSuspend(p)}
                      className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                        p.is_suspended
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-rose-50 hover:bg-rose-700 text-rose-800 hover:text-white border-rose-300'
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>{p.is_suspended ? 'Cabut Suspend' : 'Suspend'}</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: LAYANAN PENDAMPINGAN PENGURUSAN PERIZINAN RESMI (STR / SIP / SIPT-STPT) */}
      {subTab === 'credentials' && (
        <div className="bg-white border border-slate-300">
          <div className="p-4 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Pengajuan Pendampingan Perizinan Resmi Mitra ({credentialRequests.length})
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                  Sementara Belum Tersedia
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Fitur pengajuan pendampingan STR / SIP / SIPT-STPT / NIB dari penyedia jasa sementara ditandai Belum Tersedia. Riwayat pengajuan yang pernah masuk tetap dapat ditinjau di bawah ini.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            {credentialRequests.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada pengajuan layanan pendampingan STR / SIP / SIPT dari penyedia jasa.
              </div>
            ) : (
              credentialRequests.map((reqItem) => {
                const typeMeta = CREDENTIAL_ASSIST_TYPES.find((t) => t.value === reqItem.request_type);
                const stMeta = CREDENTIAL_ASSIST_STATUS_META[reqItem.status] || CREDENTIAL_ASSIST_STATUS_META.review;
                const draft = credAssistDrafts[reqItem.id] || {};
                const waClean = String(reqItem.whatsapp_phone || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
                return (
                  <div key={reqItem.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            {reqItem.providers?.name || reqItem.applicant_name}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${stMeta.badge}`}>
                            {stMeta.label}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase border bg-indigo-50 border-indigo-200 text-indigo-800">
                            {typeMeta?.label || reqItem.request_type}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Pemohon: <strong>{reqItem.applicant_name}</strong> ({reqItem.profession_label || '-'}) • Lokasi:{' '}
                          <strong>{reqItem.practice_city || '-'}</strong> • WA:{' '}
                          <a
                            href={`https://wa.me/${waClean}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono font-bold text-emerald-700 hover:underline"
                          >
                            {reqItem.whatsapp_phone}
                          </a>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                            {reqItem.has_education_certificate ? '✓ Ijazah/Sertifikat Asli' : '✗ Belum Konfirmasi Ijazah'}
                          </span>
                          <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                            {reqItem.has_ktp_and_domicile ? '✓ Siap KTP & Domisili' : '✗ Belum Konfirmasi Domisili'}
                          </span>
                        </div>
                        {reqItem.applicant_notes && (
                          <p className="text-xs text-slate-700 bg-slate-50 p-2.5 border border-slate-200">
                            <strong>Catatan Pemohon:</strong> {reqItem.applicant_notes}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">
                        {new Date(reqItem.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>

                    {reqItem.status !== 'cancelled' && (
                      <div className="p-3 bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block swiss-label mb-1">Biaya Jasa Pendampingan (Rp)</label>
                            <input
                              type="number"
                              min={0}
                              step={25000}
                              value={draft.service_fee_idr ?? (reqItem.service_fee_idr || 0)}
                              onChange={(e) =>
                                setCredAssistDrafts({
                                  ...credAssistDrafts,
                                  [reqItem.id]: { ...draft, service_fee_idr: Number(e.target.value) || 0 }
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block swiss-label mb-1">Nomor Izin Terbit (Jika Selesai)</label>
                            <input
                              type="text"
                              value={draft.issued_number ?? (reqItem.issued_number || '')}
                              onChange={(e) =>
                                setCredAssistDrafts({
                                  ...credAssistDrafts,
                                  [reqItem.id]: { ...draft, issued_number: e.target.value }
                                })
                              }
                              placeholder="cth: STPT/440/..."
                              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block swiss-label mb-1">Catatan Progres / Instruksi Bayar</label>
                            <input
                              type="text"
                              value={draft.admin_note ?? (reqItem.admin_note || '')}
                              onChange={(e) =>
                                setCredAssistDrafts({
                                  ...credAssistDrafts,
                                  [reqItem.id]: { ...draft, admin_note: e.target.value }
                                })
                              }
                              placeholder="Progres berkas atau instruksi transfer..."
                              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleProcessCredentialAssist(reqItem, 'awaiting_payment', false)}
                            className="px-3 py-1.5 bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Tetapkan Biaya &amp; ACC Kelayakan
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcessCredentialAssist(reqItem, 'in_progress', false)}
                            className="px-3 py-1.5 bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Mulai Proses Instansi
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcessCredentialAssist(reqItem, 'completed', true)}
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Terbit &amp; Verifikasi Hijau Mitra
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcessCredentialAssist(reqItem, 'rejected', false)}
                            className="px-3 py-1.5 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2B: BIAYA RESERVASI ORDER (OPSI A1) & TRANSAKSI PAYMENT GATEWAY */}
      {subTab === 'booking_fee' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Daftar Transaksi Pembayaran Fee Order */}
          <div className="lg:col-span-7 bg-white border border-slate-300">
            <div className="p-4 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Transaksi Biaya Reservasi Platform ({paymentTransactions.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Endpoint Webhook Siap Gateway: <code className="font-mono">/api/platform/payments/webhook/midtrans</code> &amp;{' '}
                  <code className="font-mono">/xendit</code>
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-200">
              {paymentTransactions.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada transaksi biaya reservasi order dari pasien.
                </div>
              ) : (
                paymentTransactions.map((tx) => (
                  <div key={tx.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-extrabold text-slate-900">{tx.order_code}</span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                            tx.status === 'paid'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : tx.status === 'refunded'
                                ? 'bg-sky-50 text-sky-800 border-sky-300'
                                : tx.status === 'pending'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                        >
                          {tx.status}
                        </span>
                        <span className="text-[10px] font-mono uppercase text-slate-500 border border-slate-200 px-1.5 py-0.5">
                          {tx.gateway_name} • {tx.payment_channel || 'qris'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">
                        <strong>{tx.bookings?.patient_name || 'Pasien'}</strong> → {tx.providers?.name || 'Klinik'} •{' '}
                        <strong className="font-mono text-emerald-700">{formatRupiah(tx.amount_idr)}</strong>
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        Jadwal: {tx.bookings?.scheduled_date || '-'} • Status Booking: {tx.bookings?.status || '-'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {tx.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleProcessPaymentTx(tx, 'mark_paid')}
                            className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Verifikasi Lunas
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcessPaymentTx(tx, 'mark_expired')}
                            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Kadaluarsa
                          </button>
                        </>
                      )}
                      {tx.status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => handleProcessPaymentTx(tx, 'mark_refunded')}
                          className="px-2.5 py-1.5 bg-white hover:bg-sky-50 border border-sky-300 text-sky-800 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Tandai Refund
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Form Pengaturan Fee Opsi A1 */}
          {bookingFeeForm && (
            <form onSubmit={handleSaveBookingFee} className="lg:col-span-5 bg-white border border-slate-300 p-5 space-y-4">
              <div className="pb-2 border-b border-slate-200">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Atur Biaya Layanan Order (Opsi A1)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Dibayar pasien di muka di luar tarif klinik. Pasien walk-in klinik selalu <strong>0% (Gratis)</strong>.
                </p>
              </div>

              <label className="flex items-center gap-2.5 p-2.5 bg-slate-50 border border-slate-200 cursor-pointer text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={Boolean(bookingFeeForm.enabled)}
                  onChange={(e) => setBookingFeeForm({ ...bookingFeeForm, enabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Aktifkan Biaya Reservasi Order Online</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Persentase Fee (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={30}
                    value={bookingFeeForm.fee_percent ?? 5}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, fee_percent: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Flat Jika Tarif Rp 0</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={bookingFeeForm.flat_fallback_idr ?? 5000}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, flat_fallback_idr: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Batas Minimal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={bookingFeeForm.min_fee_idr ?? 2500}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, min_fee_idr: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Batas Maksimal (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={bookingFeeForm.max_fee_idr ?? 25000}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, max_fee_idr: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                  <span className="text-[10px] text-slate-400">0 = tanpa batas atas</span>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookingFeeForm.charge_homecare_transport !== false}
                  onChange={(e) =>
                    setBookingFeeForm({ ...bookingFeeForm, charge_homecare_transport: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Sertakan biaya transport homecare dalam basis perhitungan %</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Mode Payment Gateway</label>
                  <select
                    value={bookingFeeForm.payment_gateway_provider || 'qris_listener'}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, payment_gateway_provider: e.target.value })
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 bg-white"
                  >
                    <option value="qris_listener">QRIS Listener DANA (Otomatis Kode Unik)</option>
                    <option value="manual_ready">Pra-Gateway (QRIS / Simulasi)</option>
                    <option value="midtrans">Midtrans Snap (Butuh ENV Key)</option>
                    <option value="xendit">Xendit Invoice (Butuh ENV Key)</option>
                  </select>
                </div>
                <div>
                  <label className="block swiss-label mb-1">Batas Waktu (Menit)</label>
                  <input
                    type="number"
                    min={10}
                    max={1440}
                    value={bookingFeeForm.payment_expiry_minutes ?? 30}
                    onChange={(e) =>
                      setBookingFeeForm({ ...bookingFeeForm, payment_expiry_minutes: Number(e.target.value) || 30 })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>

              {bookingFeeForm.payment_gateway_provider === 'qris_listener' && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 space-y-2.5 text-xs">
                  <span className="swiss-label text-indigo-900 block">Pengaturan DANA &amp; QRIS Listener APK</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Nomor Akun DANA</label>
                      <input
                        type="text"
                        value={bookingFeeForm.dana_number ?? '082196929193'}
                        onChange={(e) =>
                          setBookingFeeForm({ ...bookingFeeForm, dana_number: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">Atas Nama DANA</label>
                      <input
                        type="text"
                        value={bookingFeeForm.dana_account_name ?? 'Deni Indrayana'}
                        onChange={(e) =>
                          setBookingFeeForm({ ...bookingFeeForm, dana_account_name: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">URL Gambar QRIS</label>
                    <input
                      type="text"
                      value={bookingFeeForm.qris_image_url ?? '/qris_dnapps.jpeg'}
                      onChange={(e) =>
                        setBookingFeeForm({ ...bookingFeeForm, qris_image_url: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                    />
                  </div>
                  <p className="text-[11px] text-indigo-950 leading-snug">
                    Webhook Endpoint: <code className="font-mono bg-white px-1 border border-indigo-200">POST /api/platform/payments/webhook/qris-listener</code> dengan header <code className="font-mono bg-white px-1 border border-indigo-200">X-Webhook-Secret</code> (= ENV <code className="font-mono">PAYMENT_WEBHOOK_SECRET</code>).
                  </p>
                </div>
              )}

              <div>
                <label className="block swiss-label mb-1">Instruksi Pembayaran ke Pasien</label>
                <textarea
                  rows={2}
                  value={bookingFeeForm.payment_instructions || ''}
                  onChange={(e) => setBookingFeeForm({ ...bookingFeeForm, payment_instructions: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300"
                />
              </div>

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 text-[11px] space-y-1">
                <span className="swiss-label text-emerald-800 block">Simulasi Tarif Biaya Reservasi</span>
                {[30000, 150000, 1000000].map((sample) => {
                  const sim = calculateClientBookingFee({
                    servicePrice: sample,
                    homecareFee: 0,
                    bookingType: 'clinic_appointment',
                    config: bookingFeeForm
                  });
                  return (
                    <div key={sample} className="flex justify-between font-mono text-slate-700">
                      <span>Tarif Klinik {formatRupiah(sample)}</span>
                      <strong className="text-emerald-800">Fee: {formatRupiah(sim.feeAmount)}</strong>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={savingBookingFee}
                className="w-full py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingBookingFee && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Simpan Pengaturan Biaya Order</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: KREDIT AI & PENGATURAN HARGA */}
      {subTab === 'credits' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Approval Order Top-Up */}
          <div className="lg:col-span-7 bg-white border border-slate-300">
            <div className="p-4 border-b border-slate-300 bg-slate-50 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Permintaan Top-Up Kredit AI ({creditOrders.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              {creditOrders.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">Belum ada permintaan top-up kredit.</div>
              ) : (
                creditOrders.map((ord) => (
                  <div key={ord.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">
                          {ord.providers?.name || 'Mitra Klinik'}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                            ord.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : ord.status === 'rejected'
                                ? 'bg-rose-50 text-rose-800 border-rose-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-700">
                        {ord.package_name} • <strong>+{ord.credits_amount} Kredit</strong> •{' '}
                        <strong className="text-emerald-700">{formatRupiah(ord.price_idr)}</strong> ({ord.payment_method})
                      </p>
                      {ord.payment_proof_note && (
                        <p className="text-[11px] text-slate-600">Bukti/Ref: {ord.payment_proof_note}</p>
                      )}
                    </div>
                    {ord.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleProcessCreditOrder(ord, 'approved')}
                          className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Setujui & Tambah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleProcessCreditOrder(ord, 'rejected')}
                          className="px-3 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pengaturan Paket & Harga Custom */}
          {pricingForm && (
            <form onSubmit={handleSavePricing} className="lg:col-span-5 bg-white border border-slate-300 p-5 space-y-4">
              <div className="pb-2 border-b border-slate-200">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Atur Paket Kredit & Harga Custom
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  1 Kredit = 1 Sesi Anamnesis AI Co-Pilot + Resume SOAP lengkap.
                </p>
              </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block swiss-label mb-1">Harga Custom / Kredit (Rp)</label>
                      <input
                        type="number"
                        min={100}
                        value={pricingForm.custom_unit_price ?? 5000}
                        onChange={(e) =>
                          setPricingForm({ ...pricingForm, custom_unit_price: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">Minimal Pilih Sendiri</label>
                      <input
                        type="number"
                        min={1}
                        value={pricingForm.min_custom_credits ?? 5}
                        onChange={(e) =>
                          setPricingForm({ ...pricingForm, min_custom_credits: Number(e.target.value) || 1 })
                        }
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                      />
                    </div>
                  </div>

              <div>
                <label className="block swiss-label mb-1">Instruksi Pembayaran Top-Up</label>
                <textarea
                  rows={2}
                  value={pricingForm.payment_instructions || ''}
                  onChange={(e) => setPricingForm({ ...pricingForm, payment_instructions: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="swiss-label">Daftar Paket Preset</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPricingForm({
                        ...pricingForm,
                        packages: [
                          ...(pricingForm.packages || []),
                          { id: `pkg_${Date.now()}`, name: 'Paket Baru', credits: 100, price: 45000, badge: '' }
                        ]
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-emerald-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Paket</span>
                  </button>
                </div>

                {(pricingForm.packages || []).map((pkg, idx) => (
                  <div key={pkg.id || idx} className="p-2.5 bg-slate-50 border border-slate-200 grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      value={pkg.name}
                      onChange={(e) => {
                        const next = [...pricingForm.packages];
                        next[idx] = { ...pkg, name: e.target.value };
                        setPricingForm({ ...pricingForm, packages: next });
                      }}
                      placeholder="Nama"
                      className="col-span-4 px-2 py-1.5 text-xs border border-slate-300 bg-white"
                    />
                    <input
                      type="number"
                      min={1}
                      value={pkg.credits}
                      onChange={(e) => {
                        const next = [...pricingForm.packages];
                        next[idx] = { ...pkg, credits: Number(e.target.value) || 1 };
                        setPricingForm({ ...pricingForm, packages: next });
                      }}
                      placeholder="Kredit"
                      className="col-span-3 px-2 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={pkg.price}
                      onChange={(e) => {
                        const next = [...pricingForm.packages];
                        next[idx] = { ...pkg, price: Number(e.target.value) || 0 };
                        setPricingForm({ ...pricingForm, packages: next });
                      }}
                      placeholder="Harga"
                      className="col-span-4 px-2 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPricingForm({
                          ...pricingForm,
                          packages: pricingForm.packages.filter((_, i) => i !== idx)
                        })
                      }
                      className="col-span-1 flex items-center justify-center text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingPricing}
                className="w-full py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                {savingPricing && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Simpan Pengaturan Harga Kredit</span>
              </button>
            </form>
          )}

          {/* Generate & Daftar Kode Voucher Kredit AI */}
          <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form onSubmit={handleGenerateVouchers} className="lg:col-span-5 bg-white border border-slate-300 p-5 space-y-4">
              <div className="pb-2 border-b border-slate-200 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-emerald-700" />
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Generate Kode Voucher Kredit AI
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Pilih jumlah kredit voucher lalu generate kode unik untuk klinik/mitra.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block swiss-label">Pilih Nominal Kredit Voucher *</label>
                <div className="grid grid-cols-3 gap-2">
                  {[10, 25, 50, 100, 150, 500].map((preset) => {
                    const active = Number(voucherCreditsAmount) === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setVoucherCreditsAmount(preset)}
                        className={`py-2 px-2.5 border text-xs font-mono font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-800'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-emerald-50'
                        }`}
                      >
                        +{preset} Kredit
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block swiss-label mb-1">Atau Isi Kredit Custom</label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      required
                      value={voucherCreditsAmount}
                      onChange={(e) => setVoucherCreditsAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Jumlah Kode Dibuat</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={voucherQuantity}
                      onChange={(e) => setVoucherQuantity(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block swiss-label mb-1">Catatan / Keterangan (Opsional)</label>
                <input
                  type="text"
                  value={voucherNote}
                  onChange={(e) => setVoucherNote(e.target.value)}
                  placeholder="cth: Bonus Mitra Baru / Promo Event"
                  className="w-full px-3 py-2 text-xs border border-slate-300"
                />
              </div>

              <button
                type="submit"
                disabled={generatingVoucher}
                className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
              >
                {generatingVoucher && <Loader2 className="w-4 h-4 animate-spin" />}
                <Ticket className="w-4 h-4" />
                <span>Generate Voucher (+{voucherCreditsAmount || 0} Kredit)</span>
              </button>

              {lastGeneratedVouchers.length > 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 space-y-1.5">
                  <span className="swiss-label text-emerald-800 block">Voucher Baru Berhasil Dibuat</span>
                  {lastGeneratedVouchers.map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 border border-emerald-200">
                      <span className="font-mono text-xs font-extrabold text-slate-900">{v.code}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyVoucher(v.code)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-emerald-700 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Salin</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-300">
              <div className="p-4 border-b border-slate-300 bg-slate-50 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Daftar Kode Voucher ({creditVouchers.length})
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Tersedia: {creditVouchers.filter((v) => !v.is_redeemed).length}
                </span>
              </div>
              <div className="divide-y divide-slate-200 max-h-96 overflow-y-auto">
                {creditVouchers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Belum ada kode voucher yang di-generate.
                  </div>
                ) : (
                  creditVouchers.map((v) => (
                    <div key={v.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-slate-900">{v.code}</span>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-100 border border-slate-300 text-slate-800">
                            +{v.credits_amount} Kredit
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                              v.is_redeemed
                                ? 'bg-slate-100 text-slate-500 border-slate-300'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            {v.is_redeemed ? 'Terpakai' : 'Tersedia'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {v.is_redeemed
                            ? `Ditukar oleh ${v.providers?.name || 'Mitra'} • ${new Date(v.redeemed_at).toLocaleString('id-ID')}`
                            : v.note || `Dibuat ${new Date(v.created_at).toLocaleString('id-ID')}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyVoucher(v.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-900 hover:text-white text-[11px] font-bold uppercase cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Salin</span>
                        </button>
                        {!v.is_redeemed && (
                          <button
                            type="button"
                            onClick={() => handleDeleteVoucher(v)}
                            title="Hapus voucher belum terpakai"
                            className="p-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PENGADUAN & SENGKETA */}
      {subTab === 'reports' && (
        <div className="bg-white border border-slate-300 divide-y divide-slate-200">
          {reports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Belum ada pengaduan atau laporan sengketa.</div>
          ) : (
            reports.map((rep) => (
              <div key={rep.id} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      {rep.category}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase border bg-slate-100 border-slate-300 text-slate-700">
                      Pelapor: {rep.reporter_role}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-bold uppercase border bg-amber-50 border-amber-300 text-amber-900">
                      {rep.status}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {new Date(rep.created_at).toLocaleString('id-ID')}
                  </span>
                </div>
                {rep.providers?.name && (
                  <p className="text-xs font-semibold text-slate-700">Terkait Mitra: {rep.providers.name}</p>
                )}
                <p className="text-xs text-slate-700 bg-slate-50 p-3 border border-slate-200">{rep.description}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={resolutionDrafts[rep.id] ?? (rep.admin_resolution || '')}
                    onChange={(e) => setResolutionDrafts({ ...resolutionDrafts, [rep.id]: e.target.value })}
                    placeholder="Tulis catatan resolusi / tindak lanjut admin..."
                    className="flex-1 px-3 py-2 text-xs border border-slate-300"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep, 'investigating')}
                      className="px-3 py-2 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold uppercase cursor-pointer"
                    >
                      Investigasi
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep, 'resolved')}
                      className="px-3 py-2 bg-emerald-700 text-white text-xs font-bold uppercase cursor-pointer"
                    >
                      Selesaikan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateReport(rep, 'dismissed')}
                      className="px-3 py-2 bg-slate-200 text-slate-700 text-xs font-bold uppercase cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2B: SALDO LAYANANSEHAT & TOP-UP CLOSED-LOOP */}
      {subTab === 'wallet' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
            <div className="bg-white p-4">
              <span className="swiss-label block">Total Saldo Aktif User</span>
              <span className="text-xl font-extrabold font-mono text-slate-900 mt-1 block">
                {formatRupiah(stats.totalWalletLiability || 0)}
              </span>
              <span className="text-[11px] text-slate-500">Closed-loop credit mengendap</span>
            </div>
            <div className="bg-white p-4">
              <span className="swiss-label block">Top-Up Menunggu Verifikasi</span>
              <span className="text-xl font-extrabold font-mono text-amber-700 mt-1 block">
                {stats.pendingWalletTopups || 0}
              </span>
              <span className="text-[11px] text-slate-500">Perlu konfirmasi manual / webhook</span>
            </div>
            <div className="bg-white p-4">
              <span className="swiss-label block">Total Top-Up Terkonfirmasi</span>
              <span className="text-xl font-extrabold font-mono text-emerald-700 mt-1 block">
                {formatRupiah(stats.paidWalletTopupsRevenue || 0)}
              </span>
              <span className="text-[11px] text-slate-500">Omzet deposit masuk</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Daftar Order Top-Up Saldo LayananSehat */}
            <div className="lg:col-span-7 bg-white border border-slate-300">
              <div className="p-4 border-b border-slate-300 bg-slate-50">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Order Top-Up Saldo LayananSehat ({walletTopupOrders.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Verifikasi transfer/QRIS manual atau pantau order Midtrans/Xendit (`HC-TOP-*`).
                </p>
              </div>
              <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                {walletTopupOrders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Belum ada pengajuan top-up Saldo LayananSehat.
                  </div>
                ) : (
                  walletTopupOrders.map((ord) => (
                    <div key={ord.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-extrabold text-slate-900">{ord.order_code}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                              ord.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : ord.status === 'pending'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                          <span className="text-[10px] font-mono uppercase text-slate-500 border border-slate-200 px-1.5 py-0.5">
                            {ord.gateway_name} • {ord.payment_channel || 'qris'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700">
                          <strong>{ord.profile?.full_name || ord.user_id}</strong> ({ord.profile?.role || 'user'}) •{' '}
                          <strong className="font-mono text-emerald-700">{formatRupiah(ord.amount_idr)}</strong>
                        </p>
                        {ord.payment_proof_note && (
                          <p className="text-[11px] text-slate-600 bg-slate-50 px-2 py-1 border border-slate-200">
                            Catatan/Ref: {ord.payment_proof_note}
                          </p>
                        )}
                      </div>
                      {ord.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleProcessWalletTopup(ord, 'mark_paid')}
                            className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Verifikasi Lunas
                          </button>
                          <button
                            type="button"
                            onClick={() => handleProcessWalletTopup(ord, 'reject')}
                            className="px-2.5 py-1.5 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Penyesuaian Saldo & Daftar Dompet Aktif */}
            <div className="lg:col-span-5 space-y-5">
              <form onSubmit={handleAdminAdjustWallet} className="bg-white border border-slate-300 p-5 space-y-3.5">
                <div className="pb-2 border-b border-slate-200">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Kompensasi / Penyesuaian Saldo User
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tambah bonus/kompensasi atau koreksi saldo akun pasien maupun penyedia jasa.
                  </p>
                </div>

                <div>
                  <label className="block swiss-label mb-1">ID / Pilih Akun User *</label>
                  <input
                    type="text"
                    required
                    list="wallet-user-options"
                    value={adjustUserId}
                    onChange={(e) => setAdjustUserId(e.target.value)}
                    placeholder="Masukkan UUID user atau pilih dari daftar..."
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 bg-white"
                  />
                  <datalist id="wallet-user-options">
                    {userWallets.map((w) => (
                      <option key={w.user_id} value={w.user_id}>
                        {w.profile?.full_name || w.user_id} ({w.profile?.role || 'user'}) — Saldo {formatRupiah(w.balance_idr)}
                      </option>
                    ))}
                    {providers.map((p) => (
                      <option key={`prov-${p.id}`} value={p.owner_id}>
                        Mitra: {p.name}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block swiss-label mb-1">Arah Mutasi</label>
                    <select
                      value={adjustDirection}
                      onChange={(e) => setAdjustDirection(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 bg-white"
                    >
                      <option value="credit">+ Tambah Saldo</option>
                      <option value="debit">- Kurangi Saldo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Nominal (Rp) *</label>
                    <input
                      type="number"
                      required
                      min={1000}
                      step={500}
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block swiss-label mb-1">Keterangan Mutasi *</label>
                  <input
                    type="text"
                    required
                    value={adjustDesc}
                    onChange={(e) => setAdjustDesc(e.target.value)}
                    placeholder="cth: Bonus saldo mitra baru / Kompensasi sengketa"
                    className="w-full px-3 py-2 text-xs border border-slate-300 bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingAdjust}
                  className="w-full py-2.5 bg-slate-900 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submittingAdjust && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Terapkan Penyesuaian Saldo</span>
                </button>
              </form>

              <div className="bg-white border border-slate-300">
                <div className="px-4 py-3 border-b border-slate-300 bg-slate-50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Dompet User Teratas ({userWallets.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-200 max-h-60 overflow-y-auto">
                  {userWallets.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500">Belum ada saldo tercatat.</div>
                  ) : (
                    userWallets.slice(0, 20).map((w) => (
                      <div key={w.user_id} className="p-3 text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block truncate">
                            {w.profile?.full_name || w.user_id}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {w.profile?.role || 'user'} • Top-up: {formatRupiah(w.total_topup_idr)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setAdjustUserId(w.user_id)}
                          className="font-mono font-extrabold text-emerald-700 hover:underline shrink-0 cursor-pointer"
                          title="Pilih untuk penyesuaian saldo"
                        >
                          {formatRupiah(w.balance_idr)}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Dokumen STR/SIP */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4">
          <div className="bg-white max-w-2xl w-full border border-slate-900 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-300 bg-slate-50">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-900">{previewDoc.title}</span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="w-8 h-8 flex items-center justify-center border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img src={previewDoc.url} alt={previewDoc.title} className="max-w-full max-h-[65vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
