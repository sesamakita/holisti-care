import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Receipt,
  ClipboardList,
  Settings2,
  Plus,
  Stethoscope,
  CheckCircle2,
  Truck,
  Trash2,
  Loader2,
  ShieldCheck,
  X,
  RefreshCw,
  Printer
} from 'lucide-react';
import {
  apiGetMyProvider,
  apiUpdateMyProvider,
  apiUpsertService,
  apiDeleteService,
  apiGetProviderBookings,
  apiAddWalkinBooking,
  apiUpdateBookingStatus,
  apiGetProviderInvoices,
  apiCreateInvoice,
  apiMarkInvoicePaid
} from '../services/api';
import {
  PROVIDER_KINDS,
  BOOKING_STATUS_META,
  formatRupiah,
  isHomecareKind
} from '../utils/holisticareHelpers';

export default function ProviderDashboard({ auth, onStartCopilotFromBooking }) {
  const [subTab, setSubTab] = useState('bookings');
  const [provider, setProvider] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');

  // Walk-in Modal
  const [isWalkinOpen, setIsWalkinOpen] = useState(false);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [walkinComplaint, setWalkinComplaint] = useState('');
  const [walkinServiceId, setWalkinServiceId] = useState('');

  // Service Form
  const [svcTitle, setSvcTitle] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('30');
  const [svcDesc, setSvcDesc] = useState('');

  // Invoice Modal
  const [invoiceBooking, setInvoiceBooking] = useState(null);
  const [invItemTitle, setInvItemTitle] = useState('');
  const [invItemPrice, setInvItemPrice] = useState('');
  const [invMethod, setInvMethod] = useState('cash');
  const [invPaidNow, setInvPaidNow] = useState(true);

  // Profile Form
  const [profileForm, setProfileForm] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [provRes, bookList, invList] = await Promise.all([
        apiGetMyProvider(),
        apiGetProviderBookings({ status: statusFilter }),
        apiGetProviderInvoices()
      ]);
      setProvider(provRes.provider);
      setServices(provRes.services || []);
      setProfileForm(provRes.provider);
      setBookings(bookList);
      setInvoices(invList);
      if (provRes.services?.[0]) {
        setWalkinServiceId(provRes.services[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const roleIsHomecare = auth?.profile?.role === 'homecare' || isHomecareKind(provider?.provider_kind);

  const handleStatusChange = async (bookingId, nextStatus) => {
    try {
      await apiUpdateBookingStatus(bookingId, { status: nextStatus });
      showToast('Status kunjungan berhasil diperbarui.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddWalkin = async (e) => {
    e.preventDefault();
    try {
      await apiAddWalkinBooking({
        patient_name: walkinName,
        patient_phone: walkinPhone,
        chief_complaint: walkinComplaint,
        service_id: walkinServiceId || null
      });
      setIsWalkinOpen(false);
      setWalkinName('');
      setWalkinPhone('');
      setWalkinComplaint('');
      showToast('Pasien walk-in ditambahkan ke antrean.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    try {
      await apiUpsertService({
        title: svcTitle,
        price: Number(svcPrice) || 0,
        duration_minutes: Number(svcDuration) || 30,
        description: svcDesc,
        service_mode: roleIsHomecare ? 'homecare' : 'clinic'
      });
      setSvcTitle('');
      setSvcPrice('');
      setSvcDesc('');
      showToast('Layanan berhasil ditambahkan.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteService = async (id) => {
    if (!window.confirm('Hapus layanan ini?')) return;
    try {
      await apiDeleteService(id);
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const openInvoiceModal = (booking) => {
    setInvoiceBooking(booking);
    setInvItemTitle(booking.services?.title || 'Konsultasi & Tindakan Medis');
    setInvItemPrice(String(booking.services?.price || 100000));
    setInvMethod('cash');
    setInvPaidNow(true);
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      await apiCreateInvoice({
        booking_id: invoiceBooking.id,
        patient_user_id: invoiceBooking.patient_user_id,
        patient_name: invoiceBooking.patient_name,
        items: [{ title: invItemTitle, price: Number(invItemPrice) || 0, qty: 1 }],
        payment_method: invMethod,
        payment_status: invPaidNow ? 'paid' : 'unpaid'
      });
      setInvoiceBooking(null);
      showToast('Invoice berhasil dibuat.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleMarkPaid = async (invId) => {
    try {
      await apiMarkInvoicePaid(invId, 'cash');
      showToast('Invoice ditandai Lunas.');
      loadAll();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiUpdateMyProvider(profileForm);
      setProvider(res.provider);
      setProfileForm(res.provider);
      showToast('Profil praktek & kredensial berhasil disimpan.');
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  if (loading && !provider) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
        <span className="text-sm font-medium">Memuat dashboard praktek HolistiCare...</span>
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 pb-24 md:pb-10 min-w-0">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Summary Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">{provider?.name || 'Praktek Saya'}</h1>
            {provider?.verification_status === 'verified' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                STR/SIP Terverifikasi
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {provider?.specialty} • {provider?.district}, {provider?.city}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!roleIsHomecare && (
            <button
              onClick={() => setIsWalkinOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Antrean Walk-In</span>
            </button>
          )}
          <button
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'bookings', label: roleIsHomecare ? 'Permintaan Homecare' : 'Antrean & Jadwal', icon: Users },
          { id: 'invoices', label: 'Billing & Invoice', icon: Receipt },
          { id: 'services', label: 'Layanan & Tarif', icon: ClipboardList },
          { id: 'profile', label: 'Profil & STR/SIP', icon: Settings2 }
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BOOKINGS & QUEUE */}
      {subTab === 'bookings' && (
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'pending', 'accepted', 'on_the_way', 'in_progress', 'completed'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? 'Semua Status' : BOOKING_STATUS_META[st]?.label}
              </button>
            ))}
          </div>

          {bookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500">
              Belum ada data antrean atau permintaan kunjungan pada filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {bookings.map((b) => {
                const stMeta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.pending;
                const hasInv = b.invoices && b.invoices.length > 0;

                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.badge}`}>
                            {stMeta.label}
                          </span>
                          {b.queue_number && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-800">
                              {b.queue_number}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">
                            {b.scheduled_date} • {b.scheduled_time}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1">{b.patient_name}</h3>
                        <p className="text-xs text-slate-500">
                          {b.patient_phone || 'Tanpa No. HP'} {b.services ? `• ${b.services.title}` : ''}
                        </p>
                      </div>
                    </div>

                    {b.patient_address && (
                      <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                        <span className="font-semibold">Alamat:</span> {b.patient_address}
                      </p>
                    )}

                    <p className="text-xs text-slate-700">
                      <span className="font-semibold">Keluhan:</span> {b.chief_complaint}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {b.status === 'pending' && (
                        <button
                          onClick={() => handleStatusChange(b.id, 'accepted')}
                          className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Terima
                        </button>
                      )}
                      {roleIsHomecare && b.status === 'accepted' && (
                        <button
                          onClick={() => handleStatusChange(b.id, 'on_the_way')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Berangkat</span>
                        </button>
                      )}
                      {['accepted', 'on_the_way', 'in_progress'].includes(b.status) && (
                        <button
                          onClick={() => {
                            if (b.status !== 'in_progress') handleStatusChange(b.id, 'in_progress');
                            onStartCopilotFromBooking(b);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Periksa (AI Co-Pilot)</span>
                        </button>
                      )}
                      {b.status === 'in_progress' && (
                        <button
                          onClick={() => handleStatusChange(b.id, 'completed')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </button>
                      )}
                      {!hasInv && b.status !== 'cancelled' && (
                        <button
                          onClick={() => openInvoiceModal(b)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Buat Invoice</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INVOICES */}
      {subTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Daftar Tagihan & Pembayaran</h2>
            <span className="text-xs text-slate-500">{invoices.length} transaksi</span>
          </div>
          {invoices.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada invoice. Buat invoice langsung dari kartu antrean/kunjungan pasien.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <div key={inv.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{inv.invoice_number}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        inv.payment_status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        {inv.payment_status === 'paid' ? `Lunas (${inv.payment_method})` : 'Belum Bayar'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-800 mt-0.5">{inv.patient_name}</p>
                    <p className="text-xs text-slate-500">
                      {(inv.items || []).map((i) => i.title).join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-extrabold text-slate-900">{formatRupiah(inv.total_amount)}</span>
                    {inv.payment_status !== 'paid' && (
                      <button
                        onClick={() => handleMarkPaid(inv.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Tandai Lunas
                      </button>
                    )}
                    <button
                      onClick={() => window.print()}
                      title="Cetak"
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SERVICES */}
      {subTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleAddService} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-900">Tambah Layanan & Tarif</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Layanan *</label>
              <input
                type="text"
                required
                value={svcTitle}
                onChange={(e) => setSvcTitle(e.target.value)}
                placeholder={roleIsHomecare ? 'cth: Perawatan Luka Diabetes' : 'cth: Konsultasi Dokter Umum'}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tarif (Rp) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  placeholder="150000"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Durasi (Menit)</label>
                <input
                  type="number"
                  min={10}
                  value={svcDuration}
                  onChange={(e) => setSvcDuration(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi Singkat</label>
              <textarea
                rows={2}
                value={svcDesc}
                onChange={(e) => setSvcDesc(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              Simpan Layanan
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {services.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                Belum ada layanan terdaftar. Tambahkan layanan agar tampil di direktori publik HolistiCare.
              </div>
            ) : (
              services.map((s) => (
                <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{s.title}</h3>
                    <p className="text-xs text-slate-500">{s.description || `${s.duration_minutes} menit • ${s.service_mode}`}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-extrabold text-emerald-700">{formatRupiah(s.price)}</span>
                    <button
                      onClick={() => handleDeleteService(s.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PROFILE */}
      {subTab === 'profile' && profileForm && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 max-w-3xl">
          <h2 className="text-sm font-bold text-slate-900">Profil Praktek & Verifikasi STR / SIP</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Klinik / Nakes *</label>
              <input
                type="text"
                required
                value={profileForm.name || ''}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
              <select
                value={profileForm.provider_kind || 'clinic'}
                onChange={(e) => setProfileForm({ ...profileForm, provider_kind: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
              >
                {PROVIDER_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Spesialisasi</label>
              <input
                type="text"
                value={profileForm.specialty || ''}
                onChange={(e) => setProfileForm({ ...profileForm, specialty: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kota / Kabupaten *</label>
              <input
                type="text"
                required
                value={profileForm.city || ''}
                onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan *</label>
              <input
                type="text"
                required
                value={profileForm.district || ''}
                onChange={(e) => setProfileForm({ ...profileForm, district: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">No. HP / WhatsApp</label>
              <input
                type="text"
                value={profileForm.phone || ''}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor STR</label>
              <input
                type="text"
                value={profileForm.str_number || ''}
                onChange={(e) => setProfileForm({ ...profileForm, str_number: e.target.value })}
                placeholder="Isi untuk badge terverifikasi"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor SIP / SIPP / SIPB</label>
              <input
                type="text"
                value={profileForm.sip_number || ''}
                onChange={(e) => setProfileForm({ ...profileForm, sip_number: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap Praktek</label>
            <input
              type="text"
              value={profileForm.address || ''}
              onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bio / Deskripsi Layanan</label>
            <textarea
              rows={3}
              value={profileForm.bio || ''}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Simpan Profil Praktek</span>
          </button>
        </form>
      )}

      {/* Walk-In Modal */}
      {isWalkinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Tambah Antrean Walk-In</h3>
              <button onClick={() => setIsWalkinOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddWalkin} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pasien *</label>
                <input
                  type="text"
                  required
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">No. HP</label>
                <input
                  type="text"
                  value={walkinPhone}
                  onChange={(e) => setWalkinPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              {services.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Layanan</label>
                  <select
                    value={walkinServiceId}
                    onChange={(e) => setWalkinServiceId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>{s.title} ({formatRupiah(s.price)})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keluhan Utama *</label>
                <textarea
                  rows={2}
                  required
                  value={walkinComplaint}
                  onChange={(e) => setWalkinComplaint(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Masukkan ke Antrean
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {invoiceBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Buat Invoice — {invoiceBooking.patient_name}</h3>
              <button onClick={() => setInvoiceBooking(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Item Layanan / Tindakan *</label>
                <input
                  type="text"
                  required
                  value={invItemTitle}
                  onChange={(e) => setInvItemTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={invItemPrice}
                  onChange={(e) => setInvItemPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran</label>
                <select
                  value={invMethod}
                  onChange={(e) => setInvMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                >
                  <option value="cash">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invPaidNow}
                  onChange={(e) => setInvPaidNow(e.target.checked)}
                />
                <span>Langsung tandai Lunas</span>
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Terbitkan Invoice
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
