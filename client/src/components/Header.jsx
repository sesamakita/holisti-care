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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 border border-rose-200 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-rose-600"></span>
            Tanda Bahaya (IGD)
          </span>
        );
      case 'urgent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700 border border-amber-200">
            <span className="w-2 h-2 rounded-full bg-amber-600"></span>
            Perhatian Khusus
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
            Anamnesis Rutin
          </span>
        );
    }
  };

  return (
    <div className="bg-white border-b border-slate-200 shadow-2xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {/* Sub-brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-800 tracking-tight">Clinical Co-Pilot AI</h2>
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
            <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <span>Giliran: <strong>ke-{sessionTurn}</strong></span>
            </div>
          )}

          <button
            onClick={onOpenPatients}
            title="Buka Direktori Data Pasien"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Users className="w-3.5 h-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Data Pasien</span>
          </button>

          <button
            onClick={onOpenHistory}
            title="Buka Riwayat Rekam Medis"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <History className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">Riwayat</span>
          </button>

          <button
            onClick={onNewSession}
            title="Mulai Sesi Konsultasi Baru"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sesi Baru</span>
          </button>

          <button
            onClick={onOpenSettings}
            title="Pengaturan API & Model"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden md:inline">API</span>
          </button>
        </div>
      </div>
    </div>
  );
}
