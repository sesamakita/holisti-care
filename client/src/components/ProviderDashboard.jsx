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
  Printer,
  Pencil,
  UserPlus,
  Search,
  Volume2,
  Monitor,
  MapPin,
  Home,
  Ban,
  KeyRound,
  ImagePlus,
  Star,
  CalendarClock,
  MessageSquare,
  Power,
  AlertTriangle,
  UserX,
  Download,
  History,
  Maximize2,
  Minimize2,
  Package,
  PauseCircle,
  PlayCircle,
  CalendarPlus,
  BarChart3,
  Coins,
  Flag,
  Ticket,
  FileCheck2,
  Wallet
} from 'lucide-react';
import ProviderVisual from './ProviderVisual';
import WalletSection from './WalletSection';
import {
  apiGetMyProvider,
  apiUpdateMyProvider,
  apiUpsertService,
  apiDeleteService,
  apiGetProviderBookings,
  apiAddWalkinBooking,
  apiUpdateBookingStatus,
  apiCallBookingPatient,
  apiReplyBookingReview,
  apiGetProviderInvoices,
  apiCreateInvoice,
  apiMarkInvoicePaid,
  apiGetPatients,
  apiGetPatientDetail,
  apiSavePatient,
  apiDeletePatient,
  apiGetMyCredits,
  apiCreateCreditOrder,
  apiRedeemCreditVoucher,
  apiGetMyCredentialRequests,
  apiCreateCredentialRequest,
  apiCancelCredentialRequest,
  apiCreateReport,
  apiGetMyWallet
} from '../services/api';
import {
  PROVIDER_KINDS,
  BOOKING_STATUS_META,
  CREDENTIAL_ASSIST_TYPES,
  CREDENTIAL_ASSIST_STATUS_META,
  formatRupiah,
  isHomecareKind
} from '../utils/holisticareHelpers';
import RegionSelector from './RegionSelector';
import { useUiDialog } from './UiDialogProvider';

const getJakartaDateStr = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());

function downloadCsvFile(filename, headers, rows) {
  const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function speakQueueCall(booking) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const queueText = booking.queue_number ? `Nomor antrean ${booking.queue_number.split('').join(' ')}, ` : '';
    const msg = new SpeechSynthesisUtterance(
      `${queueText}atas nama ${booking.patient_name}, silakan menuju ruang pemeriksaan.`
    );
    msg.lang = 'id-ID';
    msg.rate = 0.95;
    window.speechSynthesis.speak(msg);
  } catch {
    // Abaikan jika SpeechSynthesis tidak tersedia
  }
}

const SERVICE_MODE_META = {
  clinic: { label: 'Klinik Saja', badge: 'bg-slate-100 text-slate-700 border-slate-300' },
  both: { label: 'Klinik + Homecare', badge: 'bg-teal-50 text-teal-800 border-teal-300' },
  homecare: { label: 'Homecare Saja', badge: 'bg-indigo-50 text-indigo-800 border-indigo-300' }
};

const EMPTY_PATIENT_FORM = {
  id: null,
  no_rm: '',
  name: '',
  gender: 'L',
  age: '',
  phone: '',
  address: '',
  occupation: '',
  allergies: '',
  chronic_conditions: ''
};

