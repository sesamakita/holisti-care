import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  MapPin,
  ShieldCheck,
  Clock,
  Calendar,
  X,
  RotateCcw,
  CheckCircle2,
  Loader2,
  ArrowUpRight,
  AlertTriangle,
  QrCode,
  CreditCard,
  Wallet
} from 'lucide-react';
import {
  apiListProviders,
  apiCreateBooking,
  apiGetBookingFeeConfig,
  apiGetBookingPayment,
  apiConfirmBookingPayment,
  apiGetMyWallet
} from '../services/api';
import {
  PROVIDER_KIND_MAP,
  formatRupiah,
  isHomecareKind,
  formatRegencyDisplay,
  calculateClientBookingFee
} from '../utils/holisticareHelpers';
import { ALL_INDONESIA_PROVINCES, wilayahService } from '../services/wilayahService';
import ProviderVisual from './ProviderVisual';
import QrisDanaPaymentPanel from './QrisDanaPaymentPanel';

export default function PublicDirectory({ auth, onOpenAuth, onBookingCreated }) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [groupFilter, setGroupFilter] = useState('all');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // State data wilayah berjenjang (Provinsi -> Kab/Kota -> Kecamatan)
  const [provinces, setProvinces] = useState(ALL_INDONESIA_PROVINCES);
  const [selectedProvId, setSelectedProvId] = useState('');
  const [regencies, setRegencies] = useState([]);
  const [selectedRegId, setSelectedRegId] = useState('');
  const [districts, setDistricts] = useState([]);
  const [selectedDistId, setSelectedDistId] = useState('');
  const [loadingRegion, setLoadingRegion] = useState({ reg: false, dist: false });
  const requestSeqRef = useRef(0);
  const regionSeqRef = useRef({ reg: 0, dist: 0 });

  // Booking Modal State
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [bookingMode, setBookingMode] = useState('clinic_appointment');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAddress, setPatientAddress] = useState('');
  const [locationLandmark, setLocationLandmark] = useState('');
  const [companionName, setCompanionName] = useState('');
  const [companionPhone, setCompanionPhone] = useState('');
  const [allergiesInfo, setAllergiesInfo] = useState('');
  const [isEmergencyCleared, setIsEmergencyCleared] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState(null);
  const [bookingSuccess, setBookingSuccess] = useState(null);
  const [paymentTx, setPaymentTx] = useState(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [checkingPaymentStatus, setCheckingPaymentStatus] = useState(false);
  const [bookingFeeConfig, setBookingFeeConfig] = useState(null);
  const [walletBalance, setWalletBalance] = useState(null);

  useEffect(() => {
    apiGetBookingFeeConfig()
      .then((res) => {
        if (res?.bookingFeeConfig) setBookingFeeConfig(res.bookingFeeConfig);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    wilayahService
      .getProvinces()
      .then((list) => {
        if (active && Array.isArray(list) && list.length > 0) {
          setProvinces(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleProvinceChange = async (e) => {
    const provId = e.target.value;
    const provObj = provinces.find((p) => p.id === provId);
    setSelectedProvId(provId);
    setProvinceFilter(provObj ? provObj.name : '');

    // Reset dropdown anak ketika provinsi berubah
    const nextRegSeq = ++regionSeqRef.current.reg;
    regionSeqRef.current.dist += 1;
    setSelectedRegId('');
    setCityFilter('');
    setRegencies([]);
    setSelectedDistId('');
    setDistrictFilter('');
    setDistricts([]);

    if (!provId) {
      setLoadingRegion({ reg: false, dist: false });
      return;
    }

    setLoadingRegion({ reg: true, dist: false });
    try {
      const list = await wilayahService.getRegencies(provId);
      if (regionSeqRef.current.reg === nextRegSeq) {
        setRegencies(list || []);
      }
    } finally {
      if (regionSeqRef.current.reg === nextRegSeq) {
        setLoadingRegion((prev) => ({ ...prev, reg: false }));
      }
    }
  };

  const handleRegencyChange = async (e) => {
    const regId = e.target.value;
    const regObj = regencies.find((r) => r.id === regId);
    setSelectedRegId(regId);
    setCityFilter(regObj ? regObj.name : '');

    // Reset dropdown kecamatan ketika kab/kota berubah
    const nextDistSeq = ++regionSeqRef.current.dist;
    setSelectedDistId('');
    setDistrictFilter('');
    setDistricts([]);

    if (!regId) {
      setLoadingRegion((prev) => ({ ...prev, dist: false }));
      return;
    }

    setLoadingRegion((prev) => ({ ...prev, dist: true }));
    try {
      const list = await wilayahService.getDistricts(regId);
      if (regionSeqRef.current.dist === nextDistSeq) {
        setDistricts(list || []);
      }
    } finally {
      if (regionSeqRef.current.dist === nextDistSeq) {
        setLoadingRegion((prev) => ({ ...prev, dist: false }));
      }
    }
  };

  const handleDistrictChange = (e) => {
    const distId = e.target.value;
    const distObj = districts.find((d) => d.id === distId);
    setSelectedDistId(distId);
    setDistrictFilter(distObj ? distObj.name : '');
  };

  const handleResetFilters = () => {
    regionSeqRef.current.reg += 1;
    regionSeqRef.current.dist += 1;
    setSearchQuery('');
    setGroupFilter('all');
    setVerifiedOnly(false);
    setSelectedProvId('');
    setProvinceFilter('');
    setSelectedRegId('');
    setCityFilter('');
    setRegencies([]);
    setSelectedDistId('');
    setDistrictFilter('');
    setDistricts([]);
    setLoadingRegion({ reg: false, dist: false });
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      provinceFilter ||
      cityFilter ||
      districtFilter ||
      verifiedOnly ||
      groupFilter !== 'all'
  );

  const loadProviders = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const filters = {
        province: provinceFilter,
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
      if (seq === requestSeqRef.current) {
        setProviders(list);
      }
    } catch (err) {
      console.error(err);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [groupFilter, provinceFilter, cityFilter, districtFilter, searchQuery, verifiedOnly]);

  useEffect(() => {
    const timer = setTimeout(loadProviders, 250);
    return () => clearTimeout(timer);
  }, [loadProviders]);

  const getServicesForMode = (provider, mode) => {
    const all = provider?.services || [];
    if (all.length === 0) return [];
    if (mode === 'homecare_visit') {
      const homecareReady = all.filter(
        (s) => s.service_mode === 'homecare' || s.service_mode === 'both'
      );
      return homecareReady.length > 0 ? homecareReady : all;
    }
    const clinicReady = all.filter((s) => s.service_mode !== 'homecare');
    return clinicReady.length > 0 ? clinicReady : all;
  };

  const openBookingModal = (provider) => {
    const dedicatedHomecare = isHomecareKind(provider.provider_kind);
    const initialMode = dedicatedHomecare ? 'homecare_visit' : 'clinic_appointment';
    const initialServices = getServicesForMode(provider, initialMode);
    setSelectedProvider(provider);
    setBookingMode(initialMode);
    setSelectedServiceId(initialServices[0]?.id || '');
    setPatientName(auth?.profile?.full_name || '');
    setPatientPhone(auth?.profile?.phone || '');
    setPatientAddress(auth?.profile?.address || '');
    setLocationLandmark('');
    setCompanionName('');
    setCompanionPhone('');
    setAllergiesInfo(auth?.profile?.allergies || '');
    setIsEmergencyCleared(false);
    setConsentAccepted(false);
    setChiefComplaint('');
    setBookingError(null);
    setBookingSuccess(null);
    setPaymentTx(null);
    if (auth?.user) {
      apiGetMyWallet()
        .then((res) => setWalletBalance(Number(res?.wallet?.balance_idr || 0)))
        .catch(() => {});
    } else {
      setWalletBalance(null);
    }
  };

  const handleSwitchBookingMode = (nextMode) => {
    setBookingMode(nextMode);
    const validList = getServicesForMode(selectedProvider, nextMode);
    if (!validList.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(validList[0]?.id || '');
    }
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
      const res = await apiCreateBooking({
        provider_id: selectedProvider.id,
        service_id: selectedServiceId || null,
        booking_type: bookingMode,
        patient_name: patientName,
        patient_phone: patientPhone,
        patient_address: patientAddress,
        location_landmark: locationLandmark,
        companion_name: companionName,
        companion_phone: companionPhone,
        allergies_info: allergiesInfo,
        is_emergency_cleared: isEmergencyCleared,
        consent_accepted: consentAccepted,
        chief_complaint: chiefComplaint,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime
      });
      setBookingSuccess(res.booking);
      setPaymentTx(res.payment_transaction || null);
      if (res.booking_fee_config) setBookingFeeConfig(res.booking_fee_config);
      if (onBookingCreated) onBookingCreated(res.booking);
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCheckoutPayment = async (channel = 'qris') => {
    if (!bookingSuccess) return;
    setConfirmingPayment(true);
    setBookingError(null);
    try {
      const res = await apiConfirmBookingPayment(bookingSuccess.id, channel);
      if (res?.wallet_balance_after !== undefined && res?.wallet_balance_after !== null) {
        setWalletBalance(Number(res.wallet_balance_after));
      }
      if (res?.booking) setBookingSuccess(res.booking);
      if (res?.transaction) setPaymentTx(res.transaction);
      if (onBookingCreated && res?.booking) onBookingCreated(res.booking);
    } catch (err) {
      setBookingError(err.message);
    } finally {
      setConfirmingPayment(false);
    }
  };

  const handleCheckCheckoutStatus = async (silent = false) => {
    if (!bookingSuccess?.id) return;
    if (!silent) setCheckingPaymentStatus(true);
    try {
      const res = await apiGetBookingPayment(bookingSuccess.id);
      if (res?.bookingFeeConfig || res?.booking_fee_config) {
        setBookingFeeConfig(res.booking_fee_config || res.bookingFeeConfig);
      }
      if (res?.payment_transaction) setPaymentTx(res.payment_transaction);
      if (res?.booking && res.booking.status !== 'awaiting_payment') {
        setBookingSuccess(res.booking);
        if (onBookingCreated) onBookingCreated(res.booking);
      } else if (!silent) {
        setBookingError('Pembayaran belum masuk. Pastikan nominal transfer tepat hingga 3 digit kode unik.');
      }
    } catch (err) {
      if (!silent) setBookingError(err.message);
    } finally {
      if (!silent) setCheckingPaymentStatus(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 pb-24 md:pb-12 min-w-0">
      {/* Swiss Editorial Hero Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-slate-300 bg-slate-300 gap-px">
        <div className="lg:col-span-8 bg-white p-5 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-50 border border-emerald-300 text-[11px] font-bold uppercase tracking-[0.09em] text-emerald-800">
              <span className="w-2 h-2 bg-emerald-600 inline-block"></span>
              <span>Direktori Kesehatan Terpadu Daerah</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
              Klinik Dokter, Terapi Holistik, Praktek Rumahan & Homecare Lokal
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              Temukan jadwal praktek dokter terdekat atau panggil perawat dan bidan bersertifikat STR/SIP langsung ke rumah Anda dengan tarif transparan.
            </p>
          </div>
        </div>

        <div className="lg:col-span-4 bg-slate-900 text-white p-5 sm:p-8 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-400">
              Ekosistem LayananSehat
            </p>
            <p className="text-base sm:text-lg font-bold leading-snug">
              Digitalisasi antrean pasien, rekam medis AI Co-Pilot, dan layanan homecare dalam satu grid.
            </p>
          </div>
          <div className="grid grid-cols-2 border border-slate-700 divide-x divide-slate-700 text-xs">
            <div className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">Layanan</span>
              <span className="font-mono font-bold text-emerald-400">KLINIK & RUMAHAN</span>
            </div>
            <div className="p-3">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">Kunjungan</span>
              <span className="font-mono font-bold text-white">PERAWAT & BIDAN</span>
            </div>
          </div>
        </div>
      </section>

      {/* Swiss Filter Matrix */}
      <section className="bg-white border border-slate-300 min-w-0">
        {/* Category Bar */}
        <div className="flex flex-wrap border-b border-slate-300 bg-slate-100 divide-x divide-y sm:divide-y-0 divide-slate-300">
          {[
            { id: 'all', label: 'Semua Layanan' },
            { id: 'clinics', label: 'Klinik & Praktek Dokter' },
            { id: 'therapy', label: 'Terapi & Holistik' },
            { id: 'homecare', label: 'Perawat & Bidan Homecare' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setGroupFilter(tab.id)}
              className={`flex-1 min-w-[140px] px-4 py-3 text-xs font-bold uppercase tracking-[0.05em] transition-colors cursor-pointer min-h-[44px] ${
                groupFilter === tab.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Location Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 bg-slate-300 gap-px">
          <div className="relative bg-white">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, terapi, jadwal, lokasi..."
              className="w-full pl-10 pr-9 py-3 text-sm bg-white focus:outline-none focus:bg-emerald-50/30 min-h-[48px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                title="Bersihkan kata kunci"
                aria-label="Bersihkan kata kunci"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="relative bg-white">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedProvId}
              onChange={handleProvinceChange}
              aria-label="Filter Provinsi"
              className="w-full pl-10 pr-8 py-3 text-sm bg-white focus:outline-none focus:bg-emerald-50/30 min-h-[48px] cursor-pointer"
            >
              <option value="">Semua Provinsi</option>
              {provinces.map((prov) => (
                <option key={prov.id} value={prov.id}>{prov.name}</option>
              ))}
            </select>
          </div>
          <div className="relative bg-white">
            {loadingRegion.reg ? (
              <Loader2 className="w-4 h-4 text-emerald-700 animate-spin absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <select
              value={selectedRegId}
              onChange={handleRegencyChange}
              disabled={!selectedProvId || loadingRegion.reg}
              aria-label="Filter Kota atau Kabupaten"
              className="w-full pl-10 pr-8 py-3 text-sm bg-white focus:outline-none focus:bg-emerald-50/30 min-h-[48px] cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
            >
              <option value="">
                {loadingRegion.reg
                  ? 'Memuat Kab/Kota...'
                  : !selectedProvId
                  ? 'Pilih Provinsi dulu'
                  : 'Semua Kab/Kota'}
              </option>
              {regencies.map((reg) => (
                <option key={reg.id} value={reg.id}>{reg.name}</option>
              ))}
            </select>
          </div>
          <div className="relative bg-white">
            {loadingRegion.dist ? (
              <Loader2 className="w-4 h-4 text-emerald-700 animate-spin absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <select
              value={selectedDistId}
              onChange={handleDistrictChange}
              disabled={!selectedRegId || loadingRegion.dist}
              aria-label="Filter Kecamatan"
              className="w-full pl-10 pr-8 py-3 text-sm bg-white focus:outline-none focus:bg-emerald-50/30 min-h-[48px] cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
            >
              <option value="">
                {loadingRegion.dist
                  ? 'Memuat Kecamatan...'
                  : !selectedRegId
                  ? 'Pilih Kab/Kota dulu'
                  : 'Semua Kecamatan'}
              </option>
              {districts.map((dist) => (
                <option key={dist.id} value={dist.id}>{dist.name}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2.5 px-4 py-3 bg-white text-xs font-bold uppercase tracking-wider text-slate-700 cursor-pointer select-none min-h-[48px] hover:bg-slate-50">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="w-4 h-4 accent-emerald-700"
            />
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>STR/SIP</span>
          </label>
        </div>
      </section>

      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-2.5">
        <div className="flex items-center gap-3">
          <span className="swiss-label">Hasil Direktori Aktif</span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
        <span className="font-mono text-xs font-bold text-slate-700 swiss-tabular">
          {loading ? '...' : `${providers.length} TERSEDIA`}
        </span>
      </div>

      {/* Results Swiss Hairline Grid */}
      {loading ? (
        <div className="py-16 bg-white border border-slate-300 flex flex-col items-center justify-center text-slate-500 gap-2.5">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          <span className="text-xs font-bold uppercase tracking-wider">Memuat Direktori LayananSehat...</span>
        </div>
      ) : providers.length === 0 ? (
        <div className="bg-white border border-slate-300 p-10 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800">Belum ada penyedia layanan yang cocok dengan filter Anda.</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Coba bersihkan filter wilayah atau kata kunci, atau daftar sebagai Klinik, Dokter, Terapis, Perawat, maupun Bidan untuk tampil di direktori ini.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-emerald-800 hover:bg-emerald-900 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Semua Filter</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
          {providers.map((p) => {
            const kindMeta = PROVIDER_KIND_MAP[p.provider_kind] || { label: p.provider_kind };
            const homecare = isHomecareKind(p.provider_kind);
            const verified = p.verification_status === 'verified';

            return (
              <article
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={() => openBookingModal(p)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openBookingModal(p);
                  }
                }}
                aria-label={`Lihat detail dan layanan ${p.name}`}
                className="bg-white flex flex-col justify-between hover:bg-slate-50 transition-colors min-w-0 h-full cursor-pointer group focus:outline-none focus:ring-2 focus:ring-inset focus:ring-emerald-700"
              >
                <div className="flex-1 flex flex-col min-w-0">
                  {/* Visual Cover + Circular Logo/Photo Badge */}
                  <div className="relative shrink-0">
                    <div className="relative h-32 w-full bg-slate-100 border-b border-slate-200 overflow-hidden">
                      <ProviderVisual
                        provider={p}
                        variant="cover"
                        className="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-b from-slate-900/55 via-transparent to-slate-900/20 pointer-events-none"
                      />

                      {/* Top Overlay Badges */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-2 pointer-events-none">
                        <span
                          className={`inline-flex items-center px-2 py-1 text-[10px] font-bold uppercase tracking-[0.06em] border shadow-xs ${
                            homecare
                              ? 'bg-teal-50/95 text-teal-900 border-teal-300'
                              : 'bg-white/95 text-slate-900 border-slate-300'
                          }`}
                        >
                          {kindMeta.label}
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          {!homecare && p.schedule_info?.accepts_homecare && (
                            <span className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-teal-50/95 text-teal-900 border border-teal-300 shadow-xs">
                              Home Visit
                            </span>
                          )}
                          {verified && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50/95 text-emerald-900 border border-emerald-300 shadow-xs">
                              <ShieldCheck className="w-3 h-3" />
                              STR/SIP
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Circular Foto / Logo (overlapping cover & body) */}
                    <div className="absolute right-4 -bottom-7 z-10 w-16 h-16 rounded-full border-2 border-white shadow-md bg-white overflow-hidden">
                      <ProviderVisual provider={p} variant="avatar" />
                    </div>
                  </div>

                  {/* Clean & Spacious Card Body */}
                  <div className="p-4 sm:p-5 pt-4 flex-1 flex flex-col justify-between gap-3 min-w-0">
                    <div className="pr-20 min-w-0">
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug tracking-tight truncate">
                        {p.name}
                      </h3>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 mt-0.5 truncate">
                        {p.specialty}
                      </p>
                    </div>

                    <div className="space-y-1 text-xs text-slate-600 leading-snug">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span
                          title={[p.village, p.district, p.city, p.province].filter(Boolean).join(', ')}
                          className="truncate font-medium text-slate-800"
                        >
                          {formatRegencyDisplay(p.city, p.district)}
                        </span>
                      </div>
                      {p.schedule_info && (
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono text-[11px] truncate">
                            {p.schedule_info.days || 'Senin - Sabtu'} • {p.schedule_info.hours || '08:00 - 20:00'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 sm:pb-5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openBookingModal(p);
                    }}
                    className="w-full py-2.5 px-4 bg-slate-900 group-hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-[0.07em] flex items-center justify-between transition-colors cursor-pointer min-h-[42px]"
                  >
                    <span className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5" />
                      {homecare ? 'Detail & Pesan Homecare' : 'Detail & Booking'}
                    </span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Booking Modal (Swiss 0px) */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg border border-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 bg-slate-50 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full border border-slate-300 overflow-hidden shrink-0">
                  <ProviderVisual provider={selectedProvider} variant="avatar" />
                </div>
                <div className="min-w-0">
                  <p className="swiss-label text-emerald-700">
                    {isHomecareKind(selectedProvider.provider_kind) ? 'Pemesanan Homecare' : 'Booking Antrean Klinik'}
                  </p>
                  <h3 className="text-base font-extrabold text-slate-900 truncate">{selectedProvider.name}</h3>
                  {(selectedProvider.str_number || selectedProvider.sip_number) && (
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                      {selectedProvider.str_number ? `STR: ${selectedProvider.str_number}` : ''}
                      {selectedProvider.str_number && selectedProvider.sip_number ? ' • ' : ''}
                      {selectedProvider.sip_number ? `SIP: ${selectedProvider.sip_number}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setSelectedProvider(null)}
                className="w-10 h-10 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bookingSuccess ? (
              bookingSuccess.status === 'awaiting_payment' ? (
                <div className="p-6 space-y-4">
                  <div className="flex items-start gap-3 p-3.5 bg-violet-50 border border-violet-300">
                    <QrCode className="w-6 h-6 text-violet-800 shrink-0 mt-0.5" />
                    <div className="min-w-0 space-y-1">
                      <span className="swiss-label text-violet-800 block">Menunggu Pembayaran Biaya Reservasi Platform</span>
                      <h4 className="text-base font-extrabold text-slate-900">
                        {formatRupiah(paymentTx?.amount_idr || bookingSuccess.platform_fee_amount)}
                      </h4>
                      {paymentTx?.order_code && (
                        <p className="text-[11px] font-mono text-slate-600">
                          Kode Order: <strong>{paymentTx.order_code}</strong> • Gateway: {paymentTx.gateway_name}
                        </p>
                      )}
                    </div>
                  </div>

                  {bookingError && (
                    <div className="p-3 bg-rose-50 border border-rose-400 text-xs text-rose-800">
                      {bookingError}
                    </div>
                  )}

                  <div className="p-3.5 bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <p className="text-slate-700 leading-relaxed">
                      {bookingFeeConfig?.payment_instructions ||
                        'Selesaikan biaya layanan reservasi platform agar booking diteruskan ke antrean klinik.'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      *Tarif layanan klinik sebesar{' '}
                      <strong className="font-mono text-slate-800">
                        {bookingSuccess.estimated_service_price > 0
                          ? formatRupiah(bookingSuccess.estimated_service_price)
                          : 'sesuai tindakan'}
                      </strong>{' '}
                      dibayar langsung ke klinik saat kunjungan.
                    </p>
                    {paymentTx?.gateway_qr_string && paymentTx?.gateway_name !== 'qris_listener' && (
                      <div className="p-2.5 bg-white border border-dashed border-slate-400 font-mono text-[11px] text-slate-700 break-all">
                        REF QRIS: {paymentTx.gateway_qr_string}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {auth?.user && (() => {
                      const walletFeeNeeded = Number(
                        bookingSuccess.platform_fee_amount || paymentTx?.base_amount_idr || paymentTx?.amount_idr || 0
                      );
                      const bal = Number(walletBalance || 0);
                      const canUseWallet = walletFeeNeeded > 0 && bal >= walletFeeNeeded;
                      return (
                        <div className="p-3 bg-slate-50 border border-slate-300 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                              <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Saldo LayananSehat (Tanpa Kode Unik: {formatRupiah(walletFeeNeeded)})</span>
                            </span>
                            <span className="font-mono font-extrabold text-emerald-800">
                              {walletBalance === null ? '...' : formatRupiah(bal)}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={confirmingPayment || !canUseWallet}
                            onClick={() => handleConfirmCheckoutPayment('wallet')}
                            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
                          >
                            {confirmingPayment && <Loader2 className="w-4 h-4 animate-spin" />}
                            <Wallet className="w-4 h-4" />
                            <span>
                              {canUseWallet
                                ? 'Bayar 1-Klik Pakai Saldo LayananSehat'
                                : 'Saldo Belum Cukup (Top-Up di Portal Pasien)'}
                            </span>
                          </button>
                        </div>
                      );
                    })()}

                    {paymentTx?.gateway_name === 'qris_listener' ? (
                      <QrisDanaPaymentPanel
                        transaction={paymentTx}
                        config={bookingFeeConfig || {}}
                        onCheckStatus={handleCheckCheckoutStatus}
                        checkingStatus={checkingPaymentStatus}
                      />
                    ) : paymentTx?.gateway_payment_url ? (
                      <a
                        href={paymentTx.gateway_payment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 min-h-[44px]"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>Lanjut ke Payment Gateway ({paymentTx.gateway_name})</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled={confirmingPayment}
                        onClick={() => handleConfirmCheckoutPayment('qris')}
                        className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
                      >
                        {confirmingPayment && <Loader2 className="w-4 h-4 animate-spin" />}
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Konfirmasi / Simulasi Bayar Lunas (Pra-Gateway)</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedProvider(null)}
                      className="w-full py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[42px]"
                    >
                      Bayar Nanti di Portal Pasien
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center space-y-4">
                  <div className="w-12 h-12 bg-emerald-50 border border-emerald-400 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-base font-extrabold text-slate-900">Booking Terkonfirmasi & Diteruskan</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {bookingSuccess.queue_number
                        ? `Nomor Antrean Estimasi Anda: ${bookingSuccess.queue_number}.`
                        : 'Permintaan homecare Anda telah diteruskan ke nakes terkait.'}
                    </p>
                    {Number(bookingSuccess.platform_fee_amount) > 0 && bookingSuccess.platform_fee_status === 'paid' && (
                      <p className="text-[11px] font-mono font-bold text-emerald-800">
                        Biaya Reservasi Platform Lunas: {formatRupiah(bookingSuccess.platform_fee_amount)}
                      </p>
                    )}
                    {bookingSuccess.checkin_pin && (
                      <div className="mt-2 p-3 bg-emerald-50 border border-emerald-300 text-xs">
                        <span className="swiss-label text-emerald-800 block">PIN Verifikasi Kedatangan</span>
                        <span className="text-lg font-mono font-extrabold text-slate-900 tracking-widest">
                          {bookingSuccess.checkin_pin}
                        </span>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Berikan PIN ini kepada perawat/bidan/dokter saat tiba di rumah Anda.
                        </p>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => setSelectedProvider(null)}
                    className="w-full py-3 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
                  >
                    Tutup
                  </button>
                </div>
              )
            ) : (
              <form onSubmit={handleSubmitBooking} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                {/* Ringkasan Profil Lengkap & Lokasi (dipindah dari card agar direktori lega) */}
                <div className="border border-slate-200 bg-slate-50/70 overflow-hidden">
                  {selectedProvider.image_url && (
                    <div className="h-32 w-full border-b border-slate-200 overflow-hidden bg-slate-100">
                      <ProviderVisual provider={selectedProvider} />
                    </div>
                  )}
                  <div className="p-3.5 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-emerald-700">
                        {selectedProvider.specialty}
                      </span>
                      {selectedProvider.schedule_info && (
                        <span className="font-mono text-[11px] text-slate-600">
                          {selectedProvider.schedule_info.days || 'Senin - Sabtu'} • {selectedProvider.schedule_info.hours || '08:00 - 20:00'}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {[
                          selectedProvider.address,
                          selectedProvider.village,
                          selectedProvider.district,
                          selectedProvider.city,
                          selectedProvider.province
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </p>
                    {selectedProvider.bio && (
                      <p className="text-slate-600 leading-relaxed pt-1 border-t border-slate-200/80">
                        {selectedProvider.bio}
                      </p>
                    )}
                    {(isHomecareKind(selectedProvider.provider_kind) || selectedProvider.schedule_info?.accepts_homecare) && (
                      <div className="flex items-center justify-between px-2.5 py-1.5 bg-indigo-50/80 border border-indigo-200 text-[11px]">
                        <span className="font-bold uppercase tracking-wider text-indigo-900">
                          Transport Homecare
                        </span>
                        <span className="font-mono font-bold text-indigo-950 swiss-tabular">
                          {Number(selectedProvider.homecare_fee) > 0
                            ? formatRupiah(selectedProvider.homecare_fee)
                            : 'Rp 0 / Kesepakatan'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {!auth?.user && (
                  <div className="p-3 bg-amber-50 border border-amber-400 text-xs text-amber-900 flex items-center justify-between gap-2">
                    <span>Masuk terlebih dahulu untuk melacak status booking Anda.</span>
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-3 py-1.5 bg-slate-900 text-white font-bold uppercase tracking-wider shrink-0 cursor-pointer"
                    >
                      Masuk
                    </button>
                  </div>
                )}

                {bookingError && (
                  <div className="p-3 bg-rose-50 border border-rose-400 text-xs text-rose-800">
                    {bookingError}
                  </div>
                )}

                {selectedProvider.services?.length > 0 && (() => {
                  const modalServices = getServicesForMode(selectedProvider, bookingMode);
                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block swiss-label">Pilih Layanan & Tarif ({modalServices.length})</label>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Klik untuk memilih
                        </span>
                      </div>
                      <div className="max-h-44 overflow-y-auto border border-slate-300 divide-y divide-slate-200 bg-white">
                        {modalServices.map((s) => {
                          const active = selectedServiceId === s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedServiceId(s.id)}
                              className={`w-full text-left px-3 py-2.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                                active ? 'bg-emerald-50/90' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`text-xs font-bold ${active ? 'text-emerald-900' : 'text-slate-900'}`}>
                                    {s.title}
                                  </span>
                                  {s.service_mode === 'both' && (
                                    <span className="text-[9px] font-bold uppercase text-teal-700 border border-teal-300 px-1">
                                      Klinik/Home
                                    </span>
                                  )}
                                  {s.service_mode === 'homecare' && (
                                    <span className="text-[9px] font-bold uppercase text-indigo-700 border border-indigo-300 px-1">
                                      Homecare
                                    </span>
                                  )}
                                </div>
                                {s.description && (
                                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{s.description}</p>
                                )}
                                <span className="text-[10px] font-mono text-slate-400">
                                  Durasi ~{s.duration_minutes || 30} mnt
                                </span>
                              </div>
                              <span className="font-mono text-xs font-extrabold text-slate-900 shrink-0 swiss-tabular">
                                {formatRupiah(s.price)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block swiss-label mb-1">Nama Pasien *</label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">No. HP / WhatsApp *</label>
                    <input
                      type="tel"
                      required
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block swiss-label mb-1">Tanggal *</label>
                    <input
                      type="date"
                      required
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Jam *</label>
                    <input
                      type="time"
                      required
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                {!isHomecareKind(selectedProvider.provider_kind) && selectedProvider.schedule_info?.accepts_homecare && (
                  <div>
                    <label className="block swiss-label mb-1.5">Pilih Mode Layanan</label>
                    <div className="grid grid-cols-2 border border-slate-300 divide-x divide-slate-300">
                      <button
                        type="button"
                        onClick={() => handleSwitchBookingMode('clinic_appointment')}
                        className={`py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                          bookingMode === 'clinic_appointment'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Datang ke Klinik
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchBookingMode('homecare_visit')}
                        className={`py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer ${
                          bookingMode === 'homecare_visit'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        Panggil ke Rumah
                      </button>
                    </div>
                  </div>
                )}

                {bookingMode === 'homecare_visit' && (() => {
                  const activeSvc = (selectedProvider.services || []).find(
                    (s) => s.id === selectedServiceId
                  );
                  const svcFee = Number(activeSvc?.price) || 0;
                  const visitFee = Number(selectedProvider.homecare_fee) || 0;
                  const estimatedTotal = svcFee + visitFee;

                  return (
                    <div className="space-y-3 p-3.5 bg-slate-50 border border-slate-300">
                      <div className="flex items-start gap-2 p-2.5 bg-rose-50 border border-rose-300 text-[11px] text-rose-900 leading-relaxed">
                        <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                        <span>
                          <strong>Bukan Layanan IGD:</strong> Kondisi darurat (nyeri dada hebat, sesak berat, pingsan, perdarahan hebat) harus segera dibawa ke IGD terdekat atau hubungi <strong>119</strong>.
                        </span>
                      </div>

                      <div className="bg-white p-2.5 border border-slate-200 space-y-2 text-xs">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <span className="swiss-label block">Tarif Layanan</span>
                            <span className="font-mono font-bold text-slate-900 swiss-tabular">
                              {activeSvc ? formatRupiah(svcFee) : '-'}
                            </span>
                          </div>
                          <div>
                            <span className="swiss-label block">Transport</span>
                            <span className="font-mono font-bold text-slate-900 swiss-tabular">
                              {visitFee > 0 ? formatRupiah(visitFee) : 'Rp 0'}
                            </span>
                          </div>
                          <div>
                            <span className="swiss-label block text-emerald-700">Estimasi Total</span>
                            <span className="font-mono font-extrabold text-emerald-800 swiss-tabular">
                              {formatRupiah(estimatedTotal)}
                            </span>
                          </div>
                        </div>
                        <div className="pt-1.5 border-t border-slate-100">
                          <span className="swiss-label block">Area Jangkauan</span>
                          <span className="font-semibold text-slate-800">
                            {selectedProvider.homecare_coverage || `${selectedProvider.district}, ${selectedProvider.city}`}
                          </span>
                        </div>
                      </div>

                    <div>
                      <label className="block swiss-label mb-1">Alamat Lengkap Kunjungan *</label>
                      <textarea
                        required
                        rows={2}
                        value={patientAddress}
                        onChange={(e) => setPatientAddress(e.target.value)}
                        placeholder="Jalan, nomor rumah, RT/RW, desa/kelurahan..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div>
                      <label className="block swiss-label mb-1">Patokan Rumah / Link Google Maps</label>
                      <input
                        type="text"
                        value={locationLandmark}
                        onChange={(e) => setLocationLandmark(e.target.value)}
                        placeholder="cth: Sebelah masjid hijau / https://maps.app.goo.gl/..."
                        className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block swiss-label mb-1">Nama Pendamping di Rumah *</label>
                        <input
                          type="text"
                          required
                          value={companionName}
                          onChange={(e) => setCompanionName(e.target.value)}
                          placeholder="Nama anggota keluarga"
                          className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                        />
                      </div>
                      <div>
                        <label className="block swiss-label mb-1">No. HP Pendamping *</label>
                        <input
                          type="tel"
                          required
                          value={companionPhone}
                          onChange={(e) => setCompanionPhone(e.target.value)}
                          placeholder="0812xxxx"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={isEmergencyCleared}
                        onChange={(e) => setIsEmergencyCleared(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
                      />
                      <span>
                        Saya memastikan pasien <strong>TIDAK</strong> dalam kondisi gawat darurat IGD saat ini.
                      </span>
                    </label>

                    <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
                      />
                      <span>
                        Saya menyetujui tindakan keperawatan/terapi dilakukan di rumah dengan pendamping keluarga, menjaga keamanan lingkungan rumah untuk nakes, dan hanya memberikan PIN 4-digit saat nakes sudah tiba secara fisik.
                      </span>
                    </label>
                  </div>
                  );
                })()}

                <div>
                  <label className="block swiss-label mb-1">Riwayat Alergi Obat / Makanan & Obat Rutin</label>
                  <input
                    type="text"
                    value={allergiesInfo}
                    onChange={(e) => setAllergiesInfo(e.target.value)}
                    placeholder="cth: Alergi Amoksisilin / Tidak ada alergi (wajib jujur demi keselamatan)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="block swiss-label mb-1">Keluhan Utama / Kebutuhan Layanan *</label>
                  <textarea
                    required
                    rows={3}
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="Jelaskan keluhan atau tindakan yang dibutuhkan..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>

                {(() => {
                  const activeSvc = (selectedProvider.services || []).find((s) => s.id === selectedServiceId);
                  const previewFee = calculateClientBookingFee({
                    servicePrice: Number(activeSvc?.price) || 0,
                    homecareFee: Number(selectedProvider.homecare_fee) || 0,
                    bookingType: bookingMode,
                    config: bookingFeeConfig
                  });
                  if (previewFee.waived) return null;
                  return (
                    <div className="p-3.5 bg-amber-50/70 border border-amber-300 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase tracking-wider text-slate-700">
                          Estimasi Tarif di Klinik (Dibayar ke Klinik)
                        </span>
                        <span className="font-mono font-bold text-slate-900 swiss-tabular">
                          {previewFee.clinicPayable > 0 ? formatRupiah(previewFee.clinicPayable) : 'Sesuai Tindakan'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/80">
                        <span className="font-bold uppercase tracking-wider text-amber-900">
                          Biaya Reservasi Platform ({previewFee.feeRate > 0 ? `${previewFee.feeRate}%` : 'Flat'})
                        </span>
                        <span className="font-mono font-extrabold text-emerald-800 swiss-tabular">
                          {formatRupiah(previewFee.feeAmount)}
                        </span>
                      </div>
                      <p className="text-[11px] text-amber-900/90 leading-relaxed pt-1">
                        Biaya reservasi platform dibayar di aplikasi agar booking diteruskan ke antrean klinik (dikembalikan jika ditolak klinik). Tarif tindakan dibayar penuh langsung di klinik.
                      </p>
                    </div>
                  );
                })()}

                <div className="p-3 bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                  <strong className="uppercase tracking-wider text-slate-800 block mb-0.5">
                    Hak & Kewajiban Pasien
                  </strong>
                  Anda berhak atas transparansi tarif, informasi STR/SIP nakes, dan resume medis; serta wajib memberikan keterangan keluhan/alergi secara jujur, menepati jadwal, dan menyelesaikan tagihan sesuai rincian.
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs uppercase tracking-[0.08em] flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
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
