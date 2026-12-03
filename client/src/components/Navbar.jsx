import React, { useState, useRef, useEffect } from 'react';
import {
  HeartPulse,
  Search,
  CalendarCheck,
  Building2,
  Stethoscope,
  LogIn,
  LogOut,
  UserCheck,
  Bell,
  CheckCheck,
  ShieldCheck
} from 'lucide-react';

export default function Navbar({
  activeTab,
  onChangeTab,
  auth,
  onOpenAuth,
  onLogout,
  notifications = [],
  unreadCount = 0,
  onRefreshNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);
  const role = auth?.profile?.role || null;
  const isPractitioner = role === 'clinic' || role === 'homecare';

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const navItems = [
    { id: 'directory', label: 'Direktori', fullLabel: 'Direktori Layanan', icon: Search, visible: true },
    { id: 'patient', label: 'Booking', fullLabel: 'Booking Saya', icon: CalendarCheck, visible: role === 'patient' },
    { id: 'provider', label: 'Manajemen', fullLabel: 'Dashboard Praktek', icon: Building2, visible: isPractitioner },
    { id: 'copilot', label: 'Co-Pilot', fullLabel: 'Clinical Co-Pilot AI', icon: Stethoscope, visible: isPractitioner },
    { id: 'admin', label: 'Admin', fullLabel: 'Admin Platform', icon: ShieldCheck, visible: role === 'admin' }
  ].filter((item) => item.visible);

  return (
    <>
      <header className="bg-white border-b border-slate-300 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            onClick={() => onChangeTab('directory')}
            className="flex items-center gap-3 text-left cursor-pointer shrink-0 min-h-[44px]"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-emerald-700 text-white flex items-center justify-center border border-emerald-900">
              <HeartPulse className="w-5 h-5 sm:w-5 sm:h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight uppercase">
                  HolistiCare
                </span>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-[0.1em] bg-emerald-50 text-emerald-800 px-2 py-0.5 border border-emerald-300">
                  Klinik & Homecare
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden md:block tracking-wide">
                Manajemen Klinik, Praktek Dokter, Terapi & Nakes Lokal
              </p>
            </div>
          </button>

          {/* Desktop / Tablet Swiss Grid Navigation */}
          <nav className="hidden md:flex items-stretch border border-slate-300 bg-slate-100 divide-x divide-slate-300">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeTab(item.id)}
                  className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-[0.05em] transition-colors cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.fullLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Auth Controls + Notification Center */}
          <div className="flex items-center gap-2 shrink-0">
            {auth?.user ? (
              <div className="flex items-center border border-slate-300 divide-x divide-slate-300 bg-white">
                {/* Notification Bell Dropdown */}
                <div ref={notifRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !notifOpen;
                      setNotifOpen(next);
                      if (next && onRefreshNotifications) onRefreshNotifications();
                    }}
                    title="Pusat Notifikasi"
                    className="relative flex items-center justify-center px-3 py-2 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 text-[10px] font-mono font-bold bg-rose-600 text-white leading-none swiss-tabular">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-24px)] sm:w-96 bg-white border border-slate-900 shadow-2xl z-50 overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-300 bg-slate-50">
                        <div>
                          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900 block">
                            Pusat Notifikasi
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {unreadCount > 0 ? `${unreadCount} belum dibaca` : 'Semua terbaca'}
                          </span>
                        </div>
                        {unreadCount > 0 && onMarkAllNotificationsRead && (
                          <button
                            type="button"
                            onClick={onMarkAllNotificationsRead}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-[10px] font-bold uppercase tracking-wider text-slate-700 cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" />
                            <span>Tandai Dibaca</span>
                          </button>
                        )}
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-200">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-500">
                            Belum ada notifikasi terbaru.
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (!n.is_read && onMarkNotificationRead) {
                                  onMarkNotificationRead(n.id);
                                }
                                if (
                                  n.target_tab &&
                                  ((n.target_tab === 'patient' && role === 'patient') ||
                                    (n.target_tab === 'provider' && isPractitioner) ||
                                    (n.target_tab === 'admin' && role === 'admin'))
                                ) {
                                  onChangeTab(n.target_tab);
                                }
                                setNotifOpen(false);
                              }}
                              className={`w-full text-left px-4 py-3 space-y-1 transition-colors cursor-pointer ${
                                n.is_read ? 'bg-white hover:bg-slate-50' : 'bg-emerald-50/70 hover:bg-emerald-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                                  {!n.is_read && <span className="w-2 h-2 bg-emerald-600 inline-block shrink-0" />}
                                  <span>{n.title}</span>
                                </span>
                                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                  {n.created_at
                                    ? new Date(n.created_at).toLocaleTimeString('id-ID', {
                                        hour: '2-digit',
                                        minute: '2-digit'
                                      })
                                    : ''}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed">{n.message}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-emerald-50/70 text-xs min-h-[40px]">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <div className="leading-tight">
                    <div className="font-bold text-slate-900 max-w-[130px] truncate">
                      {auth.profile?.full_name || auth.user.email}
                    </div>
                    <div className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider">
                      {role === 'admin'
                        ? 'Admin Platform'
                        : role === 'clinic'
                          ? 'Klinik / Dokter'
                          : role === 'homecare'
                            ? 'Perawat / Bidan'
                            : 'Pasien'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  title="Keluar"
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-700 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer min-h-[40px]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] text-white bg-emerald-700 hover:bg-emerald-800 border border-emerald-900 transition-colors cursor-pointer min-h-[44px]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk / Daftar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Swiss 1px Grid) */}
      {navItems.length > 1 && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-300 grid grid-flow-col auto-cols-fr divide-x divide-slate-300 pb-[env(safe-area-inset-bottom)]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer min-h-[52px] ${
                  active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
