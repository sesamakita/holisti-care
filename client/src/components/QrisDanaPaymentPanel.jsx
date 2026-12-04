import React, { useState, useEffect, useRef } from 'react';
import {
  QrCode,
  Smartphone,
  Copy,
  Check,
  Download,
  Timer,
  RefreshCw,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import { formatRupiah } from '../utils/holisticareHelpers';

function formatPhoneDisplay(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length >= 11) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  return digits || '0821-9692-9193';
}

function formatTimer(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function QrisDanaPaymentPanel({
  transaction,
  config = {},
  onCheckStatus,
  checkingStatus = false
}) {
  const [channelTab, setChannelTab] = useState(
    transaction?.payment_channel === 'dana' ? 'dana' : 'qris'
  );
  const [copiedDana, setCopiedDana] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [timeLeft, setTimeLeft] = useState(() => {
    if (!transaction?.expires_at) return 1800;
    return Math.max(0, Math.floor((new Date(transaction.expires_at).getTime() - Date.now()) / 1000));
  });

  const onCheckStatusRef = useRef(onCheckStatus);
  onCheckStatusRef.current = onCheckStatus;

  const rawPayload = transaction?.gateway_raw_payload || {};
  const danaRaw = String(config?.dana_number || rawPayload?.dana_number || '082196929193');
  const danaName = config?.dana_account_name || rawPayload?.dana_account_name || 'Deni Indrayana';
  const qrisUrl = config?.qris_image_url || rawPayload?.qris_image_url || '/qris_dnapps.jpeg';
  const totalAmount = Number(transaction?.expected_amount_idr || transaction?.amount_idr || 0);
  const uniqueCode = Number(transaction?.unique_code || rawPayload?.unique_code || 0);
  const baseAmount = Number(transaction?.base_amount_idr || (totalAmount > uniqueCode ? totalAmount - uniqueCode : totalAmount));

  // Sinkronkan countdown setiap 1 detik berdasarkan expires_at
  useEffect(() => {
    if (transaction?.status !== 'pending') return undefined;
    const calcRemaining = () => {
      if (!transaction?.expires_at) return 1800;
      return Math.max(0, Math.floor((new Date(transaction.expires_at).getTime() - Date.now()) / 1000));
    };
    setTimeLeft(calcRemaining());
    const id = setInterval(() => {
      setTimeLeft(calcRemaining());
    }, 1000);
    return () => clearInterval(id);
  }, [transaction?.id, transaction?.expires_at, transaction?.status]);

  // Auto-polling status order setiap 5 detik saat menunggu pembayaran QRIS/DANA
  useEffect(() => {
    if (!transaction?.id || transaction?.status !== 'pending' || !onCheckStatusRef.current) {
      return undefined;
    }
    const pollId = setInterval(() => {
      onCheckStatusRef.current?.(true);
    }, 5000);
    return () => clearInterval(pollId);
  }, [transaction?.id, transaction?.status]);

  const handleCopyDana = () => {
    navigator.clipboard.writeText(danaRaw);
    setCopiedDana(true);
    setTimeout(() => setCopiedDana(false), 2000);
  };

  const handleCopyAmount = () => {
    navigator.clipboard.writeText(String(totalAmount));
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  return (
    <div className="space-y-3 border border-slate-300 bg-slate-50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
          <Timer className="w-3.5 h-3.5 text-amber-600" />
          <span>Batas Waktu Transfer</span>
        </span>
        <span
          className={`font-mono text-xs font-extrabold px-2 py-0.5 border ${
            timeLeft > 0
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-slate-200 text-slate-700 border-slate-300'
          }`}
        >
          {timeLeft > 0 ? formatTimer(timeLeft) : 'KADALUARSA'}
        </span>
      </div>

      {/* Pilihan Kanal: Scan QRIS Dn Apps atau Transfer DANA */}
      <div className="grid grid-cols-2 border border-slate-300 bg-slate-300 gap-px">
        <button
          type="button"
          onClick={() => setChannelTab('qris')}
          className={`py-2 px-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
            channelTab === 'qris' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>Scan QRIS</span>
        </button>
        <button
          type="button"
          onClick={() => setChannelTab('dana')}
          className={`py-2 px-3 text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
            channelTab === 'dana' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Transfer DANA</span>
        </button>
      </div>

      {channelTab === 'qris' ? (
        <div className="bg-white border border-slate-200 p-3.5 flex flex-col items-center text-center space-y-2.5">
          <div className="w-52 max-w-full border border-slate-300 bg-white p-1.5">
            <img
              src={qrisUrl}
              alt="QRIS Resmi Dn Apps"
              onError={(e) => {
                e.currentTarget.src = '/qris-dana.svg';
              }}
              className="w-full h-auto object-contain"
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-slate-900">QRIS Resmi Dn Apps ({danaName})</p>
            <p className="text-[11px] text-slate-500">
              Mendukung DANA, BCA, Livin Mandiri, BRImo, GoPay, OVO, ShopeePay
            </p>
            <a
              href={qrisUrl}
              download="qris_dnapps.jpeg"
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-slate-800"
            >
              <Download className="w-3 h-3" />
              <span>Simpan Gambar QRIS</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">Nomor Akun DANA:</span>
            <span className="text-[10px] font-bold uppercase text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              <span>Terverifikasi</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-base font-extrabold text-slate-900 tracking-wider">
                {formatPhoneDisplay(danaRaw)}
              </div>
              <div className="text-xs text-slate-600">
                a.n. <strong>{danaName}</strong>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyDana}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedDana ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedDana ? 'Tersalin!' : 'Salin Nomor'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Box Nominal Pas + Kode Unik 3 Digit */}
      <div className="p-3 bg-amber-50 border border-amber-300 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
            Transfer Tepat Nominal Pas:
          </span>
          <button
            type="button"
            onClick={handleCopyAmount}
            className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedAmount ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
            <span>{copiedAmount ? 'Tersalin!' : 'Salin Nominal'}</span>
          </button>
        </div>
        <div className="font-mono text-xl font-extrabold text-slate-900 swiss-tabular">
          {formatRupiah(totalAmount)}
        </div>
        {uniqueCode > 0 && (
          <p className="text-[11px] text-amber-950 leading-snug">
            Termasuk kode unik <strong className="font-mono">+{uniqueCode}</strong> (Pokok {formatRupiah(baseAmount)} + {uniqueCode}).{' '}
            <strong>Wajib transfer tepat hingga 3 digit terakhir</strong> agar sistem otomatis mendeteksi pembayaran Anda dalam hitungan detik.
          </p>
        )}
      </div>

      {/* Status Deteksi Otomatis + Tombol Cek Status */}
      {onCheckStatus && (
        <div className="space-y-1.5">
          <button
            type="button"
            disabled={checkingStatus}
            onClick={() => onCheckStatus(false)}
            className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
          >
            {checkingStatus ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>Saya Sudah Transfer — Cek Status Sekarang</span>
          </button>
          <p className="text-[10px] text-center text-slate-500">
            Sistem memantau notifikasi mutasi DANA otomatis setiap 5 detik.
          </p>
        </div>
      )}
    </div>
  );
}
