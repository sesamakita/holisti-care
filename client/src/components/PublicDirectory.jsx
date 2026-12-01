import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  MapPin,
  ShieldCheck,
  Clock,
  Building2,
  HeartHandshake,
  Calendar,
  X,
  CheckCircle2,
  Loader2,
  Sparkles,
  Phone
} from 'lucide-react';
import { apiListProviders, apiCreateBooking } from '../services/api';
import { PROVIDER_KIND_MAP, formatRupiah, isHomecareKind } from '../utils/holisticareHelpers';

export default function PublicDirectory({ auth, onOpenAuth, onBookingCreated }) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [groupFilter, setGroupFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Booking Modal State
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAddress, setPatientAddress] = useState('');
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [bookingSuccess, setBookingSuccess] = useState(null);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    try {
      const filters = {
        city: cityFilter,
        district: districtFilter,
        q: searchQuery,
        verified: verifiedOnly ? 'true' : undefined
      };
      if (groupFilter === 'therapy') {
        filters.kind = 'therapy';
      } else if (groupFilter !== 'all') {
        filters.group = groupFilter;
      }
      const list = await apiListProviders(filters);
      setProviders(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [groupFilter, cityFilter, districtFilter, searchQuery, verifiedOnly]);

  useEffect(() => {
    const timer = setTimeout(loadProviders, 250);
    return () => clearTimeout(timer);
  }, [loadProviders]);

  const openBookingModal = (provider) => {
    setSelectedProvider(provider);
    setSelectedServiceId(provider.services?.[0]?.id || '');
    setPatientName(auth?.profile?.full_name || '');
    setPatientPhone(auth?.profile?.phone || '');
    setPatientAddress(auth?.profile?.address || '');
    setChiefComplaint('');
    setBookingError(null);
    setBookingSuccess(null);
  };

  const handleSubmitBooking = async (e) => {
    e.preventDefault();
    if (!auth?.user) {
      onOpenAuth();
      return;
    }

    setBookingError(null);
    setSubmitting(true);
    try {
      const homecare = isHomecareKind(selectedProvider.provider_kind);
      const res = await apiCreateBooking({
        provider_id: selectedProvider.id,
        service_id: selectedServiceId || null,
        booking_type: homecare ? 'homecare_visit' : 'clinic_appointment',
        patient_name: patientName,
        patient_phone: patientPhone,
        patient_address: patientAddress,
        chief_complaint: chiefComplaint,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime
      });
      setBookingSuccess(res.booking);
      if (onBookingCreated) onBookingCreated(res.booking);
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 pb-24 md:pb-10 min-w-0">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-800 text-white p-5 sm:p-8 shadow-lg">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold text-emerald-50 border border-white/20">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Platform Kesehatan Terpadu Daerah</span>
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight">
            Temukan Klinik, Praktek Dokter, Terapi & Perawat/Bidan Homecare Terdekat
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed max-w-2xl">
            Booking jadwal klinik atau panggil perawat dan bidan bersertifikat STR/SIP langsung ke rumah Anda.
            Bagi tenaga medis, kelola antrean, rekam medis AI Co-Pilot, dan billing dalam satu platform.
          </p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-2xs space-y-4 min-w-0">
        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'Semua Layanan' },
            { id: 'clinics', label: 'Klinik & Praktek Dokter' },
            { id: 'therapy', label: 'Terapi & Holistik' },
            { id: 'homecare', label: 'Perawat & Bidan Homecare' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setGroupFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                groupFilter === tab.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Location Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, keahlian, layanan..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Kota / Kabupaten (cth: Bandung)"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              placeholder="Kecamatan / Area lokal"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="rounded text-emerald-600 focus:ring-emerald-500"
            />
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Hanya Terverifikasi STR/SIP</span>
          </label>
        </div>
      </section>

      {/* Results Grid */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
          <span className="text-sm font-medium">Memuat direktori layanan kesehatan...</span>
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">Belum ada penyedia layanan yang cocok dengan filter Anda.</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Coba hapus filter kota/kecamatan, atau jika Anda dokter, terapis, perawat, maupun bidan, daftar sekarang untuk tampil di direktori daerah ini!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {providers.map((p) => {
            const kindMeta = PROVIDER_KIND_MAP[p.provider_kind] || { label: p.provider_kind };
            const homecare = isHomecareKind(p.provider_kind);
            const verified = p.verification_status === 'verified';

            return (
              <article
                key={p.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-emerald-200 transition-all min-w-0"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      homecare
                        ? 'bg-teal-50 text-teal-700 border-teal-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}>
                      {homecare ? <HeartHandshake className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                      {kindMeta.label}
                    </span>

                    {verified && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        STR/SIP
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900 leading-snug">{p.name}</h3>
                    <p className="text-xs font-semibold text-emerald-700 mt-0.5">{p.specialty}</p>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{p.district}, {p.city}</span>
                    </div>
                    {p.schedule_info && (
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{p.schedule_info.days} • {p.schedule_info.hours}</span>
                      </div>
                    )}
                    {p.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{p.phone}</span>
                      </div>
                    )}
                  </div>

                  {p.bio && (
                    <p className="text-xs text-slate-500 line-clamp-2">{p.bio}</p>
                  )}

                  {/* Services Preview */}
                  {p.services && p.services.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Layanan & Tarif</p>
                      {p.services.slice(0, 3).map((s) => (
                        <div key={s.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-700 font-medium truncate pr-2">{s.title}</span>
                          <span className="font-bold text-slate-900 shrink-0">{formatRupiah(s.price)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => openBookingModal(p)}
                  className="mt-4 w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{homecare ? 'Pesan Kunjungan Homecare' : 'Booking Jadwal Klinik'}</span>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {/* Booking Modal */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isHomecareKind(selectedProvider.provider_kind) ? 'Pesan Homecare' : 'Booking Jadwal Praktek'}
                </h3>
                <p className="text-xs text-emerald-700 font-semibold">{selectedProvider.name}</p>
              </div>
              <button
                onClick={() => setSelectedProvider(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingSuccess ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-bold text-slate-900">Permintaan Berhasil Dikirim!</h4>
                  <p className="text-xs text-slate-600">
                    {bookingSuccess.queue_number
                      ? `Nomor Antrean Estimasi Anda: ${bookingSuccess.queue_number}.`
                      : 'Permintaan homecare Anda telah diteruskan ke perawat/bidan terkait.'}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedProvider(null)}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
                {!auth?.user && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between gap-2">
                    <span>Masuk terlebih dahulu untuk melacak status booking Anda.</span>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold shrink-0 cursor-pointer"
                    >
                      Masuk
                    </button>
                  </div>
                )}

                {bookingError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {bookingError}
                  </div>
                )}

                {selectedProvider.services?.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Layanan</label>
                    <select
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {selectedProvider.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} — {formatRupiah(s.price)} ({s.duration_minutes} mnt)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pasien *</label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">No. HP / WhatsApp *</label>
                    <input
                      type="tel"
                      required
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal *</label>
                    <input
                      type="date"
                      required
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Jam *</label>
                    <input
                      type="time"
                      required
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {isHomecareKind(selectedProvider.provider_kind) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap Kunjungan *</label>
                    <textarea
                      required
                      rows={2}
                      value={patientAddress}
                      onChange={(e) => setPatientAddress(e.target.value)}
                      placeholder="Jalan, nomor rumah, RT/RW, patokan..."
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Keluhan Utama / Kebutuhan Layanan *</label>
                  <textarea
                    required
                    rows={3}
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="Jelaskan keluhan atau tindakan yang dibutuhkan (cth: ganti perban luka, kontrol kehamilan, nyeri punggung)..."
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Kirim Permintaan Booking</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
