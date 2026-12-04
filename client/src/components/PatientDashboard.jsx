import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  Receipt,
  XCircle,
  Loader2,
  CheckCircle2,
  Phone,
  FileText,
  Printer,
  Star,
  User,
  ShieldCheck,
  AlertTriangle,
  CalendarClock,
  X,
  Flag,
  QrCode,
  CreditCard,
  Wallet
} from 'lucide-react';
import {
  apiGetMyBookings,
  apiGetBookingPayment,
  apiConfirmBookingPayment,
  apiCancelBooking,
  apiRescheduleBooking,
  apiReviewBooking,
  apiUpdateMe,
  apiCreateReport,
  apiGetMyWallet
} from '../services/api';
import { BOOKING_STATUS_META, PROVIDER_KIND_MAP, formatRupiah } from '../utils/holisticareHelpers';
import RegionSelector from './RegionSelector';
import { useUiDialog } from './UiDialogProvider';
import WalletSection from './WalletSection';
import QrisDanaPaymentPanel from './QrisDanaPaymentPanel';

export default function PatientDashboard({ auth, onProfileUpdated, onRefreshNotifications }) {
  const { uiAlert } = useUiDialog();
  const [subTab, setSubTab] = useState('bookings'); // 'bookings' | 'wallet' | 'profile'
  const [bookings, setBookings] = useState([]);
  const [walletBalance, setWalletBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [reportCategory, setReportCategory] = useState('Keluhan Layanan / Tarif');
  const [reportDesc, setReportDesc] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [toast, setToast] = useState(null);

  // Modals: cancel, reschedule, review, invoice receipt, medical summary
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingModal, setSubmittingModal] = useState(false);

  const [printingInvoiceBooking, setPrintingInvoiceBooking] = useState(null);
  const [printingSummaryBooking, setPrintingSummaryBooking] = useState(null);
  const [paymentModal, setPaymentModal] = useState(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [checkingPaymentStatus, setCheckingPaymentStatus] = useState(false);

  // Profil & Data Kesehatan Pasien
  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    province: '',
    city: '',
    district: '',
    village: '',
    address: '',
    allergies: '',
    chronic_conditions: '',
    emergency_contact: ''
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    if (auth?.profile) {
      setProfileForm({
        full_name: auth.profile.full_name || '',
        phone: auth.profile.phone || '',
        province: auth.profile.province || '',
        city: auth.profile.city || '',
        district: auth.profile.district || '',
        village: auth.profile.village || '',
        address: auth.profile.address || '',
        allergies: auth.profile.allergies || '',
        chronic_conditions: auth.profile.chronic_conditions || '',
        emergency_contact: auth.profile.emergency_contact || ''
      });
    }
  }, [auth?.profile]);

  useEffect(() => {
    if (printingInvoiceBooking || printingSummaryBooking) {
      document.body.classList.add('printing-receipt');
    } else {
      document.body.classList.remove('printing-receipt');
    }
    return () => document.body.classList.remove('printing-receipt');
  }, [printingInvoiceBooking, printingSummaryBooking]);

  const loadWalletBalance = useCallback(async () => {
    try {
      const res = await apiGetMyWallet();
      if (res?.wallet) {
        setWalletBalance(Number(res.wallet.balance_idr || 0));
      }
    } catch {
      // non-blocking
    }
  }, []);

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
    loadWalletBalance();
  }, [loadBookings, loadWalletBalance]);

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setSubmittingModal(true);
    try {
      await apiCancelBooking(cancelTarget.id, cancelReason.trim() || 'Dibatalkan oleh pasien');
      setCancelTarget(null);
      setCancelReason('');
      showToast('Booking berhasil dibatalkan.');
      loadBookings();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingModal(false);
    }
  };

  const openBookingPaymentModal = async (booking) => {
    setPaymentLoading(true);
    setPaymentModal({
      booking,
      transaction: booking.payment_transaction || null,
      config: null,
      walletBalanceIdr: walletBalance ?? 0
    });
    try {
      const res = await apiGetBookingPayment(booking.id);
      const nextBal = Number(res.wallet_balance_idr ?? walletBalance ?? 0);
      setWalletBalance(nextBal);
      setPaymentModal({
        booking: res.booking || booking,
        transaction: res.payment_transaction || null,
        config: res.booking_fee_config || null,
        walletBalanceIdr: nextBal
      });
    } catch (err) {
      uiAlert(err.message);
      setPaymentModal(null);
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleConfirmModalPayment = async (channel = 'qris') => {
    if (!paymentModal?.booking) return;
    setConfirmingPayment(true);
    try {
      const res = await apiConfirmBookingPayment(paymentModal.booking.id, channel);
      if (res?.wallet_balance_after !== undefined && res?.wallet_balance_after !== null) {
        setWalletBalance(Number(res.wallet_balance_after));
      } else {
        loadWalletBalance();
      }
      setPaymentModal(null);
      showToast(
        channel === 'wallet'
          ? 'Biaya reservasi lunas via Saldo LayananSehat! Booking diteruskan ke klinik.'
          : 'Biaya reservasi lunas! Booking Anda diteruskan ke klinik.'
      );
      loadBookings();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setConfirmingPayment(false);
    }
  };

  const handleCheckModalPaymentStatus = async (silent = false) => {
    if (!paymentModal?.booking?.id) return;
    if (!silent) setCheckingPaymentStatus(true);
    try {
      const res = await apiGetBookingPayment(paymentModal.booking.id);
      const nextBal = Number(res.wallet_balance_idr ?? walletBalance ?? 0);
      setWalletBalance(nextBal);
      if (res.booking && res.booking.status !== 'awaiting_payment') {
        setPaymentModal(null);
        showToast('Pembayaran QRIS / DANA terdeteksi lunas! Booking diteruskan ke klinik.');
        loadBookings();
        if (onRefreshNotifications) onRefreshNotifications();
      } else {
        setPaymentModal((prev) =>
          prev
            ? {
                ...prev,
                booking: res.booking || prev.booking,
                transaction: res.payment_transaction || prev.transaction,
                config: res.booking_fee_config || prev.config,
                walletBalanceIdr: nextBal
              }
            : null
        );
        if (!silent) {
          uiAlert('Pembayaran belum masuk. Pastikan nominal transfer tepat hingga 3 digit kode unik.');
        }
      }
    } catch (err) {
      if (!silent) uiAlert(err.message);
    } finally {
      if (!silent) setCheckingPaymentStatus(false);
    }
  };

  const handleConfirmReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setSubmittingModal(true);
    try {
      await apiRescheduleBooking(rescheduleTarget.id, {
        scheduled_date: rescheduleDate,
        scheduled_time: rescheduleTime
      });
      setRescheduleTarget(null);
      showToast('Permintaan jadwal ulang dikirim ke penyedia layanan.');
      loadBookings();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleConfirmReview = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingModal(true);
    try {
      await apiReviewBooking(reviewTarget.id, {
        rating: reviewRating,
        review: reviewText
      });
      setReviewTarget(null);
      setReviewText('');
      showToast('Terima kasih atas ulasan layanan Anda.');
      loadBookings();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiUpdateMe(profileForm);
      if (onProfileUpdated && res.profile) {
        onProfileUpdated(res.profile);
      }
      showToast('Profil & riwayat alergi kesehatan disimpan.');
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const unpaidInvoicesCount = bookings.filter((b) => b.invoices?.[0]?.payment_status === 'unpaid').length;

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-5 pb-24 md:pb-12 min-w-0">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-slate-900 border border-slate-700 text-white text-xs font-bold uppercase tracking-wider px-4 py-3 shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-slate-300 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="swiss-label text-emerald-700">Portal Pasien</p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Layanan, Resume Medis & Profil Saya
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pantau antrean klinik, PIN homecare, resume pemeriksaan, rincian kwitansi, dan data alergi Anda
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

      {/* Sub-navigation Swiss Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-300 bg-slate-300 gap-px">
        <button
          type="button"
          onClick={() => setSubTab('bookings')}
          className={`flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
            subTab === 'bookings' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Booking & Resume ({bookings.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('wallet')}
          className={`flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
            subTab === 'wallet' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Saldo ({walletBalance !== null ? formatRupiah(walletBalance) : '...'})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('profile')}
          className={`flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] ${
            subTab === 'profile' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Profil & Alergi Saya</span>
        </button>
      </div>

      {subTab === 'wallet' && (
        <WalletSection
          roleHint="patient"
          onWalletUpdated={(w) => setWalletBalance(Number(w?.balance_idr || 0))}
        />
      )}

      {subTab === 'bookings' && (
        <>
          {unpaidInvoicesCount > 0 && (
            <div className="p-3.5 bg-amber-50 border border-amber-400 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Anda memiliki <strong>{unpaidInvoicesCount} tagihan berstatus Belum Bayar</strong>. Klik <strong>Rincian & Cetak</strong> pada kartu booking terkait untuk detail pembayaran.
                </span>
              </span>
            </div>
          )}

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
                const summary = b.patient_summary;
                const providerPhoneClean = (b.providers?.phone || '').replace(/[^0-9+]/g, '');

                return (
                  <div key={b.id} className="bg-white p-5 space-y-4 min-w-0">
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
                          {b.providers?.verification_status === 'verified' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300">
                              <ShieldCheck className="w-3 h-3" />
                              STR/SIP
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
                        {(b.providers?.str_number || b.providers?.sip_number) && (
                          <p className="text-[11px] font-mono text-slate-500">
                            {b.providers.str_number ? `STR: ${b.providers.str_number}` : ''}
                            {b.providers.str_number && b.providers.sip_number ? ' • ' : ''}
                            {b.providers.sip_number ? `SIP: ${b.providers.sip_number}` : ''}
                          </p>
                        )}
                        {b.services && (
                          <p className="text-xs font-bold text-emerald-700">
                            {b.services.title} • <span className="font-mono swiss-tabular">{formatRupiah(b.services.price)}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {b.status === 'awaiting_payment' && (
                          <button
                            type="button"
                            onClick={() => openBookingPaymentModal(b)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer min-h-[40px]"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Bayar Fee ({formatRupiah(b.platform_fee_amount)})</span>
                          </button>
                        )}
                        {['pending', 'accepted'].includes(b.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleTarget(b);
                              setRescheduleDate(b.scheduled_date);
                              setRescheduleTime(b.scheduled_time || '09:00');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-800 bg-white hover:bg-slate-900 hover:text-white border border-slate-300 cursor-pointer min-h-[40px]"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Jadwal Ulang</span>
                          </button>
                        )}
                        {['awaiting_payment', 'pending', 'accepted'].includes(b.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTarget(b);
                              setCancelReason('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-rose-700 bg-rose-50 hover:bg-rose-700 hover:text-white border border-rose-300 cursor-pointer min-h-[40px]"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Batalkan</span>
                          </button>
                        )}
                      </div>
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
                        <span className="truncate" title={b.booking_type === 'homecare_visit' ? b.patient_address : (b.providers?.address || `${b.providers?.district}, ${b.providers?.city}`)}>
                          {b.booking_type === 'homecare_visit'
                            ? b.patient_address || '-'
                            : (b.providers?.address || `${b.providers?.district || ''}, ${b.providers?.city || ''}`)}
                        </span>
                      </div>
                    </div>

                    {Number(b.platform_fee_amount) > 0 && b.platform_fee_status && b.platform_fee_status !== 'waived' && (
                      <div
                        className={`px-3 py-2 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          b.platform_fee_status === 'paid'
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : b.platform_fee_status === 'refunded'
                              ? 'bg-sky-50 border-sky-200 text-sky-900'
                              : 'bg-violet-50 border-violet-300 text-violet-900'
                        }`}
                      >
                        <span>
                          <strong>Biaya Reservasi Platform ({b.platform_fee_rate || 5}%):</strong>{' '}
                          <span className="font-mono font-bold">{formatRupiah(b.platform_fee_amount)}</span>
                          {b.payment_transaction?.order_code ? ` • ${b.payment_transaction.order_code}` : ''}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border bg-white">
                          {b.platform_fee_status === 'paid'
                            ? 'Lunas'
                            : b.platform_fee_status === 'refunded'
                              ? 'Dikembalikan (Refund)'
                              : 'Menunggu Pembayaran'}
                        </span>
                      </div>
                    )}

                    {b.providers?.phone && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 text-xs">
                        <span className="text-slate-600">
                          Kontak Penyedia: <strong className="font-mono text-slate-900">{b.providers.phone}</strong>
                        </span>
                        <a
                          href={`tel:${providerPhoneClean}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-[11px] font-bold uppercase tracking-wider text-slate-800"
                        >
                          <Phone className="w-3 h-3" />
                          <span>Hubungi</span>
                        </a>
                      </div>
                    )}

                    <div className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                      <p>
                        <span className="font-bold uppercase tracking-wider text-slate-500 mr-1.5">Keluhan:</span>
                        {b.chief_complaint}
                      </p>
                      {b.allergies_info && (
                        <p>
                          <span className="font-bold uppercase tracking-wider text-rose-700 mr-1.5">Alergi / Obat Rutin Dilaporkan:</span>
                          {b.allergies_info}
                        </p>
                      )}
                    </div>

                    {b.booking_type === 'homecare_visit' && (b.checkin_pin || b.homecare_fee > 0) && (
                      <div className="p-3 bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-3">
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
                        {b.checkin_pin && b.status !== 'cancelled' && b.status !== 'completed' && (
                          <p className="text-[11px] text-emerald-900">
                            Jaga kerahasiaan PIN: berikan hanya saat perawat/bidan/dokter sudah tiba secara fisik di rumah Anda.
                          </p>
                        )}
                      </div>
                    )}

                    {b.status === 'cancelled' && b.rejection_reason && (
                      <div className="p-2.5 bg-rose-50 border border-rose-300 text-xs text-rose-800">
                        <strong className="uppercase tracking-wider mr-1">Alasan Pembatalan / Penolakan:</strong>
                        {b.rejection_reason}
                      </div>
                    )}

                    {b.notes && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 text-xs text-slate-800">
                        <strong className="uppercase tracking-wider text-slate-600 mr-1">Catatan Nakes:</strong>
                        {b.notes}
                      </div>
                    )}

                    {b.provider_reply && (
                      <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950">
                        <strong className="uppercase tracking-wider text-emerald-800 mr-1">Balasan Penyedia Jasa:</strong>
                        {b.provider_reply}
                      </div>
                    )}

                    {/* Resume Medis + Invoice + Ulasan Action Row */}
                    {(summary || inv || b.status === 'completed') && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          {summary && (
                            <button
                              type="button"
                              onClick={() => setPrintingSummaryBooking(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Lihat Resume Medis</span>
                            </button>
                          )}

                          {inv && (
                            <button
                              type="button"
                              onClick={() => setPrintingInvoiceBooking(b)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-900 hover:text-white border border-slate-300 text-slate-800 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>Rincian & Cetak ({formatRupiah(inv.total_amount)})</span>
                            </button>
                          )}

                          {b.status === 'completed' && !b.patient_rating && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewTarget(b);
                                setReviewRating(5);
                                setReviewText('');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-600 hover:text-white border border-amber-300 text-amber-900 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                            >
                              <Star className="w-3.5 h-3.5" />
                              <span>Beri Ulasan</span>
                            </button>
                          )}

                          {b.patient_rating && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              <span>{b.patient_rating}/5</span>
                              {b.patient_review && (
                                <span className="font-normal text-slate-600 ml-1">"{b.patient_review}"</span>
                              )}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setReportTarget(b);
                              setReportCategory('Keluhan Layanan / Tarif');
                              setReportDesc('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-600 hover:text-rose-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Laporkan</span>
                          </button>
                        </div>

                        {inv && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border ${
                              inv.payment_status === 'paid'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {inv.payment_status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                            {inv.payment_status === 'paid' ? `Lunas (${inv.payment_method})` : 'Belum Bayar'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: PROFIL & DATA ALERGI KESEHATAN PASIEN */}
      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4">
          <div className="pb-2 border-b border-slate-200">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
              Profil Pasien, Alamat Rumah & Data Alergi Medis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Data ini memudahkan pengisian otomatis saat booking klinik/homecare serta membantu tenaga kesehatan menjaga keselamatan obat.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block swiss-label mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-300"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">No. HP / WhatsApp *</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
              />
            </div>
          </div>

          <RegionSelector
            province={profileForm.province}
            city={profileForm.city}
            district={profileForm.district}
            village={profileForm.village}
            onChange={(reg) =>
              setProfileForm({
                ...profileForm,
                province: reg.province,
                city: reg.city,
                district: reg.district,
                village: reg.village
              })
            }
          />

          <div>
            <label className="block swiss-label mb-1">Alamat Rumah Default (Untuk Homecare)</label>
            <textarea
              rows={2}
              value={profileForm.address}
              onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
              placeholder="Jalan, nomor rumah, RT/RW..."
              className="w-full px-3 py-2.5 text-sm border border-slate-300"
            />
          </div>

          <div className="p-4 bg-rose-50/50 border border-rose-200 space-y-3">
            <p className="swiss-label text-rose-800">Informasi Klinis Penting (Kewajiban Informasi Pasien)</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block swiss-label mb-1">Riwayat Alergi Obat / Makanan</label>
                <input
                  type="text"
                  value={profileForm.allergies}
                  onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
                  placeholder="cth: Amoksisilin, sulfa, udang (atau Tidak ada)"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">Kondisi Kronis / Obat Rutin</label>
                <input
                  type="text"
                  value={profileForm.chronic_conditions}
                  onChange={(e) => setProfileForm({ ...profileForm, chronic_conditions: e.target.value })}
                  placeholder="cth: Hipertensi (Amlodipin 5mg), Diabetes"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block swiss-label mb-1">Kontak Darurat Keluarga (Nama & No. HP)</label>
              <input
                type="text"
                value={profileForm.emergency_contact}
                onChange={(e) => setProfileForm({ ...profileForm, emergency_contact: e.target.value })}
                placeholder="cth: Budi Santoso (Suami) - 0812xxxxxxxx"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px]"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Simpan Profil & Data Kesehatan</span>
          </button>
        </form>
      )}

      {/* Modal: Batalkan Booking dengan Alasan */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Batalkan Jadwal Kunjungan
              </h3>
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmCancel} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Pembatalan untuk <strong>{cancelTarget.providers?.name}</strong> ({cancelTarget.scheduled_date} • {cancelTarget.scheduled_time} WIB).
              </p>
              <div>
                <label className="block swiss-label mb-1">Alasan Pembatalan *</label>
                <textarea
                  required
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="cth: Ada keperluan mendadak / kondisi membaik / ganti jadwal."
                  className="w-full px-3 py-2.5 text-sm border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="px-5 py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px]"
                >
                  {submittingModal && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Konfirmasi Batal</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Jadwal Ulang (Reschedule) */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Ajukan Jadwal Ulang
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReschedule} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Jadwal baru akan dikirim ke <strong>{rescheduleTarget.providers?.name}</strong> untuk dikonfirmasi ulang.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Tanggal Baru *</label>
                  <input
                    type="date"
                    required
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Jam Baru *</label>
                  <input
                    type="time"
                    required
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px]"
                >
                  {submittingModal && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Jadwal Baru</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Ulasan Layanan */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Ulasan Pelayanan
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReview} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Bagikan pengalaman Anda di <strong>{reviewTarget.providers?.name}</strong>.
              </p>
              <div>
                <label className="block swiss-label mb-2">Rating Kepuasan *</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setReviewRating(num)}
                      className={`px-3 py-2 border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        reviewRating >= num
                          ? 'bg-amber-50 border-amber-400 text-amber-900'
                          : 'bg-white border-slate-300 text-slate-400'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${reviewRating >= num ? 'fill-amber-500 text-amber-500' : ''}`} />
                      <span>{num}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block swiss-label mb-1">Komentar / Masukan</label>
                <textarea
                  rows={3}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="cth: Penjelasan dokter ramah, ruang tunggu bersih, nakes tepat waktu."
                  className="w-full px-3 py-2.5 text-sm border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px]"
                >
                  {submittingModal && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Kirim Ulasan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Rincian & Cetak Kwitansi Pasien */}
      {printingInvoiceBooking && printingInvoiceBooking.invoices?.[0] && (() => {
        const inv = printingInvoiceBooking.invoices[0];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
            <div
              id="holisticare-print-receipt"
              className="bg-white w-full max-w-md border border-slate-900 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-start justify-between border-b border-slate-300 pb-3">
                <div>
                  <p className="swiss-label text-emerald-700">LayananSehat • Kwitansi Resmi</p>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {printingInvoiceBooking.providers?.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {printingInvoiceBooking.providers?.address || `${printingInvoiceBooking.providers?.district}, ${printingInvoiceBooking.providers?.city}`}
                  </p>
                </div>
                <button
                  onClick={() => setPrintingInvoiceBooking(null)}
                  className="no-print-in-receipt w-8 h-8 flex items-center justify-center border border-slate-300 bg-white text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="text-xs space-y-1 font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-500">NO. INVOICE</span>
                  <span className="font-bold text-slate-900">{inv.invoice_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">PASIEN</span>
                  <span className="font-bold text-slate-900">{printingInvoiceBooking.patient_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">STATUS</span>
                  <span className="font-bold uppercase">
                    {inv.payment_status === 'paid' ? `LUNAS (${inv.payment_method})` : 'BELUM BAYAR'}
                  </span>
                </div>
              </div>

              <div className="border-y border-slate-300 py-2.5 space-y-1.5 text-xs">
                {(inv.items || []).map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <span>
                      {item.title} {item.qty > 1 ? `×${item.qty}` : ''}
                    </span>
                    <span className="font-mono font-bold swiss-tabular">
                      {formatRupiah((Number(item.price) || 0) * (Number(item.qty) || 1))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-sm font-extrabold">
                <span>TOTAL TAGIHAN</span>
                <span className="font-mono swiss-tabular">{formatRupiah(inv.total_amount)}</span>
              </div>

              <div className="no-print-in-receipt pt-2 flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Kwitansi</span>
                </button>
                <button
                  onClick={() => setPrintingInvoiceBooking(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Resume Pemeriksaan Medis Pasien (Read-Only) */}
      {printingSummaryBooking && printingSummaryBooking.patient_summary && (() => {
        const s = printingSummaryBooking.patient_summary;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
            <div
              id="holisticare-print-receipt"
              className="bg-white w-full max-w-lg border border-slate-900 p-6 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between border-b border-slate-300 pb-3">
                <div>
                  <p className="swiss-label text-emerald-700">Resume Pemeriksaan Pasien</p>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {printingSummaryBooking.providers?.name}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500">
                    {printingSummaryBooking.scheduled_date} • {printingSummaryBooking.patient_name}
                    {s.isLocked ? ' • TERVERIFIKASI' : ''}
                  </p>
                </div>
                <button
                  onClick={() => setPrintingSummaryBooking(null)}
                  className="no-print-in-receipt w-8 h-8 flex items-center justify-center border border-slate-300 bg-white text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-800 leading-relaxed">
                <div className="p-3 bg-slate-50 border border-slate-200">
                  <span className="swiss-label block text-slate-600 mb-1">Ringkasan Kondisi</span>
                  <p>{s.ringkasan}</p>
                </div>

                {s.anjuranRumah && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200">
                    <span className="swiss-label block text-emerald-800 mb-1">Anjuran Perawatan di Rumah</span>
                    <p>{s.anjuranRumah}</p>
                  </div>
                )}

                {s.tandaWaspada && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900">
                    <span className="swiss-label block text-rose-800 mb-1">Tanda Waspada (Segera ke IGD / Hubungi Dokter Bila Muncul)</span>
                    <p>{s.tandaWaspada}</p>
                  </div>
                )}
              </div>

              <div className="no-print-in-receipt pt-2 flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak Resume</span>
                </button>
                <button
                  onClick={() => setPrintingSummaryBooking(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Laporkan Masalah ke Admin Platform
              </h3>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="w-8 h-8 flex items-center justify-center border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmittingReport(true);
                try {
                  await apiCreateReport({
                    target_provider_id: reportTarget.provider_id,
                    booking_id: reportTarget.id,
                    category: reportCategory,
                    description: reportDesc
                  });
                  setReportTarget(null);
                  setReportDesc('');
                  showToast('Pengaduan Anda telah dikirim ke Admin Platform LayananSehat.');
                } catch (err) {
                  uiAlert(err.message);
                } finally {
                  setSubmittingReport(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <p className="text-xs text-slate-600">
                Mitra terkait: <strong>{reportTarget.providers?.name}</strong> ({reportTarget.scheduled_date})
              </p>
              <div>
                <label className="block swiss-label mb-1">Kategori Pengaduan</label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                >
                  <option value="Keluhan Layanan / Tarif">Keluhan Layanan / Tarif Tidak Sesuai</option>
                  <option value="Dugaan Kredensial / Etik">Dugaan Masalah Etik / Kredensial</option>
                  <option value="Pembatalan Sepihak / Tidak Datang">Pembatalan Sepihak / Nakes Tidak Datang</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block swiss-label mb-1">Uraian Kejadian *</label>
                <textarea
                  required
                  rows={3}
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  placeholder="Jelaskan kronologi masalah agar Admin Platform dapat menindaklanjuti..."
                  className="w-full px-3 py-2 text-sm border border-slate-300"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReport}
                className="w-full py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {submittingReport ? 'Mengirim...' : 'Kirim Pengaduan'}
              </button>
            </form>
          </div>
        </div>
      )}

      {paymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Pembayaran Biaya Reservasi Platform
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="w-8 h-8 flex items-center justify-center border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {paymentLoading ? (
                <div className="py-10 flex flex-col items-center gap-2 text-slate-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                  <span className="text-xs font-bold uppercase tracking-wider">Menyiapkan Checkout...</span>
                </div>
              ) : (
                <>
                  <div className="p-3.5 bg-violet-50 border border-violet-300 space-y-1">
                    <span className="swiss-label text-violet-800 block">
                      {paymentModal.booking?.providers?.name || 'Klinik / Nakes'}
                    </span>
                    <div className="text-lg font-extrabold font-mono text-slate-900">
                      {formatRupiah(paymentModal.transaction?.amount_idr || paymentModal.booking?.platform_fee_amount)}
                    </div>
                    {paymentModal.transaction?.order_code && (
                      <p className="text-[11px] font-mono text-slate-600">
                        Kode: <strong>{paymentModal.transaction.order_code}</strong> • Gateway:{' '}
                        {paymentModal.transaction.gateway_name}
                      </p>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {paymentModal.config?.payment_instructions ||
                      'Selesaikan pembayaran biaya layanan platform agar antrean Anda langsung aktif di klinik.'}
                  </p>

                  {(() => {
                    const walletFeeAmount = Number(
                      paymentModal.booking?.platform_fee_amount ||
                        paymentModal.transaction?.base_amount_idr ||
                        paymentModal.transaction?.amount_idr ||
                        0
                    );
                    const bal = Number(paymentModal.walletBalanceIdr ?? walletBalance ?? 0);
                    const canPayWallet = walletFeeAmount > 0 && bal >= walletFeeAmount;
                    return (
                      <div className="p-3 bg-slate-50 border border-slate-300 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Saldo LayananSehat ({formatRupiah(walletFeeAmount)})</span>
                          </span>
                          <span className="font-mono font-extrabold text-emerald-800">
                            {formatRupiah(bal)}
                          </span>
                        </div>
                        {canPayWallet ? (
                          <button
                            type="button"
                            disabled={confirmingPayment}
                            onClick={() => handleConfirmModalPayment('wallet')}
                            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {confirmingPayment && <Loader2 className="w-4 h-4 animate-spin" />}
                            <Wallet className="w-4 h-4" />
                            <span>Bayar 1-Klik Pakai Saldo LayananSehat</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>Saldo belum cukup ({formatRupiah(bal)} &lt; {formatRupiah(walletFeeAmount)}).</span>
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentModal(null);
                                setSubTab('wallet');
                              }}
                              className="font-bold text-emerald-700 hover:underline cursor-pointer shrink-0"
                            >
                              Top-Up Saldo →
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {paymentModal.transaction?.gateway_qr_string && paymentModal.transaction?.gateway_name !== 'qris_listener' && (
                    <div className="p-2.5 bg-slate-50 border border-dashed border-slate-400 font-mono text-[11px] text-slate-700 break-all">
                      REF QRIS: {paymentModal.transaction.gateway_qr_string}
                    </div>
                  )}

                  {paymentModal.transaction?.gateway_name === 'qris_listener' ? (
                    <QrisDanaPaymentPanel
                      transaction={paymentModal.transaction}
                      config={paymentModal.config || {}}
                      onCheckStatus={handleCheckModalPaymentStatus}
                      checkingStatus={checkingPaymentStatus}
                    />
                  ) : paymentModal.transaction?.gateway_payment_url ? (
                    <a
                      href={paymentModal.transaction.gateway_payment_url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Bayar di {paymentModal.transaction.gateway_name}</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={confirmingPayment}
                      onClick={() => handleConfirmModalPayment('qris')}
                      className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {confirmingPayment && <Loader2 className="w-4 h-4 animate-spin" />}
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Konfirmasi / Simulasi Bayar Lunas (Pra-Gateway)</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
