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
    { id: 'directory', label: 'Direktori', fullLabel: 'Direktori Klinik & Homecare', icon: Search, visible: true },
    { id: 'patient', label: 'Booking Saya', fullLabel: 'Booking & Kunjungan Saya', icon: CalendarCheck, visible: role === 'patient' },
    { id: 'provider', label: 'Manajemen', fullLabel: 'Dashboard Praktek', icon: Building2, visible: isPractitioner },
    { id: 'copilot', label: 'AI Co-Pilot', fullLabel: 'Clinical Co-Pilot AI', icon: Stethoscope, visible: isPractitioner }
  ].filter((item) => item.visible);

  return (
    <>
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            onClick={() => onChangeTab('directory')}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm shadow-emerald-200">
              <HeartPulse className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">HolistiCare</span>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full border border-emerald-200">
                  Klinik & Homecare
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden md:block">
                Ekosistem Klinik, Praktek Dokter, Terapi & Perawat/Bidan Lokal
              </p>
            </div>
          </button>

          {/* Desktop / Tablet Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/80">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-emerald-700 shadow-xs border border-slate-200/60'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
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
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <div className="leading-tight">
                    <div className="font-bold text-slate-800 max-w-[130px] truncate">
                      {auth.profile?.full_name || auth.user.email}
                    </div>
                    <div className="text-[10px] text-emerald-700 font-semibold uppercase">
                      {role === 'clinic' ? 'Klinik / Dokter' : role === 'homecare' ? 'Perawat / Bidan' : 'Pasien'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={onLogout}
                  title="Keluar"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Masuk / Daftar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Android / Small Tablet) */}
      {navItems.length > 1 && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around shadow-lg pb-[max(0.375rem,env(safe-area-inset-bottom))]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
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
