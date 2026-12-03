import React from 'react';
import { Activity, AlertTriangle, FileText, Sparkles, CheckCircle2 } from 'lucide-react';

export default function LiveSummaryPanel({
  liveAnalysis,
  urgencyLevel,
  isConcluded,
  onConclude,
  loadingConclude,
  therapyMode = 'adaptive',
  onChangeTherapyMode,
  hasSession = true
}) {
  const {
    identifiedSymptoms = [],
    redFlagDetected = false,
    redFlagDetails = null,
    confidenceScore = 0,
    currentHypotheses = []
  } = liveAnalysis || {};

  return (
    <aside className="w-full bg-white flex flex-col lg:h-full overflow-y-auto min-w-0">
      {/* Panel Title */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/60 sticky top-0 z-10 backdrop-blur-xs flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-800">Papan Pantau Medis</h2>
        </div>
        <span className="text-[11px] text-slate-500 font-medium bg-slate-200/60 px-2 py-0.5 rounded-none">
          Live Chart
        </span>
      </div>

      <div className="p-4 space-y-5 flex-1">
        {/* Red Flag Warning Box */}
        {redFlagDetected && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-none text-rose-800 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider">Perhatian: Red Flag Terdeteksi!</span>
            </div>
            <p className="text-xs text-rose-700 leading-relaxed">
              {redFlagDetails || 'Terdeteksi indikasi tanda bahaya klinis. Pasien disarankan segera dirujuk ke Instalasi Gawat Darurat (IGD).'}
            </p>
          </div>
        )}

        {/* Confidence Meter */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-none p-3.5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              Tingkat Keyakinan Anamnesis
            </span>
            <span className="font-bold text-blue-600">{confidenceScore}%</span>
          </div>
          <div className="w-full bg-slate-200 h-2 rounded-none overflow-hidden">
            <div
              className={`h-full transition-all duration-500 rounded-none ${
                confidenceScore >= 80 ? 'bg-emerald-500' : confidenceScore >= 50 ? 'bg-blue-500' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, confidenceScore))}%` }}
            ></div>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            {confidenceScore >= 80
              ? 'Data sudah sangat spesifik untuk perumusan diagnosis.'
              : confidenceScore >= 50
              ? 'Mengerucut, sedang memverifikasi pembeda klinis.'
              : 'Eksplorasi awal keluhan dan karakteristik gejala.'}
          </p>
        </div>

        {/* Symptoms Identified */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Gejala Terkonfirmasi ({identifiedSymptoms.length})
          </h3>
          {identifiedSymptoms.length === 0 ? (
            <div className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-none border border-dashed border-slate-200 text-center">
              Belum ada data gejala terkonfirmasi.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {identifiedSymptoms.map((symptom, idx) => (
                <span
                  key={idx}
                  className="text-xs font-medium bg-blue-50 text-blue-700 px-2.5 py-1 rounded-none border border-blue-200/60"
                >
                  {symptom}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Differential Diagnosis Hypotheses */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
            Dugaan Penyakit (Diferensial Diagnosis)
          </h3>
          {currentHypotheses.length === 0 ? (
            <div className="text-xs text-slate-400 italic p-3 bg-slate-50 rounded-none border border-dashed border-slate-200 text-center">
              Menunggu keluhan awal untuk memetakan diferensial diagnosis...
            </div>
          ) : (
            <div className="space-y-2.5">
              {currentHypotheses.map((item, idx) => (
                <div
                  key={idx}
                  className="bg-slate-50/90 border border-slate-200/90 rounded-none p-3 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-800">{item.disease}</span>
                    <span className="font-mono font-bold text-slate-700">{item.probability}%</span>
                  </div>
                  <div className="w-full bg-slate-200 h-1.5 rounded-none overflow-hidden mb-1.5">
                    <div
                      className="bg-blue-600 h-full rounded-none transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, Number(item.probability) || 0))}%` }}
                    ></div>
                  </div>
                  {item.reasoning && (
                    <p className="text-[11px] text-slate-500 leading-relaxed">{item.reasoning}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/80 space-y-2.5">
        {onChangeTherapyMode && (
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
              Mode Kedalaman Terapi SOAP
            </span>
            <div className="grid grid-cols-2 border border-slate-300 divide-x divide-slate-300 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onChangeTherapyMode('adaptive')}
                className={`py-2 px-2 cursor-pointer transition-colors ${
                  therapyMode === 'adaptive'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Sesuai Profesi (Cepat)
              </button>
              <button
                type="button"
                onClick={() => onChangeTherapyMode('integrative')}
                className={`py-2 px-2 cursor-pointer transition-colors ${
                  therapyMode === 'integrative'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                Integratif (4 Pilar)
              </button>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              {therapyMode === 'adaptive'
                ? 'Hemat kredit AI & lebih cepat (hanya pilar sesuai profesi Anda).'
                : 'Hasilkan Farmasi + Bekam + Akupunktur + Herbal lengkap (token lebih besar).'}
            </p>
          </div>
        )}

        <button
          onClick={onConclude}
          disabled={loadingConclude || !hasSession}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-none text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <FileText className="w-4 h-4" />
          <span>{loadingConclude ? 'Menyusun Resume SOAP...' : 'Buat Resume Medis (SOAP)'}</span>
        </button>
        <p className="text-[10px] text-center text-slate-400">
          Dapat diklik sewaktu-waktu jika nakes merasa data sudah cukup.
        </p>
      </div>
    </aside>
  );
}
