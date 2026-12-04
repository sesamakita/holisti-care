import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import PublicDirectory from './components/PublicDirectory';
import PatientDashboard from './components/PatientDashboard';
import ProviderDashboard from './components/ProviderDashboard';
import ClinicalCopilotView from './components/ClinicalCopilotView';
import AdminDashboard from './components/AdminDashboard';
import AuthModal from './components/AuthModal';
import { X } from 'lucide-react';
import {
  getSavedAuth,
  clearAuthSession,
  apiGetMe,
  saveAuthSession,
  apiGetNotifications,
  apiMarkNotificationRead,
  apiMarkAllNotificationsRead
} from './services/api';

export default function App() {
  const [auth, setAuth] = useState(() => getSavedAuth());
  const [activeTab, setActiveTab] = useState('directory');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [pendingBookingForCopilot, setPendingBookingForCopilot] = useState(null);
  const [pendingInvoiceBookingId, setPendingInvoiceBookingId] = useState(null);
  const [legalDocModal, setLegalDocModal] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    if (!getSavedAuth()?.access_token) return;
    try {
      const res = await apiGetNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Non-blocking background sync
    }
  }, []);

  // Validasi token tersimpan saat aplikasi dimuat
  useEffect(() => {
    const saved = getSavedAuth();
    if (!saved?.access_token) return;

    apiGetMe()
      .then((res) => {
        const nextAuth = {
          access_token: saved.access_token,
          user: res.user,
          profile: res.profile,
          provider: res.provider
        };
        saveAuthSession(nextAuth);
        setAuth(nextAuth);
        loadNotifications();
      })
      .catch(() => {
        clearAuthSession();
        setAuth(null);
      });
  }, [loadNotifications]);

  // Sinkronisasi berkala pusat notifikasi untuk semua user yang login
  useEffect(() => {
    if (!auth?.user) return undefined;
    loadNotifications();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadNotifications();
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [auth?.user, activeTab, loadNotifications]);

  const handleMarkNotificationRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await apiMarkNotificationRead(id);
    } catch {
      loadNotifications();
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await apiMarkAllNotificationsRead();
    } catch {
      loadNotifications();
    }
  };

  const handleProfileUpdated = (updatedProfile) => {
    setAuth((prev) => {
      if (!prev) return prev;
      const next = { ...prev, profile: updatedProfile };
      saveAuthSession({ ...getSavedAuth(), ...next });
      return next;
    });
  };

  const handleProviderCreditsChanged = useCallback((nextCredits) => {
    if (nextCredits === undefined || nextCredits === null) return;
    setAuth((prev) => {
      if (!prev?.provider) return prev;
      const next = { ...prev, provider: { ...prev.provider, ai_credits: nextCredits } };
      saveAuthSession({ ...getSavedAuth(), ...next });
      return next;
    });
  }, []);

  const handleAuthSuccess = (res) => {
    const nextAuth = {
      access_token: res.session?.access_token || getSavedAuth()?.access_token,
      user: res.user,
      profile: res.profile,
      provider: res.provider || null
    };
    setAuth(nextAuth);

    const role = res.profile?.role;
    if (role === 'admin') {
      setActiveTab('admin');
    } else if (role === 'clinic' || role === 'homecare') {
      setActiveTab('provider');
    } else if (role === 'patient') {
      setActiveTab('patient');
    } else {
      setActiveTab('directory');
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setAuth(null);
    setNotifications([]);
    setUnreadCount(0);
    setActiveTab('directory');
  };

  const handleStartCopilotFromBooking = (booking) => {
    setPendingBookingForCopilot(booking);
    setActiveTab('copilot');
  };

  const handleCompleteBookingAndInvoice = (bookingId) => {
    setPendingInvoiceBookingId(bookingId);
    setActiveTab('provider');
  };

  const role = auth?.profile?.role;
  const isPractitioner = role === 'clinic' || role === 'homecare';

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        auth={auth}
        onOpenAuth={() => setIsAuthOpen(true)}
        onLogout={handleLogout}
        notifications={notifications}
        unreadCount={unreadCount}
        onRefreshNotifications={loadNotifications}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      />

      <div className="flex-1 flex flex-col min-w-0 w-full">
        {activeTab === 'directory' && (
          <PublicDirectory
            auth={auth}
            onOpenAuth={() => setIsAuthOpen(true)}
            onBookingCreated={() => {
              loadNotifications();
              if (role === 'patient') setActiveTab('patient');
            }}
          />
        )}

        {activeTab === 'patient' && role === 'patient' && (
          <PatientDashboard
            auth={auth}
            onProfileUpdated={handleProfileUpdated}
            onRefreshNotifications={loadNotifications}
          />
        )}

        {activeTab === 'provider' && isPractitioner && (
          <ProviderDashboard
            auth={auth}
            onStartCopilotFromBooking={handleStartCopilotFromBooking}
            pendingInvoiceBookingId={pendingInvoiceBookingId}
            onClearPendingInvoiceBooking={() => setPendingInvoiceBookingId(null)}
          />
        )}

        {activeTab === 'copilot' && isPractitioner && (
          <ClinicalCopilotView
            pendingBooking={pendingBookingForCopilot}
            onClearPendingBooking={() => setPendingBookingForCopilot(null)}
            onCompleteBookingAndInvoice={handleCompleteBookingAndInvoice}
            initialCredits={auth?.provider?.ai_credits ?? null}
            onGoToCredits={() => setActiveTab('provider')}
            onCreditsChanged={handleProviderCreditsChanged}
          />
        )}

        {activeTab === 'admin' && role === 'admin' && <AdminDashboard />}
      </div>

      <footer className="bg-white border-t border-slate-300 py-4 px-4 sm:px-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <span className="font-semibold text-slate-700">
            LayananSehat Platform • Ekosistem Klinik, Praktik Mandiri & Homecare
          </span>
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold uppercase tracking-wider">
            <button
              type="button"
              onClick={() => setLegalDocModal('privacy')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Kebijakan Privasi (UU PDP)
            </button>
            <button
              type="button"
              onClick={() => setLegalDocModal('disclaimer')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Disclaimer Medis AI
            </button>
            <button
              type="button"
              onClick={() => setLegalDocModal('terms')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Syarat & Ketentuan
            </button>
          </div>
        </div>
      </footer>

      {legalDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4">
          <div className="bg-white w-full max-w-lg border border-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-300 bg-slate-50">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                {legalDocModal === 'privacy' && 'Kebijakan Privasi & Perlindungan Data Medis (UU PDP)'}
                {legalDocModal === 'disclaimer' && 'Disclaimer Medis & Penggunaan AI Co-Pilot'}
                {legalDocModal === 'terms' && 'Syarat & Ketentuan Platform LayananSehat'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDocModal(null)}
                className="w-8 h-8 flex items-center justify-center border border-slate-300 bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-xs text-slate-700 space-y-2.5 leading-relaxed max-h-[70vh] overflow-y-auto">
              {legalDocModal === 'privacy' && (
                <>
                  <p>
                    Data identitas, keluhan medis, riwayat alergi, tanda vital, dan catatan SOAP pasien dilindungi dengan isolasi akses berbasis akun (Row Level Security) dan hanya dapat diakses oleh pasien bersangkutan serta penyedia jasa yang menanganinya.
                  </p>
                  <p>
                    Penyedia jasa wajib menjaga kerahasiaan data pasien sesuai ketentuan peraturan perundang-undangan kesehatan dan Perlindungan Data Pribadi (UU PDP) yang berlaku.
                  </p>
                </>
              )}
              {legalDocModal === 'disclaimer' && (
                <>
                  <p>
                    Fitur <strong>Clinical Co-Pilot AI</strong> merupakan alat bantu dokumentasi dan penunjang keputusan klinis (<em>decision support</em>). Hasil analisis AI bukan merupakan diagnosis medis final atau pengganti pemeriksaan fisik langsung oleh tenaga kesehatan berwenang.
                  </p>
                  <p>
                    Seluruh keputusan klinis, resep, dan tindakan medis sepenuhnya menjadi tanggung jawab profesional tenaga kesehatan pemegang STR/SIP yang sah. Untuk kondisi gawat darurat, segera ke IGD terdekat atau hubungi <strong>119</strong>.
                  </p>
                </>
              )}
              {legalDocModal === 'terms' && (
                <>
                  <p>
                    Setiap mitra klinik dan tenaga kesehatan wajib memiliki izin praktik (STR/SIP) aktif yang diverifikasi oleh Admin Platform. Platform berhak menonaktifkan akun (<em>suspend</em>) apabila ditemukan pelanggaran kode etik, data palsu, atau laporan insiden terkonfirmasi.
                  </p>
                  <p>
                    Pemakaian sesi Clinical Co-Pilot AI menggunakan sistem Kredit AI (1 kredit per sesi anamnesis & SOAP) yang dapat diisi ulang melalui menu Kredit AI di Dashboard Praktek.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
