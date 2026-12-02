import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  Receipt,
  XCircle,
  Loader2,
  CheckCircle2
} from 'lucide-react';
import { apiGetMyBookings, apiCancelBooking } from '../services/api';
import { BOOKING_STATUS_META, PROVIDER_KIND_MAP, formatRupiah } from '../utils/holisticareHelpers';

export default function PatientDashboard() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiGetMyBookings();
      setBookings(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (id) => {
    if (!window.confirm('Batalkan jadwal booking ini?')) return;
    try {
      await apiCancelBooking(id);
      loadBookings();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5 pb-24 md:pb-12 min-w-0">
      <div className="bg-white border border-slate-300 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="swiss-label text-emerald-700">Portal Pasien</p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Booking & Kunjungan Saya
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pantau antrean klinik, status kedatangan perawat/bidan homecare, dan invoice Anda
          </p>
        </div>
        <button
          onClick={loadBookings}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-900 hover:text-white cursor-pointer min-h-[44px]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-400 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 bg-white border border-slate-300 flex flex-col items-center justify-center text-slate-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          <span className="text-xs font-bold uppercase tracking-wider">Memuat Riwayat Booking...</span>
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white border border-slate-300 p-10 text-center space-y-1.5">
          <p className="text-sm font-bold text-slate-800">Belum ada booking atau kunjungan homecare.</p>
          <p className="text-xs text-slate-500">
            Silakan cari klinik, praktek dokter, atau perawat/bidan lokal di tab Direktori.
          </p>
        </div>
      ) : (
        <div className="bg-slate-300 gap-px grid grid-cols-1 border border-slate-300">
          {bookings.map((b) => {
            const statusMeta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.pending;
            const kindMeta = PROVIDER_KIND_MAP[b.providers?.provider_kind] || {};
            const inv = b.invoices?.[0];

            return (
              <div
                key={b.id}
                className="bg-white p-5 space-y-4 min-w-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${statusMeta.badge}`}>
                        {statusMeta.label}
                      </span>
                      {b.queue_number && (
                        <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold bg-slate-900 text-white">
                          ANTREAN {b.queue_number}
                        </span>
                      )}
                      {kindMeta.label && (
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          {kindMeta.label}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {b.providers?.name || 'Penyedia Layanan'}
                    </h3>
                    {b.services && (
                      <p className="text-xs font-bold text-emerald-700">
                        {b.services.title} • <span className="font-mono swiss-tabular">{formatRupiah(b.services.price)}</span>
                      </p>
                    )}
                  </div>

                  {(b.status === 'pending' || b.status === 'accepted') && (
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-rose-700 bg-rose-50 hover:bg-rose-700 hover:text-white border border-rose-300 cursor-pointer min-h-[40px]"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Batalkan</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-300 gap-px border border-slate-300 text-xs text-slate-700">
                  <div className="bg-slate-50 p-2.5 flex items-center gap-2 font-mono">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{b.scheduled_date}</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 flex items-center gap-2 font-mono">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{b.scheduled_time} WIB</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 flex items-center gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {b.booking_type === 'homecare_visit'
                        ? b.patient_address || '-'
                        : `${b.providers?.district || ''}, ${b.providers?.city || ''}`}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">
                  <span className="font-bold uppercase tracking-wider text-slate-500 mr-1.5">Keluhan:</span>
                  {b.chief_complaint}
                </p>

                {b.booking_type === 'homecare_visit' && (b.checkin_pin || b.homecare_fee > 0) && (
                  <div className="flex flex-wrap items-center gap-3 p-2.5 bg-emerald-50/70 border border-emerald-200 text-xs">
                    {b.checkin_pin && b.status !== 'cancelled' && b.status !== 'completed' && (
                      <span>
                        <strong className="uppercase tracking-wider text-emerald-800 mr-1">PIN Kedatangan:</strong>
                        <span className="font-mono font-extrabold text-slate-900 bg-white px-2 py-0.5 border border-emerald-300">
                          {b.checkin_pin}
                        </span>
                      </span>
                    )}
                    {b.homecare_fee > 0 && (
                      <span className="font-mono text-slate-700">
                        Biaya Kunjungan: <strong>{formatRupiah(b.homecare_fee)}</strong>
                      </span>
                    )}
                  </div>
                )}

                {b.status === 'cancelled' && b.rejection_reason && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 text-xs text-rose-800">
                    <strong className="uppercase tracking-wider mr-1">Alasan Penolakan / Pembatalan:</strong>
                    {b.rejection_reason}
                  </div>
                )}

                {b.notes && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 text-xs text-slate-800">
                    <strong className="uppercase tracking-wider text-slate-600 mr-1">Catatan Nakes:</strong>
                    {b.notes}
                  </div>
                )}

                {inv && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-xs">
                    <div className="flex items-center gap-2 text-slate-700 font-mono">
                      <Receipt className="w-4 h-4 text-emerald-700" />
                      <span className="font-bold">{inv.invoice_number}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-900 swiss-tabular">{formatRupiah(inv.total_amount)}</span>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                      inv.payment_status === 'paid'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}>
                      {inv.payment_status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                      {inv.payment_status === 'paid' ? `Lunas (${inv.payment_method})` : 'Belum Bayar'}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
