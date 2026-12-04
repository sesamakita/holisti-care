export const PROVIDER_KINDS = [
  { value: 'clinic', label: 'Klinik Dokter / Umum', group: 'clinics' },
  { value: 'therapy', label: 'Klinik Terapi & Holistik', group: 'clinics' },
  { value: 'home_practice', label: 'Praktek Dokter Rumahan', group: 'clinics' },
  { value: 'nurse_homecare', label: 'Perawat Homecare Lokal', group: 'homecare' },
  { value: 'midwife_homecare', label: 'Bidan Homecare Lokal', group: 'homecare' }
];

export const PROVIDER_KIND_MAP = Object.fromEntries(
  PROVIDER_KINDS.map((k) => [k.value, k])
);

export const BOOKING_STATUS_META = {
  awaiting_payment: { label: 'Menunggu Pembayaran', badge: 'bg-violet-100 text-violet-800 border-violet-300' },
  pending: { label: 'Menunggu Konfirmasi', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  accepted: { label: 'Diterima / Terjadwal', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  on_the_way: { label: 'Nakes Dalam Perjalanan', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  in_progress: { label: 'Sedang Ditangani', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  completed: { label: 'Selesai', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', badge: 'bg-rose-100 text-rose-700 border-rose-200' },
  no_show: { label: 'Tidak Hadir (No-Show)', badge: 'bg-orange-100 text-orange-800 border-orange-300' }
};

export function calculateClientBookingFee({
  servicePrice = 0,
  homecareFee = 0,
  bookingType = 'clinic_appointment',
  config = null
}) {
  const cfg = config || {
    enabled: true,
    fee_percent: 5,
    min_fee_idr: 2500,
    max_fee_idr: 25000,
    flat_fallback_idr: 5000,
    charge_homecare_transport: true
  };
  const svcPrice = Math.max(0, Number(servicePrice) || 0);
  const visitFee = bookingType === 'homecare_visit' ? Math.max(0, Number(homecareFee) || 0) : 0;

  if (bookingType === 'clinic_walkin' || !cfg.enabled) {
    return {
      waived: true,
      feeAmount: 0,
      feeRate: 0,
      clinicPayable: svcPrice + visitFee,
      basisAmount: svcPrice + visitFee
    };
  }

  const basisAmount = svcPrice + (cfg.charge_homecare_transport !== false ? visitFee : 0);
  const feePercent = Math.max(0, Number(cfg.fee_percent) || 0);
  const minFee = Math.max(0, Number(cfg.min_fee_idr) || 0);
  const maxFee = Math.max(0, Number(cfg.max_fee_idr) || 0);
  const fallback = Math.max(0, Number(cfg.flat_fallback_idr) || 0);

  let feeAmount = basisAmount <= 0 ? fallback : Math.round((basisAmount * feePercent) / 100);
  if (minFee > 0 && feeAmount < minFee) feeAmount = minFee;
  if (maxFee > 0 && feeAmount > maxFee) feeAmount = maxFee;

  return {
    waived: feeAmount <= 0,
    feeAmount,
    feeRate: basisAmount > 0 ? feePercent : 0,
    clinicPayable: svcPrice + visitFee,
    basisAmount
  };
}

export function formatRupiah(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(num);
}

export function isHomecareKind(kind) {
  return kind === 'nurse_homecare' || kind === 'midwife_homecare';
}

export function formatRegencyDisplay(city, fallbackDistrict = '') {
  const raw = (city || fallbackDistrict || '').trim();
  if (!raw) return '-';
  return raw.replace(/^(kabupaten|kab\.?)\s+/i, '').trim();
}

export function formatClinicalText(value, fallback = '-') {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((v) => formatClinicalText(v, '')).filter(Boolean).join(', ') || fallback;
  if (typeof value === 'object') {
    if (value.diagnosisKerja) return String(value.diagnosisKerja);
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${formatClinicalText(v, '')}`)
      .filter(Boolean)
      .join(' • ') || fallback;
  }
  return String(value);
}

export const CREDENTIAL_ASSIST_TYPES = [
  {
    value: 'sipt_stpt',
    label: 'Pendampingan SIPT / STPT (Terapis & Penyehat Tradisional)',
    desc: 'Pendampingan pengurusan Surat Terdaftar Penyehat Tradisional / SIPT ke PTSP & Dinkes berdasarkan sertifikat pelatihan resmi.'
  },
  {
    value: 'sip_nakes',
    label: 'Pendampingan SIP / SIPP / SIPB (Dokter, Perawat, Bidan)',
    desc: 'Pendampingan pemberkasan Surat Izin Praktik melalui OSS RBA, SatuSehat SDMK, dan Dinkes setempat.'
  },
  {
    value: 'str_seumur_hidup',
    label: 'Pendampingan STR Seumur Hidup (SatuSehat SDMK / KKI / KTKI)',
    desc: 'Bantuan registrasi/pembaruan STR seumur hidup bagi lulusan pendidikan kesehatan atau pemilik STR lama.'
  },
  {
    value: 'nib_izin_klinik',
    label: 'Pendampingan NIB & Perizinan Klinik (OSS RBA)',
    desc: 'Pendampingan NIB KBLI kesehatan dan pemenuhan standar operasional klinik di sistem OSS.'
  }
];

export const CREDENTIAL_ASSIST_STATUS_META = {
  review: { label: 'Review Kelayakan', badge: 'bg-amber-50 text-amber-800 border-amber-300' },
  awaiting_payment: { label: 'Menunggu Pembayaran', badge: 'bg-violet-50 text-violet-800 border-violet-300' },
  in_progress: { label: 'Sedang Diproses Instansi', badge: 'bg-sky-50 text-sky-800 border-sky-300' },
  completed: { label: 'Terbit & Selesai', badge: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  rejected: { label: 'Ditolak / Tidak Memenuhi Syarat', badge: 'bg-rose-50 text-rose-800 border-rose-300' },
  cancelled: { label: 'Dibatalkan', badge: 'bg-slate-100 text-slate-600 border-slate-300' }
};
