import React, { useState, useMemo } from 'react';
import { 
  findMatchingPoint, ANATOMICAL_POINTS_DB 
} from '../data/bodyPointsData.js';
import { 
  RotateCw, Info, Activity, Sparkles, Eye, CheckCircle2, 
  MapPin, X, ChevronRight, Layers, Crosshair, HelpCircle
} from 'lucide-react';

export default function BodyMapVisualizer({ bekamPoints = [], akupunkturPoints = [] }) {
  const [currentView, setCurrentView] = useState('posterior'); // 'anterior' | 'posterior'
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'bekam' | 'akupunktur'
  const [imageLoaded, setImageLoaded] = useState(true);

  // Kumpulkan semua titik aktif dari rekomendasi AI
  const activePointsList = useMemo(() => {
    const list = [];
    const seenIds = new Set();

    // 1. Proses titik bekam
    bekamPoints.forEach((p) => {
      const query = typeof p === 'string' ? p : `${p.kodeAtauNama || ''} ${p.lokasi || ''}`;
      const matched = findMatchingPoint(query);
      if (matched && !seenIds.has(matched.id + '_bekam')) {
        seenIds.add(matched.id + '_bekam');
        list.push({
          ...matched,
          sourceType: 'bekam',
          originalData: p,
          customKhasiat: p.khasiat || matched.khasiat,
          customLokasi: p.lokasi || matched.lokasi
        });
      }
    });

    // 2. Proses titik akupunktur
    akupunkturPoints.forEach((p) => {
      const query = typeof p === 'string' ? p : `${p.kode || ''} ${p.nama || ''} ${p.lokasi || ''}`;
      const matched = findMatchingPoint(query);
      if (matched && !seenIds.has(matched.id + '_akupunktur')) {
        seenIds.add(matched.id + '_akupunktur');
        list.push({
          ...matched,
          sourceType: 'akupunktur',
          originalData: p,
          customKhasiat: p.khasiat || matched.khasiat,
          customLokasi: p.lokasi || matched.lokasi
        });
      }
    });

    return list;
  }, [bekamPoints, akupunkturPoints]);

  // Filter berdasarkan view saat ini (anterior / posterior) dan tipe terapi
  const visiblePoints = useMemo(() => {
    return activePointsList.filter((pt) => {
      const matchView = pt.view === 'both' || pt.view === currentView;
      const matchFilter = filterType === 'all' || pt.sourceType === filterType;
      return matchView && matchFilter;
    });
  }, [activePointsList, currentView, filterType]);

  // Otomatis pilih titik pertama jika ada dan belum ada yang dipilih
  React.useEffect(() => {
    if (visiblePoints.length > 0 && !selectedPoint) {
      setSelectedPoint(visiblePoints[0]);
    }
  }, [visiblePoints, selectedPoint]);

  const currentImagePath = currentView === 'anterior' ? '/anatomy/body_anterior.jpg' : '/anatomy/body_posterior.jpg';

  return (
    <div className="bg-slate-950 text-white rounded-none p-4 md:p-6 border border-slate-800 shadow-2xl overflow-hidden">
      
      {/* Header Visualizer */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-none bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Crosshair className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Peta Anatomi 3D Tubuh & Titik Terapi
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-none bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Atlas Medis Realistis
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Visualisasi titik interaktif berbasis anatomi tubuh manusia nyata
              </p>
            </div>
          </div>
        </div>

        {/* View Switcher: Tampak Depan / Belakang */}
        <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-none border border-slate-700/80 text-xs self-stretch sm:self-auto justify-center">
          <button
            onClick={() => setCurrentView('anterior')}
            className={`px-3.5 py-1.5 rounded-none font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              currentView === 'anterior'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <span>Tampak Depan</span>
            <span className="text-[10px] opacity-75 font-normal">(Anterior)</span>
          </button>

          <button
            onClick={() => setCurrentView('posterior')}
            className={`px-3.5 py-1.5 rounded-none font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              currentView === 'posterior'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <span>Tampak Belakang</span>
            <span className="text-[10px] opacity-75 font-normal">(Posterior)</span>
          </button>
        </div>
      </div>

      {/* Main Visualizer Area: Grid Tubuh Realistis + Panel Info */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-5">
        
        {/* Kolom Kiri: Kanvas Tubuh Realistis 3D */}
        <div className="md:col-span-6 lg:col-span-5 flex flex-col items-center">
          
          {/* Sub Filter: Semua / Bekam / Akupunktur */}
          <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-none border border-slate-800 text-[11px] mb-3 w-full justify-center">
            <button
              onClick={() => setFilterType('all')}
              className={`px-2.5 py-1 rounded-none transition-all cursor-pointer ${
                filterType === 'all' ? 'bg-slate-700 text-white font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Semua ({activePointsList.length})
            </button>
            <button
              onClick={() => setFilterType('bekam')}
              className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                filterType === 'bekam' ? 'bg-rose-600 text-white font-bold shadow-xs' : 'text-rose-400 hover:text-rose-300'
              }`}
            >
              <Activity className="w-3 h-3" /> Bekam
            </button>
            <button
              onClick={() => setFilterType('akupunktur')}
              className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                filterType === 'akupunktur' ? 'bg-purple-600 text-white font-bold shadow-xs' : 'text-purple-400 hover:text-purple-300'
              }`}
            >
              <Sparkles className="w-3 h-3" /> Akupunktur
            </button>
          </div>

          {/* Kanvas Tubuh Realistis */}
          <div className="relative w-full max-w-[280px] h-[480px] bg-slate-950 rounded-none border border-slate-800 p-1 flex items-center justify-center select-none shadow-2xl overflow-hidden group">
            
            {/* Gambar Anatomi Medis 3D Realistis */}
            <img
              src={currentImagePath}
              alt={`Anatomi Tubuh 3D ${currentView === 'anterior' ? 'Tampak Depan' : 'Tampak Belakang'}`}
              className="w-full h-full object-contain pointer-events-none select-none rounded-none brightness-95 contrast-105 transition-all duration-300"
              onError={() => setImageLoaded(false)}
            />

            {/* Grid Medis Halus di Balik Gambar */}
            <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

            {/* PIN MARKER DINAMIS (OVERLAY DI ATAS TUBUH REALISTIS) */}
            {visiblePoints.map((pt) => {
              const isSelected = selectedPoint?.id === pt.id;
              const isBekam = pt.sourceType === 'bekam';

              // Styling Pin Marker Medis Bercahaya
              const baseMarkerClass = isBekam
                ? 'bg-rose-600/90 text-white border border-rose-300 shadow-[0_0_14px_rgba(244,63,94,0.95)]'
                : 'bg-purple-600/90 text-white border border-purple-300 shadow-[0_0_14px_rgba(168,85,247,0.95)]';

              const renderPin = (coord, label, keySuffix = '') => (
                <button
                  key={`${pt.id}-${keySuffix}`}
                  onClick={() => setSelectedPoint(pt)}
                  style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-none flex items-center justify-center transition-all cursor-pointer z-30 ${baseMarkerClass} ${
                    isSelected 
                      ? 'scale-140 ring-2 ring-white ring-offset-1 ring-offset-slate-950 animate-pulse z-40' 
                      : 'hover:scale-130 opacity-95'
                  }`}
                  title={`${pt.name} ${label ? `(${label})` : ''}`}
                >
                  <span className="text-[7.5px] font-black leading-none pointer-events-none">
                    {isBekam ? '●' : '✦'}
                  </span>

                  {/* Halo Ring Animasi untuk Titik Terpilih */}
                  {isSelected && (
                    <span className={`absolute inset-0 rounded-none animate-ping opacity-60 ${
                      isBekam ? 'bg-rose-500' : 'bg-purple-500'
                    }`} />
                  )}
                </button>
              );

              // Jika titik berpasangan (kiri & kanan)
              if (pt.pairs && pt.pairs.length > 0) {
                return (
                  <React.Fragment key={pt.id}>
                    {pt.pairs.map((coord, cIdx) => renderPin(coord, coord.label, cIdx))}
                  </React.Fragment>
                );
              }

              // Jika titik tunggal
              return renderPin({ x: pt.x, y: pt.y }, null);
            })}

            {/* Watermark Sudut Pandang */}
            <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-none bg-slate-950/80 backdrop-blur-xs text-[10px] text-slate-300 font-mono border border-slate-800 shadow-md">
              {currentView === 'anterior' ? 'ANTERIOR (DEPAN)' : 'POSTERIOR (BELAKANG)'}
            </div>
          </div>

          {/* Legenda Indikator */}
          <div className="flex items-center gap-5 text-xs text-slate-400 mt-3 bg-slate-900/80 px-4 py-2 rounded-none border border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-none bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)] border border-rose-200" />
              <span className="font-medium text-slate-300">Kop Bekam</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-none bg-purple-500 shadow-[0_0_8px_rgba(168,85,247,0.8)] border border-purple-200" />
              <span className="font-medium text-slate-300">Titik Akupunktur</span>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Detail Titik Terpilih + Navigasi Daftar Titik */}
        <div className="md:col-span-6 lg:col-span-7 flex flex-col justify-between space-y-4">
          
          {/* Panel Detail Titik yang Sedang Diklik / Aktif */}
          {selectedPoint ? (
            <div className="p-4 rounded-none bg-slate-900/90 border border-slate-700/80 shadow-lg animate-in fade-in duration-200">
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <span className={`w-8 h-8 rounded-none flex items-center justify-center text-sm font-bold shadow-md ${
                    selectedPoint.sourceType === 'bekam' 
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 shadow-rose-900/20' 
                      : 'bg-purple-500/20 text-purple-400 border border-purple-500/40 shadow-purple-900/20'
                  }`}>
                    {selectedPoint.sourceType === 'bekam' ? <Activity className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-white tracking-wide">{selectedPoint.name}</h4>
                    <span className="text-[11px] font-mono text-slate-400">
                      Kode: <span className="text-blue-400 font-bold">{selectedPoint.id}</span> • {selectedPoint.sourceType === 'bekam' ? 'Terapi Bekam (Al-Hijamah)' : 'Akupunktur Standar WHO'}
                    </span>
                  </div>
                </div>

                <span className="text-[10px] px-2.5 py-1 rounded-none bg-slate-800 text-slate-300 font-medium border border-slate-700">
                  {selectedPoint.view === 'both' ? 'Depan & Belakang' : selectedPoint.view === 'anterior' ? 'Tampak Depan' : 'Tampak Belakang'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-none bg-slate-950/70 border border-slate-800">
                  <span className="text-[11px] font-bold text-slate-300 block mb-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-blue-400" /> Patokan Anatomi Presisi:
                  </span>
                  <p className="text-slate-300 leading-relaxed text-xs">{selectedPoint.customLokasi || selectedPoint.lokasi}</p>
                </div>

                <div className="p-3 rounded-none bg-emerald-950/30 border border-emerald-800/40">
                  <span className="text-[11px] font-bold text-emerald-400 block mb-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Khasiat & Indikasi Klinis:
                  </span>
                  <p className="text-emerald-200 leading-relaxed text-xs">{selectedPoint.customKhasiat || selectedPoint.khasiat}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-none bg-slate-900/50 border border-slate-800 text-center text-slate-400 text-xs">
              <Crosshair className="w-8 h-8 text-slate-600 mx-auto mb-2 animate-spin-slow" />
              Pilih salah satu pin titik pada gambar tubuh 3D untuk melihat panduan lokasi anatomi dan khasiat terapinya.
            </div>
          )}

          {/* Daftar Cepat Titik yang Direkomendasikan */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                Daftar Titik Rekomendasi ({activePointsList.length} Titik):
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {visiblePoints.length} aktif di tampilan ini
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-[180px] overflow-y-auto pr-1">
              {activePointsList.map((pt) => {
                const isSelected = selectedPoint?.id === pt.id;
                const isBekam = pt.sourceType === 'bekam';
                const isVisible = pt.view === 'both' || pt.view === currentView;

                return (
                  <button
                    key={`${pt.id}-${pt.sourceType}`}
                    onClick={() => {
                      setSelectedPoint(pt);
                      // Jika titik berada di sudut pandang yang berlawanan, otomatis ganti view
                      if (pt.view !== 'both' && pt.view !== currentView) {
                        setCurrentView(pt.view);
                      }
                    }}
                    className={`p-2.5 rounded-none text-left text-xs transition-all cursor-pointer border flex items-center justify-between shadow-2xs ${
                      isSelected
                        ? isBekam
                          ? 'bg-rose-950/80 border-rose-500 text-white shadow-md shadow-rose-900/30'
                          : 'bg-purple-950/80 border-purple-500 text-white shadow-md shadow-purple-900/30'
                        : isVisible
                        ? 'bg-slate-900/90 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-700'
                        : 'bg-slate-950/60 border-slate-900 text-slate-500 hover:text-slate-400'
                    }`}
                  >
                    <div className="truncate mr-2">
                      <span className="font-bold block truncate text-slate-100">{pt.id}</span>
                      <span className="text-[10px] opacity-75 truncate block">
                        {pt.name.split('(')[1]?.replace(')', '') || pt.name}
                      </span>
                    </div>
                    <span className={`w-2.5 h-2.5 rounded-none shrink-0 ${
                      isBekam 
                        ? 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]' 
                        : 'bg-purple-500 shadow-[0_0_6px_rgba(168,85,247,0.8)]'
                    }`} />
                  </button>
                );
              })}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