export default function ProviderDashboard({
  auth,
  onStartCopilotFromBooking,
  pendingInvoiceBookingId,
  onClearPendingInvoiceBooking
}) {
  const { uiAlert, uiConfirm } = useUiDialog();
  const [subTab, setSubTab] = useState('bookings');
  const [provider, setProvider] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('today');
  const [calledBookingId, setCalledBookingId] = useState(null);
  const [waitingRoomOpen, setWaitingRoomOpen] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(true);
  const [waitingFullscreen, setWaitingFullscreen] = useState(false);
  const [actionModal, setActionModal] = useState(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  // Walk-in & Kontrol Ulang (Follow-up) Modal
  const [isWalkinOpen, setIsWalkinOpen] = useState(false);
  const [walkinMode, setWalkinMode] = useState('clinic_walkin');
  const [walkinPatientId, setWalkinPatientId] = useState('');
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [walkinComplaint, setWalkinComplaint] = useState('');
  const [walkinServiceId, setWalkinServiceId] = useState('');
  const [walkinDate, setWalkinDate] = useState(() => getJakartaDateStr());
  const [walkinTime, setWalkinTime] = useState('09:00');

  // Patients Tab State
  const [patientSearch, setPatientSearch] = useState('');
  const [patientModalOpen, setPatientModalOpen] = useState(false);
  const [patientForm, setPatientForm] = useState(EMPTY_PATIENT_FORM);
  const [savingPatient, setSavingPatient] = useState(false);
  const [patientHistoryModal, setPatientHistoryModal] = useState(null);
  const [loadingPatientHistory, setLoadingPatientHistory] = useState(false);

  // Service Form & Katalog Obat/Herbal/BHP
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [svcTitle, setSvcTitle] = useState('');
  const [svcPrice, setSvcPrice] = useState('');
  const [svcDuration, setSvcDuration] = useState('30');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcMode, setSvcMode] = useState('');
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState('Obat');
  const [catPrice, setCatPrice] = useState('');
  const [catUnit, setCatUnit] = useState('Pcs / Paket');
  const [catStock, setCatStock] = useState('');
  const [savingCatalog, setSavingCatalog] = useState(false);

  // Billing Filter & Multi-Item Invoice Modal & Print Preview
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [invoiceBooking, setInvoiceBooking] = useState(null);
  const [invItems, setInvItems] = useState([{ title: '', price: '', qty: 1 }]);
  const [invDiscount, setInvDiscount] = useState('');
  const [invMethod, setInvMethod] = useState('cash');
  const [invPaidNow, setInvPaidNow] = useState(true);
  const [payMethodMap, setPayMethodMap] = useState({});
  const [printingInvoice, setPrintingInvoice] = useState(null);

  // Profile Form, Reviews, AI Credits & Reports
  const [profileForm, setProfileForm] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  const [reviewReplies, setReviewReplies] = useState({});
  const [replyingReviewId, setReplyingReviewId] = useState(null);
  const [creditInfo, setCreditInfo] = useState(null);
  const [walletBalance, setWalletBalance] = useState(null);
  const [selectedCreditPkg, setSelectedCreditPkg] = useState('starter');
  const [customCreditsQty, setCustomCreditsQty] = useState('50');
  const [creditPayMethod, setCreditPayMethod] = useState('transfer');
  const [creditProofNote, setCreditProofNote] = useState('');
  const [submittingCreditOrder, setSubmittingCreditOrder] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [redeemingVoucher, setRedeemingVoucher] = useState(false);
  const [credentialRequests, setCredentialRequests] = useState([]);
  const [assistFormOpen, setAssistFormOpen] = useState(false);
  const [assistType, setAssistType] = useState('sipt_stpt');
  const [assistName, setAssistName] = useState('');
  const [assistPhone, setAssistPhone] = useState('');
  const [assistProfession, setAssistProfession] = useState('');
  const [assistCity, setAssistCity] = useState('');
  const [assistHasCert, setAssistHasCert] = useState(false);
  const [assistHasKtp, setAssistHasKtp] = useState(false);
  const [assistNotes, setAssistNotes] = useState('');
  const [submittingAssist, setSubmittingAssist] = useState(false);
  const [reportModal, setReportModal] = useState(null);
  const [reportCategory, setReportCategory] = useState('Pasien Bermasalah / No-Show Berulang');
  const [reportDesc, setReportDesc] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const openInvoiceModal = useCallback((booking) => {
    setInvoiceBooking(booking);
    const items = [
      {
        title: booking.services?.title || 'Konsultasi & Tindakan Medis',
        price: String(booking.services?.price || 100000),
        qty: 1
      }
    ];
    if (booking.booking_type === 'homecare_visit' && Number(booking.homecare_fee) > 0) {
      items.push({
        title: 'Biaya Kunjungan Homecare / Transport',
        price: String(booking.homecare_fee),
        qty: 1
      });
    }
    setInvItems(items);
    setInvDiscount('');
    setInvMethod('cash');
    setInvPaidNow(true);
  }, []);

  const openStandaloneInvoiceModal = () => {
    setInvoiceBooking({
      id: null,
      isStandalone: true,
      patient_user_id: null,
      patient_name: ''
    });
    setInvItems([{ title: '', price: '', qty: 1 }]);
    setInvDiscount('');
    setInvMethod('cash');
    setInvPaidNow(true);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [provRes, bookList, invList, patList, credRes, assistRes, walletRes] = await Promise.all([
        apiGetMyProvider(),
        apiGetProviderBookings({ status: statusFilter }),
        apiGetProviderInvoices(),
        apiGetPatients().catch(() => []),
        apiGetMyCredits().catch(() => null),
        apiGetMyCredentialRequests().catch(() => ({ requests: [] })),
        apiGetMyWallet().catch(() => null)
      ]);
      setProvider(provRes.provider);
      setServices(provRes.services || []);
      setProfileForm(provRes.provider);
      setBookings(bookList);
      setInvoices(invList);
      setPatients(patList || []);
      if (credRes) setCreditInfo(credRes);
      if (walletRes?.wallet) setWalletBalance(Number(walletRes.wallet.balance_idr || 0));
      setCredentialRequests(assistRes?.requests || []);
      if (provRes.provider) {
        setAssistName((prev) => prev || provRes.provider.name || '');
        setAssistPhone((prev) => prev || provRes.provider.phone || '');
        setAssistProfession((prev) => prev || provRes.provider.specialty || '');
        setAssistCity((prev) => prev || [provRes.provider.district, provRes.provider.city].filter(Boolean).join(', '));
      }
      if (provRes.services?.[0] && !walkinServiceId) {
        setWalkinServiceId(provRes.services[0].id);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, walkinServiceId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!pendingInvoiceBookingId || bookings.length === 0) return;
    const target = bookings.find((b) => b.id === pendingInvoiceBookingId);
    if (target) {
      setSubTab('bookings');
      setDateFilter('all');
      openInvoiceModal(target);
      if (onClearPendingInvoiceBooking) onClearPendingInvoiceBooking();
    }
  }, [pendingInvoiceBookingId, bookings, openInvoiceModal, onClearPendingInvoiceBooking]);

  useEffect(() => {
    if (printingInvoice) {
      document.body.classList.add('printing-receipt');
    } else {
      document.body.classList.remove('printing-receipt');
    }
    return () => document.body.classList.remove('printing-receipt');
  }, [printingInvoice]);

  const roleIsHomecare = auth?.profile?.role === 'homecare' || isHomecareKind(provider?.provider_kind);

  const handleStatusChange = async (bookingOrId, nextStatus, extraPayload = {}) => {
    const booking =
      typeof bookingOrId === 'object'
        ? bookingOrId
        : bookings.find((item) => item.id === bookingOrId);
    const bookingId = booking?.id || bookingOrId;

    if (nextStatus === 'cancelled' && !extraPayload.rejection_reason) {
      setActionModal({
        type: 'reject',
        booking,
        nextStatus: 'cancelled',
        reason: '',
        pin: '',
        notes: ''
      });
      return;
    }

    if (
      nextStatus === 'in_progress' &&
      booking?.booking_type === 'homecare_visit' &&
      booking?.checkin_pin &&
      extraPayload.checkin_pin === undefined
    ) {
      setActionModal({
        type: 'checkin',
        booking,
        nextStatus: 'in_progress',
        reason: '',
        pin: '',
        notes: ''
      });
      return;
    }

    if (
      nextStatus === 'completed' &&
      !booking?.consultation_session_id &&
      !booking?.notes?.trim() &&
      extraPayload.notes === undefined
    ) {
      setActionModal({
        type: 'complete',
        booking,
        nextStatus: 'completed',
        reason: '',
        pin: '',
        notes: booking?.notes || '',
        scheduled_date: booking?.scheduled_date || todayDateStr,
        scheduled_time: booking?.scheduled_time || '09:00'
      });
      return;
    }

    if (nextStatus === 'no_show' && extraPayload.notes === undefined) {
      setActionModal({
        type: 'noshow',
        booking,
        nextStatus: 'no_show',
        reason: '',
        pin: '',
        notes: 'Pasien tidak hadir / tidak dapat dihubungi di lokasi pada jadwal yang disepakati.',
        scheduled_date: booking?.scheduled_date || todayDateStr,
        scheduled_time: booking?.scheduled_time || '09:00'
      });
      return;
    }

    try {
      await apiUpdateBookingStatus(bookingId, { status: nextStatus, ...extraPayload });
      showToast('Status kunjungan diperbarui.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleCallPatient = async (booking) => {
    if (!booking) return;
    setCalledBookingId(booking.id);
    if (speechEnabled) speakQueueCall(booking);
    showToast(`Memanggil antrean ${booking.queue_number || booking.patient_name}.`);
    try {
      await apiCallBookingPatient(booking.id);
    } catch {
      // Non-blocking: waiting room highlight remains active
    }
  };

  const handleActionModalSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    setSubmittingAction(true);
    try {
      const payload = {};
      if (actionModal.type === 'reject') {
        if (!actionModal.reason.trim()) {
          uiAlert('Alasan penolakan/pembatalan wajib diisi.');
          setSubmittingAction(false);
          return;
        }
        payload.rejection_reason = actionModal.reason.trim();
      } else if (actionModal.type === 'checkin') {
        if (!actionModal.pin.trim()) {
          uiAlert('Masukkan 4-digit PIN kedatangan dari pasien.');
          setSubmittingAction(false);
          return;
        }
        payload.checkin_pin = actionModal.pin.trim();
      } else if (actionModal.type === 'complete') {
        if (!actionModal.notes.trim()) {
          uiAlert('Catatan tindakan/edukasi pasien wajib diisi sebelum menyelesaikan kunjungan.');
          setSubmittingAction(false);
          return;
        }
        payload.notes = actionModal.notes.trim();
      } else if (actionModal.type === 'reschedule') {
        if (!actionModal.scheduled_date || !actionModal.scheduled_time) {
          uiAlert('Tanggal dan jam pengganti wajib diisi.');
          setSubmittingAction(false);
          return;
        }
        payload.scheduled_date = actionModal.scheduled_date;
        payload.scheduled_time = actionModal.scheduled_time;
        if (actionModal.notes.trim()) payload.notes = actionModal.notes.trim();
      } else if (actionModal.type === 'noshow') {
        if (actionModal.notes.trim()) payload.notes = actionModal.notes.trim();
      }

      await apiUpdateBookingStatus(actionModal.booking.id, {
        status: actionModal.nextStatus,
        ...payload
      });
      setActionModal(null);
      showToast('Status kunjungan diperbarui.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  const openWalkinForPatient = (patient = null) => {
    setWalkinMode('clinic_walkin');
    setWalkinDate(getJakartaDateStr());
    setWalkinTime('09:00');
    if (patient) {
      setWalkinPatientId(patient.id);
      setWalkinName(patient.name || '');
      setWalkinPhone(patient.phone || '');
    } else {
      setWalkinPatientId('');
      setWalkinName('');
      setWalkinPhone('');
    }
    setWalkinComplaint('');
    setIsWalkinOpen(true);
  };

  const openFollowUpForBooking = (booking) => {
    const nextDate = new Date(Date.now() + 3 * 86400000);
    const nextStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(nextDate);
    setWalkinMode('clinic_appointment');
    setWalkinPatientId(booking.patient_id || '');
    setWalkinName(booking.patient_name || '');
    setWalkinPhone(booking.patient_phone || '');
    setWalkinServiceId(booking.service_id || services[0]?.id || '');
    setWalkinDate(nextStr);
    setWalkinTime((booking.scheduled_time || '09:00').slice(0, 5));
    setWalkinComplaint(`Kontrol ulang: ${booking.chief_complaint || 'Evaluasi pasca tindakan'}`);
    setIsWalkinOpen(true);
  };

  const handleWalkinPatientSelect = (pid) => {
    setWalkinPatientId(pid);
    const found = patients.find((p) => p.id === pid);
    if (found) {
      setWalkinName(found.name || '');
      setWalkinPhone(found.phone || '');
    }
  };

  const handleAddWalkin = async (e) => {
    e.preventDefault();
    try {
      await apiAddWalkinBooking({
        patient_id: walkinPatientId || null,
        patient_name: walkinName,
        patient_phone: walkinPhone,
        chief_complaint: walkinComplaint,
        service_id: walkinServiceId || null,
        booking_type: walkinMode,
        scheduled_date: walkinMode === 'clinic_appointment' ? walkinDate : getJakartaDateStr(),
        scheduled_time: walkinMode === 'clinic_appointment' ? walkinTime : undefined
      });
      setIsWalkinOpen(false);
      setWalkinPatientId('');
      setWalkinName('');
      setWalkinPhone('');
      setWalkinComplaint('');
      showToast(
        walkinMode === 'clinic_appointment'
          ? 'Jadwal kontrol ulang berhasil dibuat.'
          : 'Pasien walk-in ditambahkan ke antrean.'
      );
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleOpenPatientHistory = async (patient) => {
    setPatientHistoryModal({ patient, sessions: [] });
    setLoadingPatientHistory(true);
    try {
      const detail = await apiGetPatientDetail(patient.id);
      setPatientHistoryModal({
        patient: detail || patient,
        sessions: detail?.sessions || []
      });
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setLoadingPatientHistory(false);
    }
  };

  const handleExportPatientsCsv = () => {
    downloadCsvFile(
      `data-pasien-${getJakartaDateStr()}.csv`,
      ['No. RM', 'Nama', 'Gender', 'Umur', 'Pekerjaan', 'No. HP', 'Alamat', 'Alergi', 'Riwayat Kronis'],
      filteredPatients.map((p) => [
        p.no_rm,
        p.name,
        p.gender || '',
        p.age || '',
        p.occupation || '',
        p.phone || '',
        p.address || '',
        p.allergies || '',
        p.chronic_conditions || ''
      ])
    );
    showToast('Data pasien diekspor ke CSV.');
  };

  const openPatientForm = (patient = null) => {
    if (patient) {
      setPatientForm({
        id: patient.id,
        no_rm: patient.no_rm || '',
        name: patient.name || '',
        gender: patient.gender || 'L',
        age: patient.age ? String(patient.age) : '',
        phone: patient.phone || '',
        address: patient.address || '',
        occupation: patient.occupation || '',
        allergies: patient.allergies || '',
        chronic_conditions: patient.chronic_conditions || ''
      });
    } else {
      setPatientForm(EMPTY_PATIENT_FORM);
    }
    setPatientModalOpen(true);
  };

  const handleSavePatientForm = async (e) => {
    e.preventDefault();
    setSavingPatient(true);
    try {
      await apiSavePatient({
        ...(patientForm.id ? { id: patientForm.id, no_rm: patientForm.no_rm } : {}),
        name: patientForm.name.trim(),
        gender: patientForm.gender,
        age: patientForm.age ? parseInt(patientForm.age, 10) : null,
        phone: patientForm.phone.trim() || null,
        address: patientForm.address.trim() || null,
        occupation: patientForm.occupation.trim() || 'Umum',
        allergies: patientForm.allergies.trim() || 'Tidak ada riwayat alergi',
        chronic_conditions: patientForm.chronic_conditions.trim() || 'Tidak ada'
      });
      setPatientModalOpen(false);
      setPatientForm(EMPTY_PATIENT_FORM);
      showToast('Data pasien berhasil disimpan.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingPatient(false);
    }
  };

  const handleDeletePatient = async (patient) => {
    const ok = await uiConfirm({
      title: 'Hapus Data Pasien',
      message: `Yakin ingin menghapus pasien "${patient.name}" (${patient.no_rm})?`,
      confirmText: 'Ya, Hapus',
      danger: true
    });
    if (!ok) return;
    try {
      await apiDeletePatient(patient.id);
      showToast('Data pasien dihapus.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    try {
      await apiUpsertService({
        ...(editingServiceId ? { id: editingServiceId } : {}),
        title: svcTitle,
        price: Number(svcPrice) || 0,
        duration_minutes: Number(svcDuration) || 30,
        description: svcDesc,
        service_mode: svcMode || (roleIsHomecare ? 'homecare' : 'clinic')
      });
      setEditingServiceId(null);
      setSvcTitle('');
      setSvcPrice('');
      setSvcDuration('30');
      setSvcDesc('');
      setSvcMode('');
      showToast(editingServiceId ? 'Layanan berhasil diperbarui.' : 'Layanan berhasil ditambahkan.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleStartEditService = (svc) => {
    setEditingServiceId(svc.id);
    setSvcTitle(svc.title || '');
    setSvcPrice(String(svc.price ?? 0));
    setSvcDuration(String(svc.duration_minutes ?? 30));
    setSvcDesc(svc.description || '');
    setSvcMode(svc.service_mode || (roleIsHomecare ? 'homecare' : 'clinic'));
  };

  const handleCancelEditService = () => {
    setEditingServiceId(null);
    setSvcTitle('');
    setSvcPrice('');
    setSvcDuration('30');
    setSvcDesc('');
    setSvcMode('');
  };

  const handleDeleteService = async (id) => {
    const ok = await uiConfirm({
      title: 'Hapus Layanan',
      message: 'Yakin ingin menghapus layanan ini dari daftar tarif?',
      confirmText: 'Ya, Hapus',
      danger: true
    });
    if (!ok) return;
    try {
      await apiDeleteService(id);
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleToggleServiceActive = async (svc) => {
    try {
      const nextActive = svc.is_active === false;
      await apiUpsertService({
        id: svc.id,
        title: svc.title,
        price: svc.price,
        duration_minutes: svc.duration_minutes,
        description: svc.description,
        service_mode: svc.service_mode,
        is_active: nextActive
      });
      showToast(nextActive ? `Layanan "${svc.title}" diaktifkan.` : `Layanan "${svc.title}" dijeda sementara.`);
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const catalogItems = provider?.schedule_info?.catalog_items || [];

  const handleSaveCatalogItem = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSavingCatalog(true);
    try {
      const nextItem = {
        id: `cat-${Date.now()}`,
        name: catName.trim(),
        category: catKind,
        price: Math.max(0, Number(catPrice) || 0),
        unit: catUnit.trim() || 'Pcs',
        stock: catStock === '' ? null : Math.max(0, parseInt(catStock, 10) || 0)
      };
      const nextCatalog = [nextItem, ...catalogItems];
      const nextSchedule = { ...(provider?.schedule_info || {}), catalog_items: nextCatalog };
      const res = await apiUpdateMyProvider({ schedule_info: nextSchedule });
      setProvider(res.provider);
      setProfileForm(res.provider);
      setCatName('');
      setCatPrice('');
      setCatStock('');
      showToast('Item katalog Obat/Herbal/BHP ditambahkan.');
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingCatalog(false);
    }
  };

  const handleDeleteCatalogItem = async (catId) => {
    const ok = await uiConfirm({
      title: 'Hapus Item Katalog',
      message: 'Yakin ingin menghapus item ini dari katalog obat/herbal/BHP?',
      confirmText: 'Ya, Hapus',
      danger: true
    });
    if (!ok) return;
    try {
      const nextCatalog = catalogItems.filter((c) => c.id !== catId);
      const nextSchedule = { ...(provider?.schedule_info || {}), catalog_items: nextCatalog };
      const res = await apiUpdateMyProvider({ schedule_info: nextSchedule });
      setProvider(res.provider);
      setProfileForm(res.provider);
      showToast('Item katalog dihapus.');
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleAddCatalogItemToInv = (catId) => {
    const item = catalogItems.find((c) => c.id === catId);
    if (!item) return;
    setInvItems((prev) => [...prev, { title: `${item.name} (${item.category})`, price: String(item.price), qty: 1 }]);
  };

  const handleInvItemChange = (index, field, value) => {
    setInvItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleAddServiceToInv = (serviceId) => {
    const svc = services.find((s) => s.id === serviceId);
    if (!svc) return;
    setInvItems((prev) => [...prev, { title: svc.title, price: String(svc.price), qty: 1 }]);
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    if (!invoiceBooking.patient_name || !invoiceBooking.patient_name.trim()) {
      uiAlert('Nama pasien wajib diisi.');
      return;
    }
    const validItems = invItems
      .filter((it) => it.title && it.title.trim() !== '')
      .map((it) => ({
        title: it.title.trim(),
        price: Number(it.price) || 0,
        qty: Math.max(1, parseInt(it.qty, 10) || 1)
      }));

    if (validItems.length === 0) {
      uiAlert('Minimal harus ada 1 item tagihan.');
      return;
    }

    const discountVal = Math.max(0, Number(invDiscount) || 0);
    if (discountVal > 0) {
      validItems.push({
        title: 'Diskon / Potongan Harga',
        price: -discountVal,
        qty: 1
      });
    }

    try {
      await apiCreateInvoice({
        booking_id: invoiceBooking.id || null,
        patient_user_id: invoiceBooking.patient_user_id || null,
        patient_name: invoiceBooking.patient_name.trim(),
        items: validItems,
        payment_method: invMethod,
        payment_status: invPaidNow ? 'paid' : 'unpaid'
      });
      setInvoiceBooking(null);
      showToast('Invoice berhasil diterbitkan.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const handleMarkPaid = async (invId) => {
    const method = payMethodMap[invId] || 'cash';
    try {
      await apiMarkInvoicePaid(invId, method);
      showToast(`Invoice ditandai Lunas (${method.toUpperCase()}).`);
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const saveProviderSettings = async (e, successMessage) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiUpdateMyProvider(profileForm);
      setProvider(res.provider);
      setProfileForm(res.provider);
      showToast(successMessage);
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveProfile = (e) => saveProviderSettings(e, 'Profil praktek & kredensial disimpan.');
  const handleSaveHomecareSettings = (e) =>
    saveProviderSettings(e, 'Aturan & tarif panggilan ke rumah (Homecare) disimpan.');

  const handleImageFileChange = (field, maxW, maxH) => (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      uiAlert('Format file harus PNG, JPG/JPEG, atau WebP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        }
        setProfileForm((prev) => ({ ...prev, [field]: dataUrl }));
      };
      img.onerror = () => uiAlert('Berkas gambar tidak dapat dibaca.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleTogglePracticeActive = async () => {
    if (!provider || togglingActive) return;
    const nextActive = provider.is_active === false;
    setTogglingActive(true);
    try {
      const res = await apiUpdateMyProvider({ is_active: nextActive });
      setProvider(res.provider);
      setProfileForm(res.provider);
      showToast(
        nextActive
          ? 'Praktek dibuka kembali & tampil di direktori publik.'
          : 'Praktek ditutup sementara. Booking baru dinonaktifkan.'
      );
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setTogglingActive(false);
    }
  };

  const openCounterRescheduleModal = (booking) => {
    setActionModal({
      type: 'reschedule',
      booking,
      nextStatus: 'accepted',
      reason: '',
      pin: '',
      notes: '',
      scheduled_date: booking.scheduled_date || getJakartaDateStr(),
      scheduled_time: (booking.scheduled_time || '09:00').slice(0, 5)
    });
  };

  const handleReplyReview = async (e, bookingId) => {
    e.preventDefault();
    const text = (reviewReplies[bookingId] || '').trim();
    if (!text) return;
    setReplyingReviewId(bookingId);
    try {
      await apiReplyBookingReview(bookingId, text);
      showToast('Balasan ulasan berhasil dikirim ke pasien.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setReplyingReviewId(null);
    }
  };

  if (loading && !provider) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-500 gap-2">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-700" />
        <span className="text-xs font-bold uppercase tracking-wider">Memuat Dashboard Praktek...</span>
      </div>
    );
  }

  const paidTotal = invoices
    .filter((i) => i.payment_status === 'paid')
    .reduce((acc, i) => acc + (Number(i.total_amount) || 0), 0);

  const unpaidInvoices = invoices.filter((i) => i.payment_status !== 'paid');
  const unpaidTotal = unpaidInvoices.reduce((acc, i) => acc + (Number(i.total_amount) || 0), 0);

  const todayDateStr = getJakartaDateStr();
  const currentMonthPrefix = todayDateStr.slice(0, 7);
  const thisMonthPaidTotal = invoices
    .filter((i) => i.payment_status === 'paid' && String(i.paid_at || i.created_at || '').startsWith(currentMonthPrefix))
    .reduce((acc, i) => acc + (Number(i.total_amount) || 0), 0);

  const filteredInvoices = invoices.filter((inv) => {
    if (invoiceStatusFilter === 'paid' && inv.payment_status !== 'paid') return false;
    if (invoiceStatusFilter === 'unpaid' && inv.payment_status === 'paid') return false;
    const q = invoiceSearch.trim().toLowerCase();
    if (!q) return true;
    const itemText = (inv.items || []).map((it) => it.title).join(' ').toLowerCase();
    return (
      (inv.invoice_number || '').toLowerCase().includes(q) ||
      (inv.patient_name || '').toLowerCase().includes(q) ||
      itemText.includes(q)
    );
  });

  const handleExportInvoicesCsv = () => {
    downloadCsvFile(
      `laporan-billing-${todayDateStr}.csv`,
      ['No. Invoice', 'Tanggal', 'Pasien', 'Status', 'Metode', 'Total (Rp)', 'Rincian Item'],
      filteredInvoices.map((inv) => [
        inv.invoice_number,
        (inv.created_at || '').slice(0, 10),
        inv.patient_name,
        inv.payment_status === 'paid' ? 'Lunas' : 'Belum Bayar',
        inv.payment_method || '',
        inv.total_amount,
        (inv.items || []).map((i) => `${i.title} x${i.qty || 1}`).join('; ')
      ])
    );
    showToast('Rekap billing diekspor ke CSV.');
  };

  const invSubtotal = invItems.reduce(
    (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, parseInt(it.qty, 10) || 1),
    0
  );
  const invTotalDraft = Math.max(0, invSubtotal - Math.max(0, Number(invDiscount) || 0));

  const filteredPatients = patients.filter((p) => {
    const q = patientSearch.toLowerCase();
    return (
      (p.name || '').toLowerCase().includes(q) ||
      (p.no_rm || '').toLowerCase().includes(q) ||
      (p.phone || '').toLowerCase().includes(q) ||
      (p.occupation || '').toLowerCase().includes(q)
    );
  });

  const displayedBookings =
    dateFilter === 'today' ? bookings.filter((b) => b.scheduled_date === todayDateStr) : bookings;

  const completedCount = bookings.filter((b) => b.status === 'completed').length;
  const closedCount = bookings.filter((b) => ['completed', 'cancelled', 'no_show'].includes(b.status)).length;
  const completionRate = closedCount > 0 ? Math.round((completedCount / closedCount) * 100) : null;
  const serviceFrequency = bookings.reduce((acc, b) => {
    const label = b.services?.title;
    if (label) acc[label] = (acc[label] || 0) + 1;
    return acc;
  }, {});
  const topServiceEntry = Object.entries(serviceFrequency).sort((a, b) => b[1] - a[1])[0] || null;

  const reviewedBookings = bookings.filter((b) => Number(b.patient_rating) > 0);
  const avgRating =
    reviewedBookings.length > 0
      ? (
          reviewedBookings.reduce((sum, b) => sum + Number(b.patient_rating), 0) /
          reviewedBookings.length
        ).toFixed(1)
      : null;

  const creditBalance = creditInfo?.ai_credits ?? provider?.ai_credits ?? 5;
  const creditPricing = creditInfo?.pricing || {
    custom_unit_price: 5000,
    min_custom_credits: 5,
    payment_instructions:
      'Transfer ke rekening platform atau QRIS resmi LayananSehat, lalu cantumkan kode referensi transfer.',
    packages: [
      { id: 'starter', name: 'Starter 20', credits: 20, price: 95000, badge: 'Pemula' },
      { id: 'praktek', name: 'Praktek 50', credits: 50, price: 225000, badge: 'Hemat 10%' },
      { id: 'klinik', name: 'Klinik 150', credits: 150, price: 600000, badge: 'Terlaris • Hemat 20%' }
    ]
  };

  const handleCreateCreditOrder = async (e) => {
    e.preventDefault();
    setSubmittingCreditOrder(true);
    try {
      const res = await apiCreateCreditOrder({
        package_id: selectedCreditPkg,
        custom_credits: selectedCreditPkg === 'custom' ? Number(customCreditsQty) : undefined,
        payment_method: creditPayMethod,
        payment_proof_note: creditPayMethod === 'wallet' ? undefined : creditProofNote
      });
      setCreditProofNote('');
      if (res?.paid_with_wallet) {
        if (res?.result?.wallet_balance_after !== undefined) {
          setWalletBalance(Number(res.result.wallet_balance_after));
        }
        showToast(
          `+${res?.result?.credits_amount || ''} Kredit AI langsung ditambahkan via Saldo LayananSehat!`
        );
      } else {
        showToast('Permintaan top-up kredit AI dikirim. Menunggu persetujuan Admin Platform.');
      }
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingCreditOrder(false);
    }
  };

  const handleRedeemVoucher = async (e) => {
    e.preventDefault();
    const cleaned = voucherCode.trim().toUpperCase();
    if (!cleaned) return;
    setRedeemingVoucher(true);
    try {
      const res = await apiRedeemCreditVoucher(cleaned);
      setVoucherCode('');
      showToast(`Voucher ${res.code} ditukar! +${res.credits_added} Kredit AI ditambahkan.`);
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setRedeemingVoucher(false);
    }
  };

  const CREDENTIAL_ASSIST_AVAILABLE = false;

  const handleCreateCredentialAssist = async (e) => {
    e.preventDefault();
    if (!CREDENTIAL_ASSIST_AVAILABLE) {
      uiAlert('Layanan pendampingan pengurusan STR / SIP / SIPT saat ini belum tersedia.');
      return;
    }
    setSubmittingAssist(true);
    try {
      await apiCreateCredentialRequest({
        request_type: assistType,
        applicant_name: assistName,
        whatsapp_phone: assistPhone,
        profession_label: assistProfession,
        practice_city: assistCity,
        has_education_certificate: assistHasCert,
        has_ktp_and_domicile: assistHasKtp,
        applicant_notes: assistNotes
      });
      setAssistNotes('');
      setAssistHasCert(false);
      setAssistHasKtp(false);
      setAssistFormOpen(false);
      showToast('Pengajuan pendampingan perizinan resmi dikirim ke tim Admin Platform.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    } finally {
      setSubmittingAssist(false);
    }
  };

  const handleCancelCredentialAssist = async (reqItem) => {
    const ok = await uiConfirm({
      title: 'Batalkan Pengajuan Perizinan',
      message: 'Yakin ingin membatalkan pengajuan pendampingan perizinan ini?',
      confirmText: 'Ya, Batalkan',
      danger: true
    });
    if (!ok) return;
    try {
      await apiCancelCredentialRequest(reqItem.id);
      showToast('Pengajuan pendampingan dibatalkan.');
      loadAll();
    } catch (err) {
      uiAlert(err.message);
    }
  };

  const credentialWarnings = [
    { label: 'STR', date: provider?.schedule_info?.str_expiry || provider?.str_expiry },
    { label: 'SIP', date: provider?.schedule_info?.sip_expiry || provider?.sip_expiry }
  ]
    .filter((item) => Boolean(item.date))
    .map((item) => {
      const diffDays = Math.ceil(
        (new Date(`${item.date}T00:00:00Z`).getTime() - new Date(`${todayDateStr}T00:00:00Z`).getTime()) /
          86400000
      );
      return { ...item, diffDays };
    })
    .filter((item) => item.diffDays <= 30);
  const waitingQueue = bookings.filter(
    (b) => b.scheduled_date === todayDateStr && ['accepted', 'in_progress'].includes(b.status)
  );
  const calledBooking =
    waitingQueue.find((b) => b.id === calledBookingId) ||
    waitingQueue.find((b) => b.status === 'in_progress') ||
    waitingQueue[0] ||
    null;

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5 pb-24 md:pb-12 min-w-0">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-slate-900 border border-slate-700 text-white text-xs font-bold uppercase tracking-wider px-4 py-3 shadow-lg">
          {toast}
        </div>
      )}

      {/* Top Practice Header + KPI Swiss Grid */}
      <div className="border border-slate-300 bg-slate-300 gap-px grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 bg-white flex flex-col justify-between">
          <div className="p-5 space-y-2">
            {/* Baris 1: Nama Klinik + Ikon Verifikasi (Kiri) + Badge Homecare (Kanan) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  {provider?.name || 'Praktek Saya'}
                </h1>
                <button
                  type="button"
                  onClick={() => setSubTab('profile')}
                  title={
                    provider?.verification_status === 'verified'
                      ? 'Terverifikasi STR/SIP'
                      : provider?.verification_status === 'rejected'
                        ? 'Verifikasi Ditolak — klik untuk periksa profil'
                        : 'Menunggu Verifikasi — klik untuk kelola STR/SIP'
                  }
                  aria-label={
                    provider?.verification_status === 'verified'
                      ? 'Terverifikasi STR/SIP'
                      : provider?.verification_status === 'rejected'
                        ? 'Verifikasi Ditolak'
                        : 'Menunggu Verifikasi'
                  }
                  className="inline-flex items-center justify-center shrink-0 cursor-pointer focus:outline-none"
                >
                  <ShieldCheck
                    className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
                      provider?.verification_status === 'verified'
                        ? 'text-emerald-600'
                        : provider?.verification_status === 'rejected'
                          ? 'text-rose-500 hover:text-rose-600'
                          : 'text-slate-400 hover:text-slate-600'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                {provider?.schedule_info?.accepts_homecare || roleIsHomecare ? (
                  <button
                    type="button"
                    onClick={() => setSubTab('services')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-300 hover:bg-indigo-100 cursor-pointer"
                    title="Klik untuk atur tarif panggilan ke rumah"
                  >
                    <Home className="w-3 h-3" />
                    <span>
                      Homecare Aktif • Transport{' '}
                      {Number(provider?.homecare_fee) > 0
                        ? formatRupiah(provider.homecare_fee)
                        : 'Rp 0 / Kesepakatan'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSubTab('services')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200 cursor-pointer"
                    title="Klik untuk mengaktifkan layanan & tarif panggilan ke rumah"
                  >
                    <Home className="w-3 h-3" />
                    <span>Klinik Saja (Homecare Nonaktif)</span>
                  </button>
                )}
              </div>
            </div>

            {/* Baris 2: Spesialisasi (Kiri) + Lokasi (Kanan) */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-600">{provider?.specialty}</span>
              <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{[provider?.district, provider?.city].filter(Boolean).join(', ')}</span>
              </span>
            </div>
          </div>

          {/* Baris Bawah: 3 Tombol Aksi Penuh Sebaris */}
          <div className={`grid ${roleIsHomecare ? 'grid-cols-2' : 'grid-cols-3'} bg-slate-300 gap-px border-t border-slate-300`}>
            <button
              type="button"
              disabled={togglingActive}
              onClick={handleTogglePracticeActive}
              className={`flex items-center justify-center gap-1.5 px-3 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] transition-colors ${
                provider?.is_active === false
                  ? 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
              title="Hak mengatur jam buka / tutup praktek sementara"
            >
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{provider?.is_active === false ? 'Praktek Tutup' : 'Praktek Buka'}</span>
            </button>
            {!roleIsHomecare && (
              <button
                type="button"
                onClick={() => openWalkinForPatient(null)}
                className="flex items-center justify-center gap-1.5 px-3 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="truncate">Antrean Walk-In</span>
              </button>
            )}
            <button
              type="button"
              onClick={loadAll}
              className="flex items-center justify-center gap-1.5 px-3 py-3 bg-white hover:bg-slate-900 hover:text-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px] transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-3 bg-slate-300 gap-px">
          <div className="bg-white p-4 flex flex-col justify-between">
            <span className="swiss-label">Antrean</span>
            <span className="text-xl font-extrabold font-mono text-slate-900 swiss-tabular mt-1">
              {bookings.length}
            </span>
          </div>
          <div className="bg-white p-4 flex flex-col justify-between">
            <span className="swiss-label">Pasien</span>
            <span className="text-xl font-extrabold font-mono text-slate-900 swiss-tabular mt-1">
              {patients.length}
            </span>
          </div>
          <div className="bg-white p-4 flex flex-col justify-between">
            <span className="swiss-label">Pendapatan</span>
            <span className="text-sm sm:text-base font-extrabold font-mono text-emerald-700 swiss-tabular mt-1 truncate">
              {formatRupiah(paidTotal)}
            </span>
          </div>
        </div>
      </div>

      {(provider?.is_suspended || provider?.verification_status !== 'verified' || provider?.is_active === false || credentialWarnings.length > 0) && (
        <div className="space-y-2">
          {provider?.verification_status !== 'verified' && !provider?.is_suspended && (
            <div className="p-3 bg-amber-50/70 border border-amber-300 text-xs text-slate-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <FileCheck2 className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Akun Anda belum terverifikasi STR/SIP/SIPT. Layanan pendampingan pengurusan izin resmi (STR / SIP / SIPT) saat ini <strong>belum tersedia</strong>.
                </span>
              </span>
              <span className="px-2.5 py-1 bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold uppercase tracking-wider shrink-0">
                Pendampingan Belum Tersedia
              </span>
            </div>
          )}
          {provider?.is_suspended && (
            <div className="p-3 bg-rose-700 text-white text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Akun praktek disuspend Admin Platform{provider.suspended_reason ? `: ${provider.suspended_reason}` : '.'}
              </span>
            </div>
          )}
          {provider?.verification_status === 'rejected' && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                Verifikasi STR/SIP ditolak Admin{provider.verification_note ? `: ${provider.verification_note}` : '. Perbarui nomor & foto dokumen di Profil.'}
              </span>
              <button
                type="button"
                onClick={() => setSubTab('profile')}
                className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                Perbaiki STR/SIP
              </button>
            </div>
          )}
          {provider?.is_active === false && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                Praktek sedang dalam status Tutup Sementara: tidak tampil di direktori publik & booking baru dinonaktifkan.
              </span>
              <button
                type="button"
                onClick={handleTogglePracticeActive}
                className="px-3 py-1.5 bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                Buka Kembali
              </button>
            </div>
          )}
          {credentialWarnings.map((w) => (
            <div
              key={w.label}
              className="p-3 bg-amber-50 border border-amber-300 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                {w.diffDays < 0
                  ? `Masa berlaku ${w.label} telah lewat (${w.date}). Perbarui kredensial demi kepatuhan layanan.`
                  : `Masa berlaku ${w.label} akan berakhir dalam ${w.diffDays} hari (${w.date}).`}
              </span>
              <button
                type="button"
                onClick={() => setSubTab('profile')}
                className="px-3 py-1.5 bg-white border border-amber-400 text-amber-950 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
              >
                Perbarui di Profil
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sub-navigation Swiss Tabs */}
      <div className="flex flex-wrap border border-slate-300 bg-slate-300 gap-px">
        {[
          { id: 'bookings', label: roleIsHomecare ? 'Permintaan Homecare' : 'Antrean & Jadwal', icon: Users },
          { id: 'patients', label: 'Data Pasien', icon: UserPlus },
          { id: 'invoices', label: 'Billing & Invoice', icon: Receipt },
          { id: 'services', label: 'Layanan & Tarif', icon: ClipboardList },
          { id: 'credits', label: `Kredit AI (${creditBalance})`, icon: Coins },
          { id: 'wallet', label: `Saldo (${walletBalance !== null ? formatRupiah(walletBalance) : '...'})`, icon: Wallet },
          { id: 'reviews', label: `Ulasan (${reviewedBookings.length})`, icon: Star },
          { id: 'profile', label: 'Profil & STR/SIP', icon: Settings2 }
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`flex-1 min-w-[130px] flex items-center justify-center gap-2 px-3 py-3 text-xs font-bold uppercase tracking-[0.05em] transition-colors cursor-pointer min-h-[44px] ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-700 hover:bg-slate-50'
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
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-300 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDateFilter('today')}
                className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider border cursor-pointer min-h-[38px] ${
                  dateFilter === 'today'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Hari Ini ({bookings.filter((b) => b.scheduled_date === todayDateStr).length})
              </button>
              <button
                type="button"
                onClick={() => setDateFilter('all')}
                className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider border cursor-pointer min-h-[38px] ${
                  dateFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Semua Tanggal ({bookings.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSpeechEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[11px] font-bold uppercase tracking-wider border cursor-pointer min-h-[38px] ${
                  speechEnabled
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-white text-slate-500 border-slate-300'
                }`}
                title="Aktifkan/matikan pengumuman suara saat memanggil pasien"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{speechEnabled ? 'Suara Panggil: Aktif' : 'Suara Panggil: Mati'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWaitingRoomOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-700 text-emerald-900 hover:text-white border border-emerald-300 text-[11px] font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Layar Ruang Tunggu ({waitingQueue.length})</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-300 gap-px border border-slate-300 text-xs">
            <div className="bg-white px-4 py-2.5 flex items-center justify-between">
              <span className="swiss-label flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-700" />
                Rasio Selesai
              </span>
              <span className="font-mono font-extrabold text-slate-900">
                {completionRate !== null ? `${completionRate}%` : '-'}
              </span>
            </div>
            <div className="bg-white px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="swiss-label shrink-0">Jasa Terpopuler</span>
              <span className="font-bold text-emerald-800 truncate">
                {topServiceEntry ? `${topServiceEntry[0]} (${topServiceEntry[1]}×)` : '-'}
              </span>
            </div>
            <div className="bg-white px-4 py-2.5 flex items-center justify-between">
              <span className="swiss-label">Pendapatan Bulan Ini</span>
              <span className="font-mono font-extrabold text-emerald-700 swiss-tabular">
                {formatRupiah(thisMonthPaidTotal)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled', 'no_show'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider border cursor-pointer min-h-[38px] ${
                  statusFilter === st
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st === 'all' ? 'Semua Status' : BOOKING_STATUS_META[st]?.label}
              </button>
            ))}
          </div>

          {displayedBookings.length === 0 ? (
            <div className="bg-white border border-slate-300 p-10 text-center text-xs text-slate-500">
              {dateFilter === 'today'
                ? 'Belum ada antrean atau kunjungan terjadwal untuk hari ini. Klik "Semua Tanggal" untuk melihat riwayat.'
                : 'Belum ada data antrean atau permintaan kunjungan pada filter ini.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 bg-slate-300 gap-px border border-slate-300">
              {displayedBookings.map((b) => {
                const stMeta = BOOKING_STATUS_META[b.status] || BOOKING_STATUS_META.pending;
                const hasInv = b.invoices && b.invoices.length > 0;
                const isHomeVisit = b.booking_type === 'homecare_visit';
                const isCalled = calledBookingId === b.id;

                return (
                  <div
                    key={b.id}
                    className={`p-5 space-y-3 min-w-0 ${
                      isCalled ? 'bg-emerald-50/60 ring-2 ring-inset ring-emerald-700' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${stMeta.badge}`}>
                            {stMeta.label}
                          </span>
                          {isHomeVisit && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-300">
                              <Home className="w-3 h-3" />
                              Homecare
                            </span>
                          )}
                          {b.queue_number && (
                            <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-900 text-white">
                              {b.queue_number}
                            </span>
                          )}
                          {b.platform_fee_status === 'paid' && (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300">
                              Reservasi Terbayar
                            </span>
                          )}
                          {isCalled && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-700 text-white">
                              <Volume2 className="w-3 h-3" />
                              Dipanggil
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-500">
                            {b.scheduled_date} • {b.scheduled_time}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 mt-1.5">{b.patient_name}</h3>
                        <p className="text-xs text-slate-500 font-mono">
                          {b.patient_phone || 'Tanpa No. HP'} {b.services ? `• ${b.services.title}` : ''}
                        </p>
                      </div>
                    </div>

                    {b.patient_address && (
                      <div className="text-xs text-slate-700 bg-slate-50 px-3 py-2 border border-slate-200 space-y-1">
                        <p>
                          <span className="font-bold uppercase tracking-wider text-slate-500 mr-1">Alamat:</span>
                          {b.patient_address}
                        </p>
                        {b.location_landmark && (
                          <p className="text-[11px] text-slate-600 flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>Patokan: {b.location_landmark}</span>
                          </p>
                        )}
                        {(b.companion_name || b.companion_phone) && (
                          <p className="text-[11px] text-slate-600">
                            <span className="font-bold text-slate-500">Pendamping:</span>{' '}
                            {b.companion_name || '-'} ({b.companion_phone || '-'})
                          </p>
                        )}
                        {isHomeVisit && Number(b.homecare_fee) > 0 && (
                          <p className="text-[11px] font-mono font-bold text-emerald-800">
                            Biaya Kunjungan: {formatRupiah(b.homecare_fee)}
                          </p>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-slate-700 leading-relaxed">
                      <span className="font-bold uppercase tracking-wider text-slate-500 mr-1">Keluhan:</span>
                      {b.chief_complaint}
                    </p>

                    {b.allergies_info && (
                      <p className="text-xs text-rose-800 bg-rose-50/70 border border-rose-200 px-3 py-1.5">
                        <span className="font-bold uppercase tracking-wider mr-1">Alergi / Obat Rutin:</span>
                        {b.allergies_info}
                      </p>
                    )}

                    {b.notes && (
                      <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2">
                        <span className="font-bold uppercase tracking-wider text-emerald-700 mr-1">Catatan Klinis:</span>
                        {b.notes}
                      </p>
                    )}

                    {b.status === 'cancelled' && b.rejection_reason && (
                      <p className="text-xs text-red-800 bg-red-50 border border-red-200 px-3 py-2">
                        <span className="font-bold uppercase tracking-wider mr-1">Alasan Ditolak/Batal:</span>
                        {b.rejection_reason}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200">
                      {b.status === 'pending' && (
                        <button
                          onClick={() => handleStatusChange(b, 'accepted')}
                          className="px-3 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          Terima
                        </button>
                      )}
                      {['pending', 'accepted'].includes(b.status) && (
                        <>
                          <button
                            onClick={() => openCounterRescheduleModal(b)}
                            className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-slate-900 text-slate-800 hover:text-white border border-slate-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Jadwal Ulang</span>
                          </button>
                          <button
                            onClick={() => handleStatusChange(b, 'cancelled')}
                            className="inline-flex items-center gap-1 px-3 py-2 bg-white hover:bg-red-700 text-red-700 hover:text-white border border-red-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      )}
                      {['accepted', 'on_the_way'].includes(b.status) && (
                        <button
                          onClick={() => handleStatusChange(b, 'no_show')}
                          className="inline-flex items-center gap-1 px-3 py-2 bg-orange-50 hover:bg-orange-700 text-orange-800 hover:text-white border border-orange-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          <span>No-Show</span>
                        </button>
                      )}
                      {(roleIsHomecare || isHomeVisit) && b.status === 'accepted' && (
                        <button
                          onClick={() => handleStatusChange(b, 'on_the_way')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Berangkat</span>
                        </button>
                      )}
                      {isHomeVisit && ['accepted', 'on_the_way'].includes(b.status) && (
                        <button
                          onClick={() => handleStatusChange(b, 'in_progress')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Tiba & Check-In (PIN)</span>
                        </button>
                      )}
                      {!isHomeVisit && ['accepted', 'in_progress'].includes(b.status) && (
                        <button
                          onClick={() => handleCallPatient(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white border border-amber-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Panggil</span>
                        </button>
                      )}
                      {['accepted', 'on_the_way', 'in_progress'].includes(b.status) && (
                        <button
                          onClick={() => {
                            if (!isHomeVisit && b.status !== 'in_progress') {
                              handleStatusChange(b, 'in_progress');
                            }
                            onStartCopilotFromBooking(b);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>Periksa (AI Co-Pilot)</span>
                        </button>
                      )}
                      {b.status === 'in_progress' && (
                        <button
                          onClick={() => handleStatusChange(b, 'completed')}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-teal-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </button>
                      )}
                      {b.status === 'completed' && (
                        <button
                          onClick={() => openFollowUpForBooking(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-700 text-emerald-900 hover:text-white border border-emerald-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Kontrol Ulang</span>
                        </button>
                      )}
                      {!hasInv && b.status !== 'cancelled' && (
                        <button
                          onClick={() => openInvoiceModal(b)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-slate-800 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>Buat Invoice</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReportModal(b);
                          setReportCategory('Pasien Bermasalah / No-Show Berulang');
                          setReportDesc('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-2 bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-700 text-slate-500 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                        title="Laporkan masalah/pasien ke Admin Platform"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MASTER DATA PASIEN */}
      {subTab === 'patients' && (
        <div className="bg-white border border-slate-300">
          <div className="p-4 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                placeholder="Cari nama pasien, No. RM, No. HP, pekerjaan..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {filteredPatients.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportPatientsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[42px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Ekspor CSV</span>
                </button>
              )}
              <button
                onClick={() => openPatientForm(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[42px]"
              >
                <UserPlus className="w-4 h-4" />
                <span>Tambah Pasien Baru</span>
              </button>
            </div>
          </div>

          {filteredPatients.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Belum ada data pasien terdaftar yang sesuai.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredPatients.map((p) => {
                const visitCount = p.consultation_sessions?.[0]?.count || 0;
                return (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{p.name}</span>
                        <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-slate-900 text-white">
                          {p.no_rm}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-slate-100 border border-slate-300 text-slate-700">
                          {visitCount} Kunjungan
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {p.gender === 'P' ? 'Perempuan' : p.gender === 'L' ? 'Laki-laki' : 'Pasien'}
                        {p.age ? `, ${p.age} th` : ''} • {p.occupation || 'Umum'}
                        {p.phone ? ` • ${p.phone}` : ''}
                      </p>
                      {(p.allergies || p.chronic_conditions) && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Alergi: {p.allergies || '-'} • Riwayat: {p.chronic_conditions || '-'}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenPatientHistory(p)}
                        className="inline-flex items-center gap-1 px-3 py-2 bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white border border-slate-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Riwayat ({visitCount})</span>
                      </button>
                      {!roleIsHomecare && (
                        <button
                          onClick={() => openWalkinForPatient(p)}
                          className="px-3 py-2 bg-emerald-50 hover:bg-emerald-700 hover:text-white text-emerald-800 border border-emerald-300 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                        >
                          + Antre Walk-In
                        </button>
                      )}
                      <button
                        onClick={() => openPatientForm(p)}
                        className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white hover:bg-slate-900 hover:text-white text-slate-700 cursor-pointer"
                        title="Edit pasien"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeletePatient(p)}
                        className="w-9 h-9 flex items-center justify-center border border-slate-200 text-slate-400 hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"
                        title="Hapus pasien"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INVOICES */}
      {subTab === 'invoices' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
            <div className="bg-white p-4">
              <span className="swiss-label block">Pendapatan Bulan Ini</span>
              <span className="text-lg font-extrabold font-mono text-emerald-700 swiss-tabular mt-1 block">
                {formatRupiah(thisMonthPaidTotal)}
              </span>
            </div>
            <div className="bg-white p-4">
              <span className="swiss-label block">Piutang Belum Lunas ({unpaidInvoices.length})</span>
              <span className="text-lg font-extrabold font-mono text-amber-700 swiss-tabular mt-1 block">
                {formatRupiah(unpaidTotal)}
              </span>
            </div>
            <div className="bg-white p-4">
              <span className="swiss-label block">Total Terbayar Keseluruhan</span>
              <span className="text-lg font-extrabold font-mono text-slate-900 swiss-tabular mt-1 block">
                {formatRupiah(paidTotal)}
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-300">
            <div className="p-4 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Cari no. invoice, nama pasien, atau item..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `Semua (${invoices.length})` },
                  { id: 'unpaid', label: `Belum Bayar (${unpaidInvoices.length})` },
                  { id: 'paid', label: `Lunas (${invoices.length - unpaidInvoices.length})` }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInvoiceStatusFilter(opt.id)}
                    className={`px-3 py-2 text-[11px] font-bold uppercase tracking-wider border cursor-pointer min-h-[38px] ${
                      invoiceStatusFilter === opt.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                {filteredInvoices.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportInvoicesCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-slate-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Ekspor CSV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={openStandaloneInvoiceModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer min-h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buat Invoice Baru</span>
                </button>
              </div>
            </div>
            {filteredInvoices.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                Belum ada transaksi yang sesuai filter. Klik "Buat Invoice Baru" untuk tagihan langsung atau buat dari kartu antrean.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {filteredInvoices.map((inv) => (
                  <div key={inv.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-900">{inv.invoice_number}</span>
                        <span className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                          inv.payment_status === 'paid'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : 'bg-amber-50 text-amber-800 border-amber-300'
                        }`}>
                          {inv.payment_status === 'paid' ? `Lunas (${inv.payment_method})` : 'Belum Bayar'}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 mt-1">{inv.patient_name}</p>
                      <p className="text-xs text-slate-500">
                        {(inv.items || []).map((i) => `${i.title}${i.qty > 1 ? ` ×${i.qty}` : ''}`).join(', ')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold font-mono text-slate-900 swiss-tabular mr-1">
                        {formatRupiah(inv.total_amount)}
                      </span>
                      {inv.payment_status !== 'paid' && (
                        <div className="flex items-center border border-slate-300 divide-x divide-slate-300">
                          <select
                            value={payMethodMap[inv.id] || 'cash'}
                            onChange={(e) => setPayMethodMap({ ...payMethodMap, [inv.id]: e.target.value })}
                            className="px-2.5 py-2 text-xs font-bold bg-white min-h-[40px]"
                          >
                            <option value="cash">Tunai</option>
                            <option value="transfer">Transfer</option>
                            <option value="qris">QRIS</option>
                          </select>
                          <button
                            onClick={() => handleMarkPaid(inv.id)}
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
                          >
                            Tandai Lunas
                          </button>
                        </div>
                      )}
                      <button
                        onClick={() => setPrintingInvoice(inv)}
                        title="Cetak Struk / Kwitansi"
                        className="w-10 h-10 flex items-center justify-center border border-slate-300 bg-white hover:bg-slate-900 hover:text-white text-slate-700 cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SERVICES & HOMECARE TARIFF */}
      {subTab === 'services' && (
        <div className="space-y-5 min-w-0">
          {profileForm && (
            <form
              onSubmit={handleSaveHomecareSettings}
              className="bg-white border border-slate-300 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                    <Home className="w-4 h-4 text-indigo-700" />
                    <span>Aturan & Tarif Panggilan ke Rumah (Homecare)</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Atur biaya transport/kunjungan rumah dan area jangkauan agar tampil transparan ke pasien.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-2 border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(profileForm.schedule_info?.accepts_homecare) || roleIsHomecare}
                    disabled={roleIsHomecare}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        schedule_info: {
                          ...(profileForm.schedule_info || {}),
                          accepts_homecare: e.target.checked
                        }
                      })
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>
                    {roleIsHomecare
                      ? 'Akun Homecare Aktif'
                      : 'Aktifkan Layanan Panggilan ke Rumah'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-4">
                  <label className="block swiss-label mb-1">
                    Biaya Kunjungan / Transport Homecare (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={profileForm.homecare_fee ?? 0}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        homecare_fee: Number(e.target.value) || 0
                      })
                    }
                    placeholder="cth: 50000"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div className="md:col-span-5">
                  <label className="block swiss-label mb-1">Area Jangkauan Homecare</label>
                  <input
                    type="text"
                    value={profileForm.homecare_coverage || ''}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        homecare_coverage: e.target.value
                      })
                    }
                    placeholder="cth: Radius 10 km / Kemang, Cilandak, Pasar Minggu"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div className="md:col-span-3 md:pt-5">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
                  >
                    {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Simpan Tarif Homecare</span>
                  </button>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 text-xs text-slate-700 grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <span className="font-bold text-slate-900 block">1. Rumus Tagihan Pasien</span>
                  <span>Tarif Layanan/Tindakan + Biaya Kunjungan Homecare (flat per visit).</span>
                </div>
                <div>
                  <span className="font-bold text-slate-900 block">2. Otomatis di Invoice</span>
                  <span>Biaya kunjungan di-snapshot saat booking dan otomatis masuk baris item saat Buat Invoice.</span>
                </div>
                <div>
                  <span className="font-bold text-slate-900 block">3. Filter Mode Layanan</span>
                  <span>Tentukan tiap tindakan di bawah apakah untuk Klinik Saja, Homecare, atau Keduanya.</span>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
            <form onSubmit={handleSaveService} className="bg-white p-5 space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  {editingServiceId ? 'Edit Layanan & Tarif' : 'Tambah Layanan & Tarif'}
                </h2>
                {editingServiceId && (
                  <button
                    type="button"
                    onClick={handleCancelEditService}
                    className="text-[10px] font-bold uppercase text-rose-700 hover:underline cursor-pointer"
                  >
                    Batal Edit
                  </button>
                )}
              </div>
              <div>
                <label className="block swiss-label mb-1">Nama Layanan *</label>
                <input
                  type="text"
                  required
                  value={svcTitle}
                  onChange={(e) => setSvcTitle(e.target.value)}
                  placeholder={roleIsHomecare ? 'cth: Perawatan Luka Diabetes' : 'cth: Konsultasi Dokter Umum'}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">Mode Layanan *</label>
                <select
                  value={svcMode || (roleIsHomecare ? 'homecare' : 'clinic')}
                  onChange={(e) => setSvcMode(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                >
                  <option value="clinic">Klinik Saja (Datang ke Tempat)</option>
                  <option value="both">Klinik & Panggil ke Rumah (Homecare)</option>
                  <option value="homecare">Homecare Saja (Khusus ke Rumah)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Tarif Tindakan (Rp) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={svcPrice}
                    onChange={(e) => setSvcPrice(e.target.value)}
                    placeholder="150000"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    min={10}
                    value={svcDuration}
                    onChange={(e) => setSvcDuration(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <div>
                <label className="block swiss-label mb-1">Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  value={svcDesc}
                  onChange={(e) => setSvcDesc(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
              >
                {editingServiceId ? 'Simpan Perubahan' : 'Simpan Layanan'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white divide-y divide-slate-200">
              {services.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada layanan terdaftar. Tambahkan layanan agar tampil di direktori publik LayananSehat.
                </div>
              ) : (
                services.map((s) => {
                  const modeMeta = SERVICE_MODE_META[s.service_mode] || SERVICE_MODE_META.clinic;
                  const homecareReady =
                    (provider?.schedule_info?.accepts_homecare || roleIsHomecare) &&
                    s.service_mode !== 'clinic';
                  const totalHomecareEst =
                    (Number(s.price) || 0) + (Number(provider?.homecare_fee) || 0);

                  return (
                    <div key={s.id} className={`p-4 flex items-center justify-between gap-3 ${s.is_active === false ? 'bg-slate-50/80 opacity-75' : ''}`}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{s.title}</h3>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${modeMeta.badge}`}
                          >
                            {modeMeta.label}
                          </span>
                          {s.is_active === false && (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border bg-rose-50 text-rose-700 border-rose-300">
                              Dijeda
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {s.description || `${s.duration_minutes} menit`}
                        </p>
                        {homecareReady && (
                          <p className="text-[11px] font-mono text-indigo-800 mt-1">
                            Estimasi Panggil ke Rumah (Tindakan + Transport):{' '}
                            <span className="font-bold">{formatRupiah(totalHomecareEst)}</span>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-sm font-extrabold font-mono text-emerald-700 swiss-tabular mr-1">
                          {formatRupiah(s.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleServiceActive(s)}
                          title={s.is_active === false ? 'Aktifkan layanan di direktori' : 'Jeda sementara dari direktori'}
                          className={`w-10 h-10 flex items-center justify-center border cursor-pointer ${
                            s.is_active === false
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-700 hover:text-white'
                              : 'border-slate-300 bg-white text-slate-600 hover:bg-amber-600 hover:text-white hover:border-amber-700'
                          }`}
                        >
                          {s.is_active === false ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleStartEditService(s)}
                          title="Edit layanan"
                          className="w-10 h-10 flex items-center justify-center border border-slate-300 bg-white hover:bg-slate-900 hover:text-white text-slate-700 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteService(s.id)}
                          title="Hapus layanan"
                          className="w-10 h-10 flex items-center justify-center border border-slate-200 text-slate-400 hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Katalog Obat, Herbal & Barang Habis Pakai (BHP) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
            <form onSubmit={handleSaveCatalogItem} className="bg-white p-5 space-y-3">
              <div className="pb-2 border-b border-slate-200 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-700" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                  Katalog Obat, Herbal & BHP
                </h2>
              </div>
              <p className="text-[11px] text-slate-500">
                Simpan daftar obat/herbal/alat habis pakai agar bisa dipilih cepat saat menerbitkan invoice.
              </p>
              <div>
                <label className="block swiss-label mb-1">Nama Item *</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="cth: Habbat / Kassa Steril / Paracetamol"
                  className="w-full px-3 py-2 text-sm border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block swiss-label mb-1">Kategori</label>
                  <select
                    value={catKind}
                    onChange={(e) => setCatKind(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                  >
                    <option value="Obat">Obat</option>
                    <option value="Herbal">Herbal</option>
                    <option value="BHP">BHP / Alat</option>
                  </select>
                </div>
                <div>
                  <label className="block swiss-label mb-1">Harga Satuan (Rp) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={catPrice}
                    onChange={(e) => setCatPrice(e.target.value)}
                    placeholder="25000"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block swiss-label mb-1">Satuan</label>
                  <input
                    type="text"
                    value={catUnit}
                    onChange={(e) => setCatUnit(e.target.value)}
                    placeholder="Strip / Botol / Pcs"
                    className="w-full px-3 py-2 text-sm border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Stok (Opsional)</label>
                  <input
                    type="number"
                    min={0}
                    value={catStock}
                    onChange={(e) => setCatStock(e.target.value)}
                    placeholder="cth: 20"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingCatalog}
                className="w-full py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[40px]"
              >
                {savingCatalog ? 'Menyimpan...' : 'Tambah ke Katalog'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white divide-y divide-slate-200">
              {catalogItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada item di katalog Obat, Herbal & BHP.
                </div>
              ) : (
                catalogItems.map((item) => (
                  <div key={item.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{item.name}</span>
                        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border bg-slate-100 text-slate-700 border-slate-300">
                          {item.category}
                        </span>
                        {item.stock !== null && item.stock !== undefined && (
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border bg-emerald-50 text-emerald-800 border-emerald-200">
                            Stok: {item.stock} {item.unit}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">Satuan: {item.unit || 'Pcs'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-sm font-extrabold font-mono text-emerald-700 swiss-tabular">
                        {formatRupiah(item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteCatalogItem(item.id)}
                        title="Hapus item katalog"
                        className="w-9 h-9 flex items-center justify-center border border-slate-200 text-slate-400 hover:text-rose-700 hover:border-rose-300 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5B: KREDIT AI CO-PILOT */}
      {subTab === 'credits' && (
        <div className="space-y-5">
          <div className="bg-slate-900 text-white border border-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 block">
                Saldo Kredit Clinical Co-Pilot AI
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold font-mono mt-1">
                {creditBalance} <span className="text-sm font-sans font-semibold text-slate-300">Kredit Tersedia</span>
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                1 Kredit = 1 Sesi lengkap Anamnesis Terpimpin AI + Resume Medis SOAP (tidak memotong per pesan).
              </p>
            </div>
            <div className="px-4 py-2.5 bg-slate-800 border border-slate-700 text-xs">
              <span className="block text-[10px] uppercase tracking-wider text-slate-400">Tarif Custom Satuan</span>
              <span className="font-mono font-bold text-emerald-400 text-sm">
                {formatRupiah(creditPricing.custom_unit_price)} / kredit
              </span>
            </div>
          </div>

          {/* Tukar Kode Voucher Kredit AI */}
          <form
            onSubmit={handleRedeemVoucher}
            className="bg-emerald-50/70 border border-emerald-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <Ticket className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-950">
                  Punya Kode Voucher Kredit AI?
                </h3>
                <p className="text-[11px] text-emerald-900/80">
                  Masukkan kode voucher dari Admin Platform untuk langsung menambah saldo Kredit AI Anda.
                </p>
              </div>
            </div>
            <div className="flex items-stretch gap-2 sm:min-w-[320px]">
              <input
                type="text"
                required
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                placeholder="cth: HC-50-A1B2C3"
                className="flex-1 px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider border border-emerald-400 bg-white focus:outline-none focus:border-emerald-700"
              />
              <button
                type="submit"
                disabled={redeemingVoucher || !voucherCode.trim()}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 min-h-[40px]"
              >
                {redeemingVoucher && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Tukar Voucher</span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Form Pilih Paket atau Jumlah Kredit Sendiri */}
            <form onSubmit={handleCreateCreditOrder} className="lg:col-span-7 bg-white border border-slate-300 p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 pb-2 border-b border-slate-200">
                Pilih Paket Kredit atau Jumlah Sendiri
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(creditPricing.packages || []).map((pkg) => {
                  const active = selectedCreditPkg === pkg.id;
                  const perUnit = Math.round((Number(pkg.price) || 0) / Math.max(1, Number(pkg.credits) || 1));
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedCreditPkg(pkg.id)}
                      className={`p-3.5 border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-700 bg-emerald-50/80'
                          : 'border-slate-300 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{pkg.name}</span>
                        {pkg.badge && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-emerald-700 text-white">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-lg font-extrabold text-emerald-800 mt-1">
                        {formatRupiah(pkg.price)}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {pkg.credits} kredit • ~{formatRupiah(perUnit)}/sesi
                      </p>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setSelectedCreditPkg('custom')}
                  className={`p-3.5 border text-left transition-colors cursor-pointer ${
                    selectedCreditPkg === 'custom'
                      ? 'border-emerald-700 bg-emerald-50/80'
                      : 'border-slate-300 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900">Pilih Sendiri</span>
                    <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-slate-900 text-white">
                      Custom
                    </span>
                  </div>
                  <p className="font-mono text-lg font-extrabold text-slate-900 mt-1">
                    {formatRupiah(
                      Math.max(
                        creditPricing.min_custom_credits || 5,
                        parseInt(customCreditsQty, 10) || 0
                      ) * (creditPricing.custom_unit_price || 5000)
                    )}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Min {creditPricing.min_custom_credits || 5} kredit • {formatRupiah(creditPricing.custom_unit_price || 5000)}/kredit
                  </p>
                </button>
              </div>

              {selectedCreditPkg === 'custom' && (
                <div className="p-3 bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block swiss-label mb-1">
                      Jumlah Kredit (Min {creditPricing.min_custom_credits || 5})
                    </label>
                    <input
                      type="number"
                      min={creditPricing.min_custom_credits || 5}
                      max={10000}
                      required
                      value={customCreditsQty}
                      onChange={(e) => setCustomCreditsQty(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="text-xs">
                    <span className="swiss-label block">Estimasi Total Bayar</span>
                    <span className="text-lg font-extrabold font-mono text-emerald-700">
                      {formatRupiah(
                        (parseInt(customCreditsQty, 10) || 0) * (creditPricing.custom_unit_price || 5000)
                      )}
                    </span>
                  </div>
                </div>
              )}

              {creditPricing.payment_instructions && (
                <div className="p-3 bg-amber-50 border border-amber-300 text-xs text-amber-950 leading-relaxed">
                  <strong className="uppercase tracking-wider block mb-0.5">Instruksi Pembayaran Platform</strong>
                  {creditPricing.payment_instructions}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Metode Pembayaran</label>
                  <select
                    value={creditPayMethod}
                    onChange={(e) => setCreditPayMethod(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                  >
                    <option value="wallet">
                      Saldo LayananSehat (Instan • {walletBalance !== null ? formatRupiah(walletBalance) : '...'})
                    </option>
                    <option value="transfer">Transfer Bank (Manual ACC)</option>
                    <option value="qris">QRIS (Manual ACC)</option>
                    <option value="cash">Tunai / Invoice Mitra</option>
                  </select>
                </div>
                {creditPayMethod !== 'wallet' ? (
                  <div>
                    <label className="block swiss-label mb-1">Nomor Referensi / Catatan Transfer *</label>
                    <input
                      type="text"
                      required
                      value={creditProofNote}
                      onChange={(e) => setCreditProofNote(e.target.value)}
                      placeholder="cth: BCA a.n Klinik Hijamah 14:20"
                      className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                    />
                  </div>
                ) : (() => {
                  const selectedPkgObj = (creditPricing.packages || []).find((p) => p.id === selectedCreditPkg);
                  const neededPrice = selectedCreditPkg === 'custom'
                    ? (parseInt(customCreditsQty, 10) || 0) * (creditPricing.custom_unit_price || 5000)
                    : Number(selectedPkgObj?.price || 0);
                  const currentWallet = Number(walletBalance || 0);
                  const sufficient = currentWallet >= neededPrice && neededPrice > 0;
                  return (
                    <div className={`p-2.5 border text-xs flex flex-col justify-center ${
                      sufficient ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}>
                      <span className="font-bold">
                        {sufficient
                          ? `Saldo mencukupi (${formatRupiah(currentWallet)}) — Kredit langsung aktif!`
                          : `Saldo belum cukup (${formatRupiah(currentWallet)} < ${formatRupiah(neededPrice)}).`}
                      </span>
                      {!sufficient && (
                        <button
                          type="button"
                          onClick={() => setSubTab('wallet')}
                          className="text-left text-[11px] font-bold uppercase text-emerald-800 hover:underline mt-0.5 cursor-pointer"
                        >
                          Isi Saldo LayananSehat di tab Saldo →
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              <button
                type="submit"
                disabled={submittingCreditOrder}
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer min-h-[44px]"
              >
                {submittingCreditOrder && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {creditPayMethod === 'wallet'
                    ? 'Beli Instan Pakai Saldo LayananSehat'
                    : 'Ajukan Top-Up Kredit AI'}
                </span>
              </button>
            </form>

            {/* Riwayat Order & Buku Besar Pemakaian */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-300">
                <div className="px-4 py-3 border-b border-slate-300 bg-slate-50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Riwayat Pengajuan Top-Up
                  </h3>
                </div>
                <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto">
                  {(creditInfo?.orders || []).length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">Belum ada pengajuan top-up.</div>
                  ) : (
                    (creditInfo?.orders || []).map((ord) => (
                      <div key={ord.id} className="p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{ord.package_name}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                              ord.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : ord.status === 'rejected'
                                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                                  : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </div>
                        <p className="font-mono text-slate-600">
                          +{ord.credits_amount} kredit • {formatRupiah(ord.price_idr)}
                        </p>
                        {ord.admin_note && <p className="text-[11px] text-slate-500">Admin: {ord.admin_note}</p>}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-300">
                <div className="px-4 py-3 border-b border-slate-300 bg-slate-50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Mutasi Kredit AI Terbaru
                  </h3>
                </div>
                <div className="divide-y divide-slate-200 max-h-64 overflow-y-auto">
                  {(creditInfo?.ledger || []).length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">Belum ada catatan mutasi kredit.</div>
                  ) : (
                    (creditInfo?.ledger || []).map((log) => (
                      <div key={log.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">{log.reason}</p>
                          <p className="text-[10px] font-mono text-slate-400">
                            {new Date(log.created_at).toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <span className={`font-bold ${log.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {log.delta >= 0 ? `+${log.delta}` : log.delta}
                          </span>
                          <span className="block text-[10px] text-slate-500">Saldo: {log.balance_after}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4B: SALDO LAYANANSEHAT (CLOSED-LOOP WALLET) */}
      {subTab === 'wallet' && (
        <WalletSection
          roleHint="provider"
          onWalletUpdated={(w) => setWalletBalance(Number(w?.balance_idr || 0))}
        />
      )}

      {/* TAB 5: REVIEWS */}
      {subTab === 'reviews' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-300 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="swiss-label text-emerald-700 block">Reputasi & Umpan Balik Pasien</span>
              <h2 className="text-base font-extrabold text-slate-900 mt-0.5">
                Ulasan Pasien & Hak Klarifikasi Penyedia Jasa
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Anda berhak menanggapi atau meluruskan informasi pada setiap ulasan pasien secara profesional.
              </p>
            </div>
            <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 border border-amber-300">
              <Star className="w-6 h-6 fill-amber-500 text-amber-500 shrink-0" />
              <div>
                <span className="block font-mono text-xl font-extrabold text-slate-900 leading-none">
                  {avgRating || '-'} <span className="text-xs font-normal text-slate-500">/ 5.0</span>
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                  {reviewedBookings.length} Ulasan
                </span>
              </div>
            </div>
          </div>

          {reviewedBookings.length === 0 ? (
            <div className="bg-white border border-slate-300 p-10 text-center text-xs text-slate-500">
              Belum ada ulasan pasien untuk praktek Anda.
            </div>
          ) : (
            <div className="space-y-3">
              {reviewedBookings.map((b) => (
                <div key={b.id} className="bg-white border border-slate-300 p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{b.patient_name}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold font-mono">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          {b.patient_rating}/5
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {b.scheduled_date} {b.services?.title ? `• ${b.services.title}` : ''}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    {b.patient_review ? `"${b.patient_review}"` : <span className="italic text-slate-400">Pasien memberikan rating bintang tanpa komentar tertulis.</span>}
                  </p>

                  {b.provider_reply && (
                    <div className="p-3 bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-0.5">
                      <span className="swiss-label text-emerald-800 block">Balasan Resmi Anda</span>
                      <p className="leading-relaxed">{b.provider_reply}</p>
                    </div>
                  )}

                  <form onSubmit={(e) => handleReplyReview(e, b.id)} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={reviewReplies[b.id] ?? (b.provider_reply || '')}
                      onChange={(e) => setReviewReplies({ ...reviewReplies, [b.id]: e.target.value })}
                      placeholder={b.provider_reply ? 'Perbarui balasan resmi Anda...' : 'Tulis balasan atau klarifikasi resmi...'}
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="submit"
                      disabled={replyingReviewId === b.id}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0 min-h-[38px]"
                    >
                      {replyingReviewId === b.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5" />
                      )}
                      <span>{b.provider_reply ? 'Perbarui Balasan' : 'Kirim Balasan'}</span>
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: PROFILE */}
      {subTab === 'profile' && profileForm && (
        <div className="space-y-5 max-w-3xl">
          <form onSubmit={handleSaveProfile} className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 pb-2 border-b border-slate-200">
            Profil Praktek & Verifikasi STR / SIP
          </h2>

          {/* Foto Sampul & Logo Bulat Direktori */}
          <div className="p-4 bg-slate-50 border border-slate-300 space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              <div className="relative w-full sm:w-56 shrink-0 pb-4">
                <div className="w-full h-28 border border-slate-300 overflow-hidden bg-slate-100">
                  <ProviderVisual provider={profileForm} variant="cover" />
                </div>
                <div className="absolute right-3 bottom-0 w-14 h-14 rounded-full border-2 border-white shadow-md bg-white overflow-hidden">
                  <ProviderVisual provider={profileForm} variant="avatar" />
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-3 w-full">
                {[
                  {
                    field: 'image_url',
                    title: 'Foto Sampul Klinik / Praktek (Opsional)',
                    hint: 'Ditampilkan sebagai gambar latar atas card direktori.',
                    maxW: 720,
                    maxH: 450
                  },
                  {
                    field: 'avatar_url',
                    title: 'Foto Profil / Logo Lingkaran (Opsional)',
                    hint: 'Ditampilkan di lingkaran kanan card dan header detail.',
                    maxW: 300,
                    maxH: 300
                  }
                ].map(({ field, title, hint, maxW, maxH }) => (
                  <div key={field} className="space-y-1.5 pb-2.5 border-b border-slate-200 last:border-b-0 last:pb-0">
                    <div>
                      <p className="swiss-label text-slate-800">{title}</p>
                      <p className="text-[11px] text-slate-500">{hint}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>Unggah</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleImageFileChange(field, maxW, maxH)}
                          className="hidden"
                        />
                      </label>
                      {profileForm[field] && (
                        <button
                          type="button"
                          onClick={() => setProfileForm({ ...profileForm, [field]: null })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:border-rose-500 text-rose-700 text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                      <input
                        type="url"
                        value={profileForm[field]?.startsWith('data:') ? '' : (profileForm[field] || '')}
                        onChange={(e) => setProfileForm({ ...profileForm, [field]: e.target.value })}
                        placeholder="Atau URL https://..."
                        className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs font-mono border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block swiss-label mb-1">Nama Klinik / Nakes *</label>
              <input
                type="text"
                required
                value={profileForm.name || ''}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-300"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">Kategori</label>
              <select
                value={profileForm.provider_kind || 'clinic'}
                onChange={(e) => setProfileForm({ ...profileForm, provider_kind: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
              >
                {PROVIDER_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>{k.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block swiss-label mb-1">Spesialisasi</label>
              <input
                type="text"
                value={profileForm.specialty || ''}
                onChange={(e) => setProfileForm({ ...profileForm, specialty: e.target.value })}
                className="w-full px-3 py-2.5 text-sm border border-slate-300"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">No. HP / WhatsApp</label>
              <input
                type="text"
                value={profileForm.phone || ''}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
              />
            </div>
          </div>

          <RegionSelector
            province={profileForm.province || ''}
            city={profileForm.city || ''}
            district={profileForm.district || ''}
            village={profileForm.village || ''}
            required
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block swiss-label mb-1">Nomor STR</label>
              <input
                type="text"
                value={profileForm.str_number || ''}
                onChange={(e) => setProfileForm({ ...profileForm, str_number: e.target.value })}
                placeholder="Diverifikasi Admin Platform"
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">Berlaku STR s/d (Pengingat)</label>
              <input
                type="date"
                value={profileForm.schedule_info?.str_expiry || profileForm.str_expiry || ''}
                onChange={(e) =>
                  setProfileForm({
                    ...profileForm,
                    schedule_info: {
                      ...(profileForm.schedule_info || {}),
                      str_expiry: e.target.value
                    }
                  })
                }
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">Nomor SIP / SIPP / SIPB</label>
              <input
                type="text"
                value={profileForm.sip_number || ''}
                onChange={(e) => setProfileForm({ ...profileForm, sip_number: e.target.value })}
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
              />
            </div>
            <div>
              <label className="block swiss-label mb-1">Berlaku SIP s/d (Pengingat)</label>
              <input
                type="date"
                value={profileForm.schedule_info?.sip_expiry || profileForm.sip_expiry || ''}
                onChange={(e) =>
                  setProfileForm({
                    ...profileForm,
                    schedule_info: {
                      ...(profileForm.schedule_info || {}),
                      sip_expiry: e.target.value
                    }
                  })
                }
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
              />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-300 space-y-2.5">
            <div>
              <p className="swiss-label text-slate-800">Unggah Foto Dokumen STR & SIP (Verifikasi Admin)</p>
              <p className="text-[11px] text-slate-500">
                Setiap perubahan nomor atau dokumen kredensial masuk antrean verifikasi Admin Platform sebelum badge STR/SIP tampil di direktori.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { field: 'str_doc_url', label: 'Foto / Scan STR' },
                { field: 'sip_doc_url', label: 'Foto / Scan SIP' }
              ].map(({ field, label }) => (
                <div key={field} className="p-3 bg-white border border-slate-200 space-y-2">
                  <span className="swiss-label block">{label}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-bold uppercase tracking-wider cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{profileForm[field] ? 'Ganti File' : 'Unggah'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleImageFileChange(field, 960, 960)}
                        className="hidden"
                      />
                    </label>
                    {profileForm[field] && (
                      <>
                        <span className="text-[11px] font-bold text-emerald-700">Terlampir</span>
                        <button
                          type="button"
                          onClick={() => setProfileForm({ ...profileForm, [field]: null })}
                          className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block swiss-label mb-1">Alamat Lengkap Praktek</label>
            <input
              type="text"
              value={profileForm.address || ''}
              onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-300"
            />
          </div>

          <div className="p-4 bg-slate-50 border border-slate-300 space-y-3">
            <p className="swiss-label text-slate-800">Jadwal & Jam Praktek</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block swiss-label mb-1">Hari Praktek</label>
                <input
                  type="text"
                  value={profileForm.schedule_info?.days || ''}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        days: e.target.value
                      }
                    })
                  }
                  placeholder="cth: Senin - Sabtu"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">Jam Praktek</label>
                <input
                  type="text"
                  value={profileForm.schedule_info?.hours || ''}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        hours: e.target.value
                      }
                    })
                  }
                  placeholder="cth: 08:00 - 20:00"
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">Kuota Maks. Pasien / Hari (0 = Tanpa Batas)</label>
                <input
                  type="number"
                  min="0"
                  value={profileForm.schedule_info?.daily_quota ?? 0}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        daily_quota: Math.max(0, parseInt(e.target.value, 10) || 0)
                      }
                    })
                  }
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">Batas Batal Pasien (Jam Sebelum Jadwal)</label>
                <input
                  type="number"
                  min="0"
                  max="72"
                  value={profileForm.schedule_info?.cancel_cutoff_hours ?? 2}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        cancel_cutoff_hours: Math.max(0, parseInt(e.target.value, 10) || 0)
                      }
                    })
                  }
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profileForm.schedule_info?.accepts_walkin)}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        accepts_walkin: e.target.checked
                      }
                    })
                  }
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Terima Pasien Walk-In</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(profileForm.schedule_info?.accepts_homecare)}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      schedule_info: {
                        ...(profileForm.schedule_info || {}),
                        accepts_homecare: e.target.checked
                      }
                    })
                  }
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Terima Kunjungan Homecare</span>
              </label>
            </div>
            {(profileForm.schedule_info?.accepts_homecare || roleIsHomecare) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block swiss-label mb-1">Biaya Kunjungan / Transport Homecare (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={profileForm.homecare_fee ?? 0}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        homecare_fee: Number(e.target.value) || 0
                      })
                    }
                    placeholder="cth: 50000"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Area Jangkauan Homecare</label>
                  <input
                    type="text"
                    value={profileForm.homecare_coverage || ''}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        homecare_coverage: e.target.value
                      })
                    }
                    placeholder="cth: Radius 10 km / Kemang, Cilandak, Pasar Minggu"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block swiss-label mb-1">Bio / Deskripsi Layanan</label>
            <textarea
              rows={3}
              value={profileForm.bio || ''}
              onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
              className="w-full px-3 py-2.5 text-sm border border-slate-300"
            />
          </div>

          <div className="p-4 bg-slate-50 border border-slate-300 space-y-2 text-xs text-slate-700 leading-relaxed">
            <p className="font-bold uppercase tracking-wider text-slate-900">
              Ringkasan Hak & Kewajiban Mitra Penyedia Jasa
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div className="bg-white p-3 border border-slate-200 space-y-1">
                <strong className="uppercase tracking-wider text-emerald-800 block">Hak Penyedia Jasa</strong>
                <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                  <li>Mengatur status buka/tutup praktek, kuota harian, & batas waktu pembatalan pasien.</li>
                  <li>Menolak kasus IGD, di luar kewenangan STR/SIP, atau lokasi homecare tidak aman.</li>
                  <li>Menandai pasien tidak hadir (No-Show) & membalas ulasan pasien secara resmi.</li>
                </ul>
              </div>
              <div className="bg-white p-3 border border-slate-200 space-y-1">
                <strong className="uppercase tracking-wider text-slate-900 block">Kewajiban Penyedia Jasa</strong>
                <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                  <li>Menjaga keabsahan & masa berlaku STR/SIP serta bertindak sesuai kompetensi.</li>
                  <li>Menjaga kerahasiaan rekam medis dan transparansi tarif sebelum tindakan.</li>
                  <li>Mengisi catatan tindakan/edukasi pasien sebelum menyelesaikan kunjungan.</li>
                </ul>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px]"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Simpan Profil Praktek</span>
          </button>
        </form>

          {/* Layanan Pendampingan Pengurusan Resmi STR / SIP / SIPT (STPT) / NIB Klinik */}
          <div className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-amber-700" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Pendampingan Pengurusan STR / SIP / SIPT (STPT) Resmi
                  </h3>
                  <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                    Belum Tersedia
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Layanan konsultasi &amp; pendampingan administrasi resmi ke SatuSehat SDMK, OSS RBA, PTSP &amp; Dinkes saat ini <strong>belum tersedia</strong> (dalam tahap persiapan). Untuk sementara, silakan lengkapi nomor STR / SIP / SIPT yang sudah Anda miliki pada profil praktek di atas.
                </p>
              </div>
              {CREDENTIAL_ASSIST_AVAILABLE ? (
                <button
                  type="button"
                  onClick={() => setAssistFormOpen((v) => !v)}
                  className="px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
                >
                  {assistFormOpen ? 'Tutup Form' : '+ Ajukan Pengurusan Izin'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="px-3.5 py-2 bg-slate-100 border border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-wider cursor-not-allowed shrink-0"
                >
                  Belum Tersedia
                </button>
              )}
            </div>

            {CREDENTIAL_ASSIST_AVAILABLE && assistFormOpen && (
              <form onSubmit={handleCreateCredentialAssist} className="p-4 bg-slate-50 border border-slate-300 space-y-3.5">
                <div>
                  <label className="block swiss-label mb-1.5">Pilih Jenis Perizinan yang Diajukan *</label>
                  <div className="grid grid-cols-1 gap-2">
                    {CREDENTIAL_ASSIST_TYPES.map((t) => {
                      const active = assistType === t.value;
                      return (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => setAssistType(t.value)}
                          className={`p-3 border text-left cursor-pointer transition-colors ${
                            active
                              ? 'bg-indigo-50 border-indigo-700'
                              : 'bg-white border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-slate-900">{t.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{t.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block swiss-label mb-1">Nama Lengkap Pemohon (Sesuai Ijazah/KTP) *</label>
                    <input
                      type="text"
                      required
                      value={assistName}
                      onChange={(e) => setAssistName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">No. WhatsApp Aktif (Untuk Koordinasi Berkas) *</label>
                    <input
                      type="tel"
                      required
                      value={assistPhone}
                      onChange={(e) => setAssistPhone(e.target.value)}
                      placeholder="0812xxxx"
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Profesi / Bidang Terapi</label>
                    <input
                      type="text"
                      value={assistProfession}
                      onChange={(e) => setAssistProfession(e.target.value)}
                      placeholder="cth: Terapis Bekam / Akupunktur / Perawat / Bidan"
                      className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Kota / Kabupaten Lokasi Praktik *</label>
                    <input
                      type="text"
                      required
                      value={assistCity}
                      onChange={(e) => setAssistCity(e.target.value)}
                      placeholder="cth: Kabupaten Poso / Kota Bandung"
                      className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block swiss-label mb-1">Catatan Kondisi Berkas Saat Ini (Opsional)</label>
                  <textarea
                    rows={2}
                    value={assistNotes}
                    onChange={(e) => setAssistNotes(e.target.value)}
                    placeholder="cth: Sudah punya sertifikat pelatihan bekam dari asosiasi, belum punya STPT dan akun OSS..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 bg-white"
                  />
                </div>

                <div className="space-y-2 p-3 bg-white border border-slate-200 text-xs text-slate-800">
                  <span className="swiss-label text-slate-700 block">Cek Kelayakan Syarat Dasar (Wajib)</span>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={assistHasCert}
                      onChange={(e) => setAssistHasCert(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-indigo-700 shrink-0"
                    />
                    <span>
                      Saya memiliki <strong>ijazah pendidikan kesehatan atau sertifikat pelatihan/kompetensi resmi yang asli</strong> (bukan pengajuan tanpa dasar keahlian).
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={assistHasKtp}
                      onChange={(e) => setAssistHasKtp(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-indigo-700 shrink-0"
                    />
                    <span>
                      Saya siap melampirkan <strong>KTP, pas foto, dan surat domisili/izin tempat praktik</strong> apabila dinyatakan layak diproses.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingAssist}
                  className="w-full py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submittingAssist && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Kirim Pengajuan Review Kelayakan</span>
                </button>
              </form>
            )}

            {/* Daftar Riwayat Pengajuan Pendampingan Izin */}
            {(CREDENTIAL_ASSIST_AVAILABLE || credentialRequests.length > 0) && (
              <div className="divide-y divide-slate-200 border border-slate-200">
                {credentialRequests.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500">
                    Belum ada pengajuan pendampingan perizinan resmi.
                  </div>
                ) : (
                credentialRequests.map((item) => {
                  const typeMeta = CREDENTIAL_ASSIST_TYPES.find((t) => t.value === item.request_type);
                  const stMeta = CREDENTIAL_ASSIST_STATUS_META[item.status] || CREDENTIAL_ASSIST_STATUS_META.review;
                  return (
                    <div key={item.id} className="p-3.5 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900">
                            {typeMeta?.label || item.request_type}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${stMeta.badge}`}>
                            {stMeta.label}
                          </span>
                        </div>
                        {['review', 'awaiting_payment'].includes(item.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelCredentialAssist(item)}
                            className="text-[11px] font-bold uppercase text-rose-700 hover:underline cursor-pointer"
                          >
                            Batalkan
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Pemohon: <strong>{item.applicant_name}</strong> • Lokasi: {item.practice_city} • WA:{' '}
                        <span className="font-mono">{item.whatsapp_phone}</span>
                      </p>
                      {Number(item.service_fee_idr) > 0 && (
                        <p className="text-[11px] font-mono font-bold text-indigo-800">
                          Estimasi / Tagihan Jasa Pendampingan: {formatRupiah(item.service_fee_idr)}
                        </p>
                      )}
                      {item.issued_number && (
                        <p className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 border border-emerald-200 inline-block">
                          Nomor Izin Terbit: {item.issued_number}
                        </p>
                      )}
                      {item.admin_note && (
                        <p className="text-[11px] text-slate-700 bg-slate-50 p-2 border border-slate-200">
                          <strong>Catatan Konsultan/Admin:</strong> {item.admin_note}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Walk-In & Kontrol Ulang Modal (supports registered patient picker!) */}
      {isWalkinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {walkinMode === 'clinic_appointment' ? 'Jadwalkan Kontrol Ulang' : 'Tambah Antrean Walk-In'}
              </h3>
              <button onClick={() => setIsWalkinOpen(false)} className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddWalkin} className="p-5 space-y-3 max-h-[80vh] overflow-y-auto">
              {walkinMode === 'clinic_appointment' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block swiss-label mb-1">Tanggal Kontrol *</label>
                    <input
                      type="date"
                      required
                      value={walkinDate}
                      onChange={(e) => setWalkinDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Jam Kontrol *</label>
                    <input
                      type="time"
                      required
                      value={walkinTime}
                      onChange={(e) => setWalkinTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                    />
                  </div>
                </div>
              )}
              {patients.length > 0 && (
                <div>
                  <label className="block swiss-label mb-1">Pilih Pasien Terdaftar (Opsional)</label>
                  <select
                    value={walkinPatientId}
                    onChange={(e) => handleWalkinPatientSelect(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                  >
                    <option value="">-- Pasien Baru / Input Manual --</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.no_rm} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block swiss-label mb-1">Nama Pasien *</label>
                <input
                  type="text"
                  required
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300"
                />
              </div>
              <div>
                <label className="block swiss-label mb-1">No. HP</label>
                <input
                  type="text"
                  value={walkinPhone}
                  onChange={(e) => setWalkinPhone(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
                />
              </div>
              {services.length > 0 && (
                <div>
                  <label className="block swiss-label mb-1">Layanan</label>
                  <select
                    value={walkinServiceId}
                    onChange={(e) => setWalkinServiceId(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>{s.title} ({formatRupiah(s.price)})</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block swiss-label mb-1">Keluhan / Rencana Evaluasi *</label>
                <textarea
                  rows={2}
                  required
                  value={walkinComplaint}
                  onChange={(e) => setWalkinComplaint(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
              >
                {walkinMode === 'clinic_appointment' ? 'Simpan Jadwal Kontrol' : 'Masukkan ke Antrean'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Patient Medical History Modal */}
      {patientHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl border border-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <div>
                <span className="swiss-label text-emerald-700 block">
                  Riwayat Kunjungan & Rekam Medis • {patientHistoryModal.patient?.no_rm}
                </span>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {patientHistoryModal.patient?.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPatientHistoryModal(null)}
                className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="p-3 bg-slate-50 border border-slate-200 text-xs grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="swiss-label block">Alergi</span>
                  <span className="text-slate-800">{patientHistoryModal.patient?.allergies || 'Tidak ada'}</span>
                </div>
                <div>
                  <span className="swiss-label block">Kondisi Kronis</span>
                  <span className="text-slate-800">{patientHistoryModal.patient?.chronic_conditions || 'Tidak ada'}</span>
                </div>
              </div>

              {loadingPatientHistory ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                  <span>Memuat riwayat kunjungan...</span>
                </div>
              ) : patientHistoryModal.sessions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-300">
                  Belum ada riwayat sesi konsultasi Co-Pilot untuk pasien ini.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {patientHistoryModal.sessions.map((sess) => {
                    const vs = sess.vital_signs || {};
                    const hasVitals = vs.systolic || vs.heart_rate || vs.temperature;
                    return (
                      <div key={sess.id} className="p-3.5 border border-slate-300 bg-white space-y-1.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-700">
                            {new Date(sess.created_at).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                            sess.is_locked
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}>
                            {sess.is_locked ? 'SOAP Terkunci' : 'Draft Co-Pilot'}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900">
                          Keluhan: {sess.chief_complaint || '-'}
                        </p>
                        {hasVitals && (
                          <p className="font-mono text-[11px] text-slate-600">
                            Vital: {vs.systolic && vs.diastolic ? `TD ${vs.systolic}/${vs.diastolic} mmHg` : ''}{' '}
                            {vs.heart_rate ? `• Nadi ${vs.heart_rate}x` : ''}{' '}
                            {vs.temperature ? `• Suhu ${vs.temperature}°C` : ''}
                          </p>
                        )}
                        {sess.soap_report?.assessment && (
                          <p className="text-slate-600">
                            <span className="font-semibold text-slate-800">Asesmen:</span>{' '}
                            {typeof sess.soap_report.assessment === 'string'
                              ? sess.soap_report.assessment
                              : sess.soap_report.assessment?.primary_diagnosis ||
                                JSON.stringify(sess.soap_report.assessment)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Patient Modal */}
      {patientModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg border border-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {patientForm.id ? `Edit Pasien (${patientForm.no_rm})` : 'Tambah Pasien Baru'}
              </h3>
              <button onClick={() => setPatientModalOpen(false)} className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePatientForm} className="p-5 space-y-3 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={patientForm.name}
                    onChange={(e) => setPatientForm({ ...patientForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">No. HP / WhatsApp</label>
                  <input
                    type="text"
                    value={patientForm.phone}
                    onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Usia (Th)</label>
                  <input
                    type="number"
                    min={0}
                    value={patientForm.age}
                    onChange={(e) => setPatientForm({ ...patientForm, age: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Gender</label>
                  <select
                    value={patientForm.gender}
                    onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                  >
                    <option value="L">Laki-laki</option>
                    <option value="P">Perempuan</option>
                  </select>
                </div>
                <div>
                  <label className="block swiss-label mb-1">Pekerjaan</label>
                  <input
                    type="text"
                    value={patientForm.occupation}
                    onChange={(e) => setPatientForm({ ...patientForm, occupation: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block swiss-label mb-1">Alamat Domisili</label>
                <input
                  type="text"
                  value={patientForm.address}
                  onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Riwayat Alergi</label>
                  <input
                    type="text"
                    value={patientForm.allergies}
                    onChange={(e) => setPatientForm({ ...patientForm, allergies: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">Penyakit Kronis</label>
                  <input
                    type="text"
                    value={patientForm.chronic_conditions}
                    onChange={(e) => setPatientForm({ ...patientForm, chronic_conditions: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPatient}
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
              >
                {savingPatient ? 'Menyimpan...' : 'Simpan Data Pasien'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Item Create Invoice Modal */}
      {invoiceBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg border border-slate-900 shadow-2xl overflow-hidden my-auto">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {invoiceBooking.isStandalone
                  ? 'Buat Invoice Baru (Tagihan Langsung)'
                  : `Buat Invoice — ${invoiceBooking.patient_name}`}
              </h3>
              <button onClick={() => setInvoiceBooking(null)} className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="p-5 space-y-3.5 max-h-[78vh] overflow-y-auto">
              {invoiceBooking.isStandalone && (
                <div className="space-y-2.5 p-3 bg-slate-50 border border-slate-200">
                  {patients.length > 0 && (
                    <div>
                      <label className="block swiss-label mb-1">Pilih dari Data Pasien (Opsional)</label>
                      <select
                        value=""
                        onChange={(e) => {
                          const p = patients.find((item) => item.id === e.target.value);
                          if (p) {
                            setInvoiceBooking((prev) => ({
                              ...prev,
                              patient_name: p.name,
                              patient_user_id: p.user_id || null
                            }));
                          }
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 bg-white"
                      >
                        <option value="">-- Pilih pasien terdaftar atau ketik manual --</option>
                        {patients.map((p) => (
                          <option key={p.id} value={p.id}>{p.no_rm} — {p.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block swiss-label mb-1">Nama Pasien / Pembeli *</label>
                    <input
                      type="text"
                      required
                      value={invoiceBooking.patient_name || ''}
                      onChange={(e) =>
                        setInvoiceBooking((prev) => ({ ...prev, patient_name: e.target.value }))
                      }
                      placeholder="Masukkan nama pasien"
                      className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              )}

              {(services.length > 0 || catalogItems.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {services.length > 0 && (
                    <div>
                      <label className="block swiss-label mb-1">Tambah Layanan Praktek</label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleAddServiceToInv(e.target.value);
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 bg-slate-50"
                      >
                        <option value="">+ Pilih layanan...</option>
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>{s.title} ({formatRupiah(s.price)})</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {catalogItems.length > 0 && (
                    <div>
                      <label className="block swiss-label mb-1">Tambah Obat / Herbal / BHP</label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleAddCatalogItemToInv(e.target.value);
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-300 bg-slate-50"
                      >
                        <option value="">+ Pilih item katalog...</option>
                        {catalogItems.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} ({formatRupiah(c.price)})</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="swiss-label">Rincian Item Tagihan *</label>
                  <button
                    type="button"
                    onClick={() => setInvItems([...invItems, { title: '', price: '', qty: 1 }])}
                    className="text-[11px] font-bold uppercase text-emerald-700 hover:underline cursor-pointer"
                  >
                    + Tambah Baris
                  </button>
                </div>

                {invItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Nama tindakan / herbal / obat"
                      value={it.title}
                      onChange={(e) => handleInvItemChange(idx, 'title', e.target.value)}
                      className="col-span-6 px-2.5 py-2 text-xs border border-slate-300"
                    />
                    <input
                      type="number"
                      required
                      min={0}
                      placeholder="Harga"
                      value={it.price}
                      onChange={(e) => handleInvItemChange(idx, 'price', e.target.value)}
                      className="col-span-3 px-2 py-2 text-xs font-mono border border-slate-300"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      value={it.qty}
                      onChange={(e) => handleInvItemChange(idx, 'qty', e.target.value)}
                      className="col-span-2 px-2 py-2 text-xs font-mono border border-slate-300 text-center"
                    />
                    {invItems.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setInvItems(invItems.filter((_, i) => i !== idx))}
                        className="col-span-1 h-8 flex items-center justify-center text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="col-span-1" />
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block swiss-label mb-1">Diskon / Potongan (Rp, Opsional)</label>
                  <input
                    type="number"
                    min={0}
                    value={invDiscount}
                    onChange={(e) => setInvDiscount(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 bg-white"
                  />
                </div>
                <div className="p-3 bg-slate-50 border border-slate-300 flex items-center justify-between text-xs">
                  <span className="swiss-label">Total Tagihan</span>
                  <span className="text-base font-extrabold font-mono text-slate-900 swiss-tabular">
                    {formatRupiah(invTotalDraft)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block swiss-label mb-1">Metode Pembayaran</label>
                <select
                  value={invMethod}
                  onChange={(e) => setInvMethod(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 bg-white"
                >
                  <option value="cash">Tunai</option>
                  <option value="transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={invPaidNow}
                  onChange={(e) => setInvPaidNow(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>Langsung tandai Lunas</span>
              </label>
              <button
                type="submit"
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
              >
                Terbitkan Invoice
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print-Isolated Kwitansi / Invoice Preview Modal */}
      {printingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div
            id="holisticare-print-receipt"
            className="bg-white w-full max-w-md border border-slate-900 p-6 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-slate-300 pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-700">
                  LayananSehat • Kwitansi Resmi
                </p>
                <h3 className="text-base font-extrabold text-slate-900">{provider?.name}</h3>
                <p className="text-[11px] text-slate-500">
                  {provider?.address || `${provider?.district}, ${provider?.city}`}
                </p>
              </div>
              <button
                onClick={() => setPrintingInvoice(null)}
                className="no-print-in-receipt w-8 h-8 flex items-center justify-center border border-slate-300 text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-1 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">NO. INVOICE</span>
                <span className="font-bold text-slate-900">{printingInvoice.invoice_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">PASIEN</span>
                <span className="font-bold text-slate-900">{printingInvoice.patient_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">STATUS</span>
                <span className="font-bold uppercase">
                  {printingInvoice.payment_status === 'paid'
                    ? `LUNAS (${printingInvoice.payment_method})`
                    : 'BELUM BAYAR'}
                </span>
              </div>
            </div>

            <div className="border-y border-slate-300 py-2.5 space-y-1.5 text-xs">
              {(printingInvoice.items || []).map((item, idx) => (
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
              <span>TOTAL</span>
              <span className="font-mono swiss-tabular">{formatRupiah(printingInvoice.total_amount)}</span>
            </div>

            <div className="no-print-in-receipt pt-2 flex gap-2">
              <button
                onClick={() => window.print()}
                className="flex-1 py-2.5 bg-slate-900 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Sekarang</span>
              </button>
              <button
                onClick={() => setPrintingInvoice(null)}
                className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Modal: Tolak Booking / Check-In PIN Homecare / Catatan Selesai Homecare */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                {actionModal.type === 'reject' && 'Alasan Penolakan / Pembatalan'}
                {actionModal.type === 'checkin' && 'Verifikasi PIN Kedatangan Homecare'}
                {actionModal.type === 'complete' && 'Catatan Tindakan & Edukasi Pasien'}
                {actionModal.type === 'reschedule' && 'Ajukan Jadwal Pengganti'}
                {actionModal.type === 'noshow' && 'Konfirmasi Pasien Tidak Hadir (No-Show)'}
              </h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="w-9 h-9 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleActionModalSubmit} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                <span className="font-bold text-slate-900">{actionModal.booking?.patient_name}</span>
                <span className="text-slate-500 ml-2 font-mono">{actionModal.booking?.scheduled_date}</span>
              </div>

              {actionModal.type === 'reject' && (
                <div className="space-y-2.5">
                  <div>
                    <span className="block swiss-label mb-1.5">Pilihan Cepat Hak Perlindungan Nakes</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Keluhan terindikasi darurat IGD — harap segera ke IGD terdekat / 119.',
                        'Tindakan di luar batas kewenangan klinis STR/SIP kami.',
                        'Lokasi di luar radius jangkauan atau kondisi kunjungan belum aman.',
                        'Slot jadwal pada jam tersebut sudah penuh.'
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setActionModal({ ...actionModal, reason: preset })}
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-left cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Alasan Wajib Diisi (Tampil ke Pasien) *</label>
                    <textarea
                      required
                      rows={3}
                      value={actionModal.reason}
                      onChange={(e) => setActionModal({ ...actionModal, reason: e.target.value })}
                      placeholder="cth: Jadwal nakes penuh pada jam tersebut / di luar radius jangkauan homecare."
                      className="w-full px-3 py-2.5 text-sm border border-slate-300"
                    />
                  </div>
                </div>
              )}

              {actionModal.type === 'checkin' && (
                <div>
                  <label className="block swiss-label mb-1">Masukkan 4-Digit PIN Pasien *</label>
                  <input
                    required
                    type="text"
                    maxLength={6}
                    value={actionModal.pin}
                    onChange={(e) => setActionModal({ ...actionModal, pin: e.target.value })}
                    placeholder="cth: 4821"
                    className="w-full px-3 py-3 text-lg font-mono font-bold tracking-[0.3em] text-center border border-slate-300"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Minta 4-digit PIN kedatangan dari pasien/pendamping setibanya di lokasi untuk membuka status Berlangsung.
                  </p>
                </div>
              )}

              {actionModal.type === 'complete' && (
                <div>
                  <label className="block swiss-label mb-1">Catatan Tindakan, Tanda Vital & Edukasi *</label>
                  <textarea
                    required
                    rows={4}
                    value={actionModal.notes}
                    onChange={(e) => setActionModal({ ...actionModal, notes: e.target.value })}
                    placeholder="cth: TD 120/80 mmHg, tindakan selesai baik, edukasi minum obat & tanda bahaya kontrol ulang."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Sebagai kewajiban mutu layanan, setiap kunjungan wajib memiliki ringkasan tindakan atau sesi AI Co-Pilot sebelum diselesaikan.
                  </p>
                </div>
              )}

              {actionModal.type === 'reschedule' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block swiss-label mb-1">Tanggal Pengganti *</label>
                      <input
                        type="date"
                        required
                        value={actionModal.scheduled_date || ''}
                        onChange={(e) => setActionModal({ ...actionModal, scheduled_date: e.target.value })}
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">Jam Pengganti *</label>
                      <input
                        type="time"
                        required
                        value={actionModal.scheduled_time || ''}
                        onChange={(e) => setActionModal({ ...actionModal, scheduled_time: e.target.value })}
                        className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block swiss-label mb-1">Catatan Penyesuaian (Opsional)</label>
                    <textarea
                      rows={2}
                      value={actionModal.notes}
                      onChange={(e) => setActionModal({ ...actionModal, notes: e.target.value })}
                      placeholder="cth: Jam sebelumnya bentrok tindakan darurat, digeser ke jam tersebut."
                      className="w-full px-3 py-2 text-sm border border-slate-300"
                    />
                  </div>
                </div>
              )}

              {actionModal.type === 'noshow' && (
                <div>
                  <label className="block swiss-label mb-1">Catatan Ketidakhadiran (Tampil ke Pasien)</label>
                  <textarea
                    rows={3}
                    value={actionModal.notes}
                    onChange={(e) => setActionModal({ ...actionModal, notes: e.target.value })}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-xs font-bold uppercase tracking-wider cursor-pointer min-h-[44px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className={`px-5 py-2.5 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer min-h-[44px] ${
                    actionModal.type === 'reject'
                      ? 'bg-red-700 hover:bg-red-800'
                      : actionModal.type === 'noshow'
                        ? 'bg-orange-700 hover:bg-orange-800'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {submittingAction && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {actionModal.type === 'reject' && 'Konfirmasi Tolak'}
                    {actionModal.type === 'checkin' && 'Verifikasi & Mulai'}
                    {actionModal.type === 'complete' && 'Simpan & Selesaikan'}
                    {actionModal.type === 'reschedule' && 'Simpan Jadwal Baru'}
                    {actionModal.type === 'noshow' && 'Tandai No-Show'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Layar Ruang Tunggu (Simple Queue Display Modal + Fullscreen & Speech) */}
      {waitingRoomOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 ${waitingFullscreen ? 'p-0' : 'p-4'}`}>
          <div className={`bg-white w-full border border-slate-900 shadow-2xl overflow-hidden ${waitingFullscreen ? 'h-full flex flex-col' : 'max-w-4xl'}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-slate-300 bg-slate-900 text-white">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">
                  Layar Antrean Ruang Tunggu • {todayDateStr}
                </p>
                <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
                  {provider?.name || 'Praktek Klinik'}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSpeechEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-bold uppercase tracking-wider cursor-pointer ${
                    speechEnabled
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-600 bg-slate-800 text-slate-300'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{speechEnabled ? 'Suara Aktif' : 'Suara Mati'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWaitingFullscreen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-600 bg-slate-800 hover:bg-white hover:text-slate-900 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  {waitingFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  <span>{waitingFullscreen ? 'Normal' : 'Layar Penuh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaitingFullscreen(false);
                    setWaitingRoomOpen(false);
                  }}
                  className="px-3 py-2 border border-slate-600 bg-slate-800 hover:bg-white hover:text-slate-900 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Tutup Layar
                </button>
              </div>
            </div>

            <div className={`grid grid-cols-1 md:grid-cols-12 bg-slate-300 gap-px ${waitingFullscreen ? 'flex-1' : ''}`}>
              <div className="md:col-span-6 bg-emerald-700 text-white p-8 flex flex-col items-center justify-center text-center min-h-[260px]">
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-emerald-200">
                  Sedang Dipanggil / Diperiksa
                </span>
                {calledBooking ? (
                  <>
                    <div className="text-5xl sm:text-6xl font-mono font-black tracking-tight my-4 swiss-tabular">
                      {calledBooking.queue_number || 'KLINIK'}
                    </div>
                    <p className="text-xl font-extrabold">{calledBooking.patient_name}</p>
                    <p className="text-xs text-emerald-100 mt-1">
                      {calledBooking.services?.title || 'Konsultasi Umum'}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-emerald-100 mt-4">Belum ada antrean aktif hari ini.</p>
                )}
              </div>

              <div className="md:col-span-6 bg-white p-6 space-y-3 max-h-[380px] overflow-y-auto">
                <h4 className="swiss-label text-slate-600">Daftar Antrean Berikutnya ({waitingQueue.length})</h4>
                {waitingQueue.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">Antrean kosong untuk hari ini.</p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200">
                    {waitingQueue.map((q) => {
                      const isCurrent = calledBooking?.id === q.id;
                      return (
                        <div
                          key={q.id}
                          className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                            isCurrent ? 'bg-emerald-50' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="px-2.5 py-1 bg-slate-900 text-white font-mono text-xs font-bold shrink-0">
                              {q.queue_number || '-'}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 truncate">{q.patient_name}</p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {q.scheduled_time} • {BOOKING_STATUS_META[q.status]?.label}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCallPatient(q)}
                            className={`px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider border cursor-pointer shrink-0 ${
                              isCurrent
                                ? 'bg-emerald-700 text-white border-emerald-800'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-900 hover:text-white'
                            }`}
                          >
                            {isCurrent ? 'Aktif' : 'Panggil'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {reportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-md border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Laporkan Masalah ke Admin Platform
              </h3>
              <button
                type="button"
                onClick={() => setReportModal(null)}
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
                    target_provider_id: provider?.id || null,
                    booking_id: reportModal.id,
                    category: reportCategory,
                    description: reportDesc
                  });
                  setReportModal(null);
                  showToast('Laporan telah dikirim ke Admin Platform.');
                } catch (err) {
                  uiAlert(err.message);
                } finally {
                  setSubmittingReport(false);
                }
              }}
              className="p-5 space-y-3"
            >
              <p className="text-xs text-slate-600">
                Booking: <strong>{reportModal.patient_name}</strong> ({reportModal.scheduled_date})
              </p>
              <div>
                <label className="block swiss-label mb-1">Kategori Laporan</label>
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 bg-white"
                >
                  <option value="Pasien Bermasalah / No-Show Berulang">Pasien Bermasalah / No-Show Berulang</option>
                  <option value="Alamat Fiktif / Keamanan Homecare">Alamat Fiktif / Keamanan Lokasi Homecare</option>
                  <option value="Sengketa Pembayaran">Sengketa Pembayaran</option>
                  <option value="Kendala Teknis Platform">Kendala Teknis Platform</option>
                </select>
              </div>
              <div>
                <label className="block swiss-label mb-1">Uraian Kejadian *</label>
                <textarea
                  required
                  rows={3}
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  placeholder="Jelaskan kronologi masalah untuk ditindaklanjuti Admin Platform..."
                  className="w-full px-3 py-2 text-sm border border-slate-300"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReport}
                className="w-full py-2.5 bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                {submittingReport ? 'Mengirim...' : 'Kirim Laporan'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
