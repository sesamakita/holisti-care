import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import PublicDirectory from './components/PublicDirectory';
import PatientDashboard from './components/PatientDashboard';
import ProviderDashboard from './components/ProviderDashboard';
import ClinicalCopilotView from './components/ClinicalCopilotView';
import AuthModal from './components/AuthModal';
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

  const handleAuthSuccess = (res) => {
    const nextAuth = {
      access_token: res.session?.access_token || getSavedAuth()?.access_token,
      user: res.user,
      profile: res.profile,
      provider: res.provider || null
    };
    setAuth(nextAuth);

    const role = res.profile?.role;
    if (role === 'clinic' || role === 'homecare') {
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
          />
        )}
      </div>

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
