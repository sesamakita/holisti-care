import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Wallet,
  PlusCircle,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  ShieldCheck,
  QrCode,
  CreditCard,
  Clock,
  XCircle,
  ExternalLink
} from 'lucide-react';
import {
  apiGetMyWallet,
  apiCreateWalletTopup,
  apiGetWalletTopupStatus,
  apiCancelWalletTopup
} from '../services/api';
import { formatRupiah } from '../utils/holisticareHelpers';
import { useUiDialog } from './UiDialogProvider';
import QrisDanaPaymentPanel from './QrisDanaPaymentPanel';

const TX_TYPE_LABELS = {
  topup: 'Top-Up Saldo',
  booking_payment: 'Bayar Reservasi Booking',
  credit_purchase: 'Beli Paket Kredit AI',
  booking_refund: 'Refund Otomatis Booking',
  admin_adjustment: 'Penyesuaian Admin'
};

export default function WalletSection({ roleHint = 'patient', onWalletUpdated }) {
  const { uiAlert, uiConfirm } = useUiDialog();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amountInput, setAmountInput] = useState(50000);
  const [paymentChannel, setPaymentChannel] = useState('qris_dana');
  const [proofNote, setProofNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [latestOrder, setLatestOrder] = useState(null);
  const [checkingOrder, setCheckingOrder] = useState(false);
  const onWalletUpdatedRef = useRef(onWalletUpdated);
  onWalletUpdatedRef.current = onWalletUpdated;

  const loadWallet = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGetMyWallet();
      setData(res);
      if (onWalletUpdatedRef.current) onWalletUpdatedRef.current(res.wallet);
    } catch (err) {
      console.error('loadWallet error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  const policy = data?.policy || {
    min_topup_idr: 20000,
    max_topup_idr: 10000000,
    quick_amounts: [25000, 50000, 100000, 250000, 500000],
    note: 'Saldo LayananSehat bersifat Closed-Loop (khusus transaksi di dalam platform LayananSehat).'
  };
  const wallet = data?.wallet || {
    balance_idr: 0,
    total_topup_idr: 0,
    total_spent_idr: 0,
    total_refunded_idr: 0
  };
  const topupOrders = data?.topupOrders || [];
  const transactions = data?.transactions || [];
  const gatewayConfig = data?.gatewayConfig || {};

  const handleSubmitTopup = async (e) => {
    e.preventDefault();
    const numeric = parseInt(amountInput, 10) || 0;
    if (numeric < policy.min_topup_idr || numeric > policy.max_topup_idr) {
      uiAlert(
        `Nominal top-up harus antara ${formatRupiah(policy.min_topup_idr)} s.d. ${formatRupiah(policy.max_topup_idr)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiCreateWalletTopup({
        amount_idr: numeric,
        payment_channel: paymentChannel,
        payment_proof_note: proofNote
      });
      setLatestOrder(res.order || null);
      setProofNote('');
      await loadWallet();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (order) => {
    const ok = await uiConfirm({
      title: 'Batalkan Pengajuan Top-Up',
      message: `Batalkan order top-up ${order.order_code} (${formatRupiah(order.amount_idr)})?`,
      confirmText: 'Ya, Batalkan',
      danger: true
    });
    if (!ok) return;
    try {
      await apiCancelWalletTopup(order.id);
      if (latestOrder?.id === order.id) setLatestOrder(null);
      await loadWallet();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleCheckLatestTopupStatus = async (silent = false) => {
    if (!latestOrder?.id) return;
    if (!silent) setCheckingOrder(true);
    try {
      const res = await apiGetWalletTopupStatus(latestOrder.id);
      if (res?.order) {
        setLatestOrder(res.order);
        if (res.order.status === 'paid') {
          await loadWallet();
          if (!silent) {
            uiAlert(`Pembayaran top-up ${res.order.order_code} (${formatRupiah(res.order.amount_idr)}) terdeteksi lunas! Saldo LayananSehat Anda telah bertambah.`);
          }
        } else if (!silent) {
          uiAlert(`Status ${res.order.order_code}: masih menunggu mutasi masuk. Pastikan nominal transfer tepat hingga 3 digit kode unik.`);
        }
      }
    } catch (err) {
      if (!silent) uiAlert(err.message);
    } finally {
      if (!silent) setCheckingOrder(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Ringkasan Saldo Closed-Loop */}
      <div className="bg-slate-900 text-white border border-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-emerald-400">
              <Wallet className="w-3.5 h-3.5" />
              <span>Saldo LayananSehat • Closed-Loop Credit</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-mono swiss-tabular">
              {loading && !data ? '...' : formatRupiah(wallet.balance_idr)}
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              {roleHint === 'provider'
                ? 'Gunakan Saldo LayananSehat untuk membeli paket Kredit AI Co-Pilot secara instan tanpa menunggu verifikasi berulang.'
                : 'Gunakan Saldo LayananSehat untuk pembayaran reservasi booking 1-klik. Pengembalian dana pembatalan dari klinik juga otomatis masuk ke saldo ini.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadWallet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan Saldo</span>
          </button>
        </div>

        <div className="grid grid-cols-3 border border-slate-700 divide-x divide-slate-700 text-xs bg-slate-800/50">
          <div className="p-3">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Total Top-Up</span>
            <span className="font-mono font-bold text-emerald-400 swiss-tabular">
              {formatRupiah(wallet.total_topup_idr)}
            </span>
          </div>
          <div className="p-3">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Total Pemakaian</span>
            <span className="font-mono font-bold text-white swiss-tabular">
              {formatRupiah(wallet.total_spent_idr)}
            </span>
          </div>
          <div className="p-3">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">Total Refund</span>
            <span className="font-mono font-bold text-sky-400 swiss-tabular">
              {formatRupiah(wallet.total_refunded_idr)}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2 text-[11px] text-slate-300 bg-slate-800 border border-slate-700 px-3 py-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{policy.note}</span>
        </div>
      </div>

      {data && data.schemaReady === false && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 text-xs text-amber-950">
          <strong>Perhatian Migrasi:</strong> Tabel <code className="font-mono">user_wallets</code> belum terpasang di Supabase. Jalankan ulang bagian 8G di <code className="font-mono">server/schema.sql</code> agar top-up &amp; pembayaran saldo aktif penuh.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Form Top-Up Saldo LayananSehat */}
        <form onSubmit={handleSubmitTopup} className="lg:col-span-5 bg-white border border-slate-300 p-5 space-y-4">
          <div className="pb-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-emerald-700" />
              <span>Isi Ulang (Top-Up) Saldo</span>
            </h3>
            <span className="text-[10px] font-mono font-bold uppercase text-slate-500">
              Min {formatRupiah(policy.min_topup_idr)}
            </span>
          </div>

          <div>
            <label className="block swiss-label mb-1.5">Pilih Nominal Cepat</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(policy.quick_amounts || []).map((amt) => {
                const active = Number(amountInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(amt)}
                    className={`py-2 px-2.5 text-xs font-mono font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {formatRupiah(amt)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block swiss-label mb-1">Nominal Top-Up (Rp) *</label>
              <input
                type="number"
                required
                min={policy.min_topup_idr}
                max={policy.max_topup_idr}
                step={1000}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono font-bold border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">Kanal Pembayaran</label>
              <select
                value={paymentChannel}
                onChange={(e) => setPaymentChannel(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
              >
                <option value="qris_dana">QRIS Dn Apps (Semua Bank/E-Wallet)</option>
                <option value="dana">Transfer Langsung DANA</option>
              </select>
            </div>
          </div>

          {gatewayConfig?.payment_gateway_provider === 'manual_ready' && (
            <div>
              <label className="block swiss-label mb-1">Catatan / Ref Transfer (Opsional)</label>
              <input
                type="text"
                value={proofNote}
                onChange={(e) => setProofNote(e.target.value)}
                placeholder="cth: BCA a.n Budi 09:30 / QRIS"
                className="w-full px-3 py-2 text-xs border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Buat Order Top-Up {formatRupiah(Number(amountInput) || 0)}</span>
          </button>

          {latestOrder && (
            latestOrder.status === 'pending' && latestOrder.gateway_name === 'qris_listener' ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                  <span>Order: <strong>{latestOrder.order_code}</strong></span>
                  <span className="px-2 py-0.5 bg-amber-50 border border-amber-300 text-amber-800 font-bold uppercase text-[10px]">
                    Menunggu Transfer
                  </span>
                </div>
                <QrisDanaPaymentPanel
                  transaction={latestOrder}
                  config={gatewayConfig}
                  onCheckStatus={handleCheckLatestTopupStatus}
                  checkingStatus={checkingOrder}
                />
              </div>
            ) : (
              <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold uppercase tracking-wider text-emerald-900">
                    {latestOrder.status === 'paid' ? 'Order Top-Up Lunas!' : 'Order Top-Up Dibuat'}
                  </span>
                  <span className="font-mono font-bold text-slate-800">{latestOrder.order_code}</span>
                </div>
                <p className="text-slate-700">
                  Nominal: <strong className="font-mono">{formatRupiah(latestOrder.amount_idr)}</strong> • Gateway:{' '}
                  <strong className="uppercase">{latestOrder.gateway_name}</strong>
                </p>
                {latestOrder.gateway_qr_string && (
                  <div className="p-2 bg-white border border-dashed border-emerald-400 font-mono text-[11px] text-slate-800 break-all flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>REF QRIS: {latestOrder.gateway_qr_string}</span>
                  </div>
                )}
                {latestOrder.gateway_payment_url ? (
                  <a
                    href={latestOrder.gateway_payment_url}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2.5 px-3 bg-slate-900 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Lanjut Bayar di {latestOrder.gateway_name}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <p className="text-[11px] text-emerald-900">
                    {latestOrder.status === 'paid'
                      ? 'Saldo LayananSehat Anda telah dikreditkan penuh.'
                      : 'Silakan selesaikan pembayaran menggunakan kode referensi di atas. Saldo otomatis bertambah setelah verifikasi Admin / Webhook.'}
                  </p>
                )}
              </div>
            )
          )}
        </form>

        {/* Riwayat Order Top-Up & Mutasi Saldo */}
        <div className="lg:col-span-7 space-y-4">
          {/* Order Top-Up Terbaru */}
          <div className="bg-white border border-slate-300">
            <div className="px-4 py-3 border-b border-slate-300 bg-slate-50 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Status Pengajuan Top-Up ({topupOrders.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-200 max-h-56 overflow-y-auto">
              {topupOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Belum ada riwayat order top-up saldo.
                </div>
              ) : (
                topupOrders.map((ord) => (
                  <div key={ord.id} className="p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-slate-900">{ord.order_code}</span>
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
                      </div>
                      <p className="font-mono font-bold text-emerald-800">
                        {formatRupiah(ord.amount_idr)} • {ord.payment_channel || ord.gateway_name}
                      </p>
                      {ord.gateway_qr_string && ord.status === 'pending' && (
                        <p className="text-[10px] font-mono text-slate-500 truncate max-w-sm">
                          REF: {ord.gateway_qr_string}
                        </p>
                      )}
                      {ord.admin_note && (
                        <p className="text-[11px] text-slate-600">Catatan: {ord.admin_note}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {ord.status === 'pending' && ord.gateway_name === 'qris_listener' && (
                        <button
                          type="button"
                          onClick={() => setLatestOrder(ord)}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                        >
                          <QrCode className="w-3 h-3" />
                          <span>Lihat QRIS / DANA</span>
                        </button>
                      )}
                      {ord.status === 'pending' && ord.gateway_payment_url && (
                        <a
                          href={ord.gateway_payment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1"
                        >
                          <span>Bayar</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {ord.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(ord)}
                          className="px-2.5 py-1 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>Batal</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Buku Besar Mutasi Saldo */}
          <div className="bg-white border border-slate-300">
            <div className="px-4 py-3 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Riwayat Mutasi Saldo ({transactions.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
              {transactions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Belum ada mutasi transaksi Saldo LayananSehat.
                </div>
              ) : (
                transactions.map((tx) => {
                  const isCredit = tx.direction === 'credit';
                  return (
                    <div key={tx.id} className="p-3.5 text-xs flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 flex items-center justify-center border shrink-0 mt-0.5 ${
                            isCredit
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                              : 'bg-rose-50 border-rose-300 text-rose-700'
                          }`}
                        >
                          {isCredit ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 block">
                            {TX_TYPE_LABELS[tx.tx_type] || tx.tx_type}
                          </span>
                          <p className="text-[11px] text-slate-600 leading-snug">{tx.description}</p>
                          <span className="text-[10px] font-mono text-slate-400 inline-flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" />
                            {new Date(tx.created_at).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`font-mono font-extrabold text-sm block swiss-tabular ${
                            isCredit ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isCredit ? '+' : '-'}{formatRupiah(tx.amount_idr)}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 swiss-tabular">
                          Saldo: {formatRupiah(tx.balance_after)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
