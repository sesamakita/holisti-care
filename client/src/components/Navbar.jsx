import React from 'react';
import {
  HeartPulse,
  Search,
  CalendarCheck,
  Building2,
  Stethoscope,
  LogIn,
  LogOut,
  UserCheck
} from 'lucide-react';

export default function Navbar({
  activeTab,
  onChangeTab,
  auth,
  onOpenAuth,
  onLogout
}) {
  const role = auth?.profile?.role || null;
  const isPractitioner = role === 'clinic' || role === 'homecare';

  const navItems = [
    { id: 'directory', label: 'Direktori', fullLabel: 'Direktori Layanan', icon: Search, visible: true },
    { id: 'patient', label: 'Booking', fullLabel: 'Booking Saya', icon: CalendarCheck, visible: role === 'patient' },
    { id: 'provider', label: 'Manajemen', fullLabel: 'Dashboard Praktek', icon: Building2, visible: isPractitioner },
    { id: 'copilot', label: 'Co-Pilot', fullLabel: 'Clinical Co-Pilot AI', icon: Stethoscope, visible: isPractitioner }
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

          {/* Auth Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {auth?.user ? (
              <div className="flex items-center border border-slate-300 divide-x divide-slate-300 bg-white">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-emerald-50/70 text-xs min-h-[40px]">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <div className="leading-tight">
                    <div className="font-bold text-slate-900 max-w-[130px] truncate">
                      {auth.profile?.full_name || auth.user.email}
                    </div>
                    <div className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider">
                      {role === 'clinic' ? 'Klinik / Dokter' : role === 'homecare' ? 'Perawat / Bidan' : 'Pasien'}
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
