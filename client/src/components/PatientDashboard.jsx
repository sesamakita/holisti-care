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
    <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5 pb-24 md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Booking & Kunjungan Saya</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Pantau antrean klinik, status kedatangan perawat/bidan homecare, dan invoice Anda
          </p>
        </div>
        <button
          onClick={loadBookings}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
          <span className="text-xs font-medium">Memuat riwayat booking...</span>
        </div>
      ) : bookings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-1.5">
          <p className="text-sm font-bold text-slate-700">Belum ada booking atau kunjungan homecare.</p>
          <p className="text-xs text-slate-500">
            Silakan cari klinik, praktek dokter, atau perawat/bidan lokal di tab Direktori.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const statusMeta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.pending;
            const kindMeta = PROVIDER_KIND_MAP[b.providers?.provider_kind] || {};
            const inv = b.invoices?.[0];

            return (
              <div
                key={b.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badge}`}>
                        {statusMeta.label}
                      </span>
                      {b.queue_number && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                          Antrean: {b.queue_number}
                        </span>
                      )}
                      {kindMeta.label && (
                        <span className="text-[11px] font-semibold text-slate-500">{kindMeta.label}</span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1.5">
                      {b.providers?.name || 'Penyedia Layanan'}
                    </h3>
                    {b.services && (
                      <p className="text-xs font-semibold text-emerald-700">
                        {b.services.title} • {formatRupiah(b.services.price)}
                      </p>
                    )}
                  </div>

                  {(b.status === 'pending' || b.status === 'accepted') && (
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Batalkan</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>{b.scheduled_date}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Pukul {b.scheduled_time}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {b.booking_type === 'homecare_visit'
                        ? b.patient_address || '-'
                        : `${b.providers?.district || ''}, ${b.providers?.city || ''}`}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Keluhan:</span> {b.chief_complaint}
                </p>

                {inv && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Receipt className="w-4 h-4 text-emerald-600" />
                      <span className="font-semibold">{inv.invoice_number}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-900">{formatRupiah(inv.total_amount)}</span>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      inv.payment_status === 'paid'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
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
