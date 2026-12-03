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
  pending: { label: 'Menunggu Konfirmasi', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  accepted: { label: 'Diterima / Terjadwal', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  on_the_way: { label: 'Nakes Dalam Perjalanan', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  in_progress: { label: 'Sedang Ditangani', badge: 'bg-teal-100 text-teal-800 border-teal-200' },
  completed: { label: 'Selesai', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'Dibatalkan', badge: 'bg-rose-100 text-rose-700 border-rose-200' },
  no_show: { label: 'Tidak Hadir (No-Show)', badge: 'bg-orange-100 text-orange-800 border-orange-300' }
};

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
