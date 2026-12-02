import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import PublicDirectory from './components/PublicDirectory';
import PatientDashboard from './components/PatientDashboard';
import ProviderDashboard from './components/ProviderDashboard';
import ClinicalCopilotView from './components/ClinicalCopilotView';
import AuthModal from './components/AuthModal';
import { getSavedAuth, clearAuthSession, apiGetMe, saveAuthSession } from './services/api';

export default function App() {
  const [auth, setAuth] = useState(() => getSavedAuth());
  const [activeTab, setActiveTab] = useState('directory');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [pendingBookingForCopilot, setPendingBookingForCopilot] = useState(null);
  const [pendingInvoiceBookingId, setPendingInvoiceBookingId] = useState(null);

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
      })
      .catch(() => {
        clearAuthSession();
        setAuth(null);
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
      />

      <div className="flex-1 flex flex-col min-w-0 w-full">
        {activeTab === 'directory' && (
          <PublicDirectory
            auth={auth}
            onOpenAuth={() => setIsAuthOpen(true)}
            onBookingCreated={() => {
              if (role === 'patient') setActiveTab('patient');
            }}
          />
        )}

        {activeTab === 'patient' && role === 'patient' && (
          <PatientDashboard />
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
