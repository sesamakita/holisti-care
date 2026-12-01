import React from 'react';
import { Stethoscope, Settings, RotateCcw, Activity, History, Users } from 'lucide-react';

export default function Header({
  onOpenSettings,
  onNewSession,
  onOpenHistory,
  onOpenPatients,
  sessionTurn,
  urgencyLevel
}) {
  const getUrgencyBadge = () => {
    switch (urgencyLevel) {
      case 'emergency':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-400 animate-pulse">
            <span className="w-2 h-2 bg-rose-600"></span>
            Tanda Bahaya (IGD)
          </span>
        );
      case 'urgent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-400">
            <span className="w-2 h-2 bg-amber-600"></span>
            Perhatian Khusus
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300">
            <span className="w-2 h-2 bg-emerald-600"></span>
            Anamnesis Rutin
          </span>
        );
    }
  };

  return (
    <div className="bg-white border-b border-slate-300">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Sub-brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-emerald-700 text-white flex items-center justify-center border border-emerald-900">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Clinical Co-Pilot AI
              </h2>
              {getUrgencyBadge()}
            </div>
            <p className="text-[11px] text-slate-500 hidden sm:block">
              Wawancara Anamnesis Terpimpin, BodyMap & Generator SOAP (Khusus Nakes)
            </p>
          </div>
        </div>

        {/* Status & Quick Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          {sessionTurn > 0 && (
            <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 border border-slate-300 font-mono">
              <Activity className="w-3.5 h-3.5 text-emerald-700" />
              <span>GILIRAN #{sessionTurn}</span>
            </div>
          )}

          <button
            onClick={onOpenPatients}
            title="Buka Direktori Data Pasien"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-800 bg-white hover:bg-slate-900 hover:text-white border border-slate-300 transition-colors cursor-pointer shrink-0 min-h-[38px]"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Data Pasien</span>
          </button>

          <button
            onClick={onOpenHistory}
            title="Buka Riwayat Rekam Medis"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 hover:bg-emerald-700 hover:text-white border border-emerald-300 transition-colors cursor-pointer shrink-0 min-h-[38px]"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Riwayat</span>
          </button>

          <button
            onClick={onNewSession}
            title="Mulai Sesi Konsultasi Baru"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white bg-emerald-700 hover:bg-emerald-800 border border-emerald-900 transition-colors cursor-pointer shrink-0 min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sesi Baru</span>
          </button>

          <button
            onClick={onOpenSettings}
            title="Pengaturan API & Model"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 bg-slate-100 hover:bg-slate-900 hover:text-white border border-slate-300 transition-colors cursor-pointer shrink-0 min-h-[38px]"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden md:inline">API</span>
          </button>
        </div>
      </div>
    </div>
  );
}
