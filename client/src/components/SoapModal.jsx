import React, { useState } from 'react';
import { 
  X, Copy, Check, Printer, FileText, Pill, Activity, 
  Sparkles, Leaf, ShieldAlert, AlertCircle, Info, Stethoscope, 
  ChevronRight, CalendarCheck, MapPin, Eye, EyeOff
} from 'lucide-react';
import BodyMapVisualizer from './BodyMapVisualizer.jsx';

export default function SoapModal({ isOpen, onClose, soapReport }) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'farmasi' | 'bekam' | 'akupunktur' | 'herbal'
  const [showBodyMap, setShowBodyMap] = useState(true);

  if (!isOpen || !soapReport) return null;

  const plan = soapReport.plan || {};
  const integratif = plan.terapiIntegratif;

  const handleCopy = () => {
    let text = `
REKAM MEDIS RESUME KLINIS (DOKTER AI)
=====================================
[S] SUBJECTIVE:
${soapReport.subjective || '-'}

[O] OBJECTIVE:
${soapReport.objective || '-'}

[A] ASSESSMENT:
${soapReport.assessment || '-'}

[P] PLAN & TERAPI INTEGRATIF:
- Pemeriksaan Penunjang: ${plan.diagnostik || '-'}
`;

    if (plan.keamananInteraksi) {
      text += `\n⚠️ ATURAN KEAMANAN & INTERAKSI OBAT-HERBAL:\n${plan.keamananInteraksi}\n`;
    }

    if (integratif) {
      if (integratif.farmasi) {
        text += `\n1. 💊 TERAPI FARMASI MEDIS:\n${integratif.farmasi.deskripsi || ''}\n`;
        (integratif.farmasi.daftarObat || []).forEach(o => {
          text += `  • ${o.nama} | Dosis: ${o.dosis} (${o.keterangan || '-'})\n`;
        });
      }

      if (integratif.bekam) {
        text += `\n2. 🩸 TERAPI BEKAM (AL-HIJAMAH):\nMetode: ${integratif.bekam.metode || '-'}\n`;
        (integratif.bekam.titik || []).forEach(t => {
          text += `  • [${t.kodeAtauNama}] Lokasi: ${t.lokasi} - Khasiat: ${t.khasiat}\n`;
        });
        if (integratif.bekam.catatanKhusus) text += `  Catatan: ${integratif.bekam.catatanKhusus}\n`;
      }

      if (integratif.akupunktur) {
        text += `\n3. 🪡 AKUPUNKTUR MEDIS:\nMetode: ${integratif.akupunktur.metode || '-'}\n`;
        (integratif.akupunktur.titik || []).forEach(t => {
          text += `  • [${t.kode} - ${t.nama}] Lokasi: ${t.lokasi} - Khasiat: ${t.khasiat}\n`;
        });
        if (integratif.akupunktur.catatanKhusus) text += `  Catatan: ${integratif.akupunktur.catatanKhusus}\n`;
      }

      if (integratif.herbal) {
        text += `\n4. 🌿 FITOFARMAKA & HERBAL (JAMU/SUNNAH):\n`;
        (integratif.herbal.resepRamuan || []).forEach(r => {
          text += `  • ${r.nama} (Takaran: ${r.takaran})\n    Pengolahan: ${r.caraPengolahan}\n    Aturan: ${r.aturanMinum}\n`;
        });
        if (integratif.herbal.suplemenTambahan) text += `  Suplemen: ${integratif.herbal.suplemenTambahan}\n`;
        if (integratif.herbal.pantangan) text += `  Pantangan: ${integratif.herbal.pantangan}\n`;
      }
    } else {
      text += `- Terapi Awal: ${plan.terapiAwal || '-'}\n`;
    }

    text += `
- Edukasi Pasien: ${plan.edukasiPasien || '-'}
- Kriteria Rujukan: ${plan.kriteriaRujukan || '-'}
=====================================
Waktu Resume: ${new Date().toLocaleString('id-ID')}
    `.trim();

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-4 overflow-y-auto">
      <div className="bg-white rounded-none shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-none bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">Resume Klinis & Terapi Integratif</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-700 rounded-none border border-blue-200 uppercase tracking-wider">
                  SOAP 4-Pilar
                </span>
              </div>
              <p className="text-xs text-slate-500">Evaluasi Anamnesis Terpadu (Farmasi, Bekam, Akupunktur, Herbal)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-none shadow-2xs transition-colors cursor-pointer"
              title="Salin seluruh resume rekam medis ke clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Tersalin!' : 'Salin Resume'}</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-none shadow-2xs transition-colors cursor-pointer"
              title="Cetak resume medis"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-none hover:bg-slate-200/60 transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 text-sm overflow-y-auto print:max-h-none print:overflow-visible">
          
          {/* [S] Subjective */}
          <div className="p-4 rounded-none bg-slate-50 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-blue-700 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-blue-100 flex items-center justify-center text-blue-700 font-black">S</span>
              Subjective (Keluhan Utama & Riwayat Pasien)
            </div>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{soapReport.subjective}</p>
          </div>

          {/* [O] Objective */}
          <div className="p-4 rounded-none bg-slate-50 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-indigo-700 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-indigo-100 flex items-center justify-center text-indigo-700 font-black">O</span>
              Objective (Temuan Klinis & Rekomendasi Pemeriksaan Fisik)
            </div>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{soapReport.objective}</p>
          </div>

          {/* [A] Assessment */}
          <div className="p-4 rounded-none bg-emerald-50/70 border border-emerald-200 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-emerald-800 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-emerald-200 flex items-center justify-center text-emerald-900 font-black">A</span>
              Assessment (Diagnosis Kerja & Diferensial Diagnosis)
            </div>
            <p className="text-slate-800 leading-relaxed whitespace-pre-wrap font-medium">{soapReport.assessment}</p>
          </div>

          {/* [P] PLAN - 4 PILAR TERPADU */}
          <div className="p-4 rounded-none bg-slate-50/90 border border-slate-200 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-800 text-xs uppercase tracking-wider">
                <span className="w-5 h-5 rounded-none bg-amber-200 flex items-center justify-center text-amber-900 font-black">P</span>
                Plan (Rencana Tatalaksana 4-Pilar Integratif)
              </div>

              {/* Tab Selector untuk Filter Terapi */}
              {integratif && (
                <div className="flex items-center gap-1 bg-white p-1 rounded-none border border-slate-200 text-xs font-medium print:hidden">
                  <button
                    onClick={() => setActiveTab('all')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer ${
                      activeTab === 'all' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Semua Pilar
                  </button>
                  <button
                    onClick={() => setActiveTab('farmasi')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                      activeTab === 'farmasi' ? 'bg-blue-600 text-white shadow-2xs' : 'text-blue-700 hover:bg-blue-50'
                    }`}
                  >
                    <Pill className="w-3 h-3" /> Farmasi
                  </button>
                  <button
                    onClick={() => setActiveTab('bekam')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                      activeTab === 'bekam' ? 'bg-rose-600 text-white shadow-2xs' : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    <Activity className="w-3 h-3" /> Bekam
                  </button>
                  <button
                    onClick={() => setActiveTab('akupunktur')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                      activeTab === 'akupunktur' ? 'bg-purple-600 text-white shadow-2xs' : 'text-purple-700 hover:bg-purple-50'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" /> Akupunktur
                  </button>
                  <button
                    onClick={() => setActiveTab('herbal')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                      activeTab === 'herbal' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    <Leaf className="w-3 h-3" /> Herbal
                  </button>
                </div>
              )}
            </div>

            {/* Diagnostic & Laboratory Support */}
            <div className="bg-white p-3.5 rounded-none border border-slate-200">
              <span className="font-bold text-slate-800 block mb-1 text-xs flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Pemeriksaan Penunjang (Laboratorium / Radiologi Disarankan):
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">{plan.diagnostik || '-'}</p>
            </div>

            {/* Alert Interaksi & Keamanan Obat-Herbal */}
            {plan.keamananInteraksi && (
              <div className="p-3.5 rounded-none bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-amber-950 mb-0.5">⚠️ Rambu Keselamatan & Aturan Interaksi Obat-Herbal:</span>
                  <p className="leading-relaxed">{plan.keamananInteraksi}</p>
                </div>
              </div>
            )}

            {/* PETA VISUAL ANATOMI TUBUH INTERAKTIF */}
            {integratif && (integratif.bekam?.titik?.length > 0 || integratif.akupunktur?.titik?.length > 0) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                    Peta Visual Titik Tubuh (Bekam & Akupunktur)
                  </span>
                  <button
                    onClick={() => setShowBodyMap(!showBodyMap)}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-none bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors cursor-pointer print:hidden"
                  >
                    {showBodyMap ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{showBodyMap ? 'Sembunyikan Peta Tubuh' : 'Buka Peta Tubuh Pasien'}</span>
                  </button>
                </div>

                {showBodyMap && (
                  <BodyMapVisualizer
                    bekamPoints={integratif.bekam?.titik || []}
                    akupunkturPoints={integratif.akupunktur?.titik || []}
                  />
                )}
              </div>
            )}

            {/* 4 Pilar Terapi Integratif */}
            {integratif ? (
              <div className="space-y-3.5">
                {/* Pilar 1: Farmasi Medis */}
                {(activeTab === 'all' || activeTab === 'farmasi') && integratif.farmasi && (
                  <div className="bg-white rounded-none border border-blue-200 overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-blue-50/80 border-b border-blue-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-none bg-blue-600 text-white flex items-center justify-center">
                          <Pill className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-blue-900 text-xs">Pilar 1: Terapi Farmasi Medis (Obat Resep/Konvensional)</span>
                      </div>
                      <span className="text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-none font-semibold">Allopathic Medicine</span>
                    </div>

                    <div className="p-4 space-y-2.5 text-xs">
                      {integratif.farmasi.deskripsi && (
                        <p className="text-slate-600 italic mb-2">{integratif.farmasi.deskripsi}</p>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {(integratif.farmasi.daftarObat || []).map((obat, idx) => (
                          <div key={idx} className="p-2.5 rounded-none bg-slate-50 border border-slate-200">
                            <span className="font-bold text-slate-800 block text-xs">{obat.nama}</span>
                            <div className="text-blue-700 font-medium text-[11px] mt-0.5">Dosis: {obat.dosis}</div>
                            {obat.keterangan && (
                              <div className="text-slate-500 text-[11px] mt-1">{obat.keterangan}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Pilar 2: Bekam (Al-Hijamah) */}
                {(activeTab === 'all' || activeTab === 'bekam') && integratif.bekam && (
                  <div className="bg-white rounded-none border border-rose-200 overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-rose-50/80 border-b border-rose-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-none bg-rose-600 text-white flex items-center justify-center">
                          <Activity className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-rose-900 text-xs">Pilar 2: Terapi Bekam Terstandar (Al-Hijamah)</span>
                      </div>
                      <span className="text-[10px] bg-rose-100 text-rose-700 px-2 py-0.5 rounded-none font-semibold">Cupping Therapy</span>
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      {integratif.bekam.metode && (
                        <div className="text-slate-700 font-semibold bg-rose-50/50 p-2 rounded-none border border-rose-100">
                          📌 Rekomendasi Metode: <span className="text-rose-800 font-normal">{integratif.bekam.metode}</span>
                        </div>
                      )}

                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">Titik Pemasangan Kop:</span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {(integratif.bekam.titik || []).map((t, idx) => (
                            <div key={idx} className="p-2.5 rounded-none bg-slate-50 border border-slate-200 hover:border-rose-300 transition-colors">
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-rose-800 text-xs">{t.kodeAtauNama}</span>
                                <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">Sunnah/Anatomi</span>
                              </div>
                              <p className="text-slate-600 text-[11px]"><strong className="text-slate-700">Lokasi:</strong> {t.lokasi}</p>
                              <p className="text-emerald-700 text-[11px] mt-0.5"><strong className="text-slate-700">Khasiat:</strong> {t.khasiat}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {integratif.bekam.catatanKhusus && (
                        <div className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-none border border-slate-200">
                          * {integratif.bekam.catatanKhusus}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Pilar 3: Akupunktur Medis */}
                {(activeTab === 'all' || activeTab === 'akupunktur') && integratif.akupunktur && (
                  <div className="bg-white rounded-none border border-purple-200 overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-purple-50/80 border-b border-purple-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-none bg-purple-600 text-white flex items-center justify-center">
                          <Sparkles className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-purple-900 text-xs">Pilar 3: Terapi Akupunktur Medis (Acupuncture Points)</span>
                      </div>
                      <span className="text-[10px] bg-purple-100 text-purple-700 px-2 py-0.5 rounded-none font-semibold">WHO Standard Meridian</span>
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      {integratif.akupunktur.metode && (
                        <div className="text-slate-700 font-semibold bg-purple-50/50 p-2 rounded-none border border-purple-100">
                          🎯 Teknik Stimulasi: <span className="text-purple-800 font-normal">{integratif.akupunktur.metode}</span>
                        </div>
                      )}

                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">Titik Meridian WHO:</span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {(integratif.akupunktur.titik || []).map((t, idx) => (
                            <div key={idx} className="p-2.5 rounded-none bg-slate-50 border border-slate-200 hover:border-purple-300 transition-colors">
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-purple-900 text-xs">{t.kode} {t.nama ? `(${t.nama})` : ''}</span>
                                <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-mono font-bold">{t.kode}</span>
                              </div>
                              <p className="text-slate-600 text-[11px]"><strong className="text-slate-700">Lokasi:</strong> {t.lokasi}</p>
                              <p className="text-emerald-700 text-[11px] mt-0.5"><strong className="text-slate-700">Khasiat:</strong> {t.khasiat}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {integratif.akupunktur.catatanKhusus && (
                        <div className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-none border border-slate-200">
                          * {integratif.akupunktur.catatanKhusus}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Pilar 4: Fitofarmaka & Herbal */}
                {(activeTab === 'all' || activeTab === 'herbal') && integratif.herbal && (
                  <div className="bg-white rounded-none border border-emerald-200 overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-none bg-emerald-600 text-white flex items-center justify-center">
                          <Leaf className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-bold text-emerald-900 text-xs">Pilar 4: Fitofarmaka & Herbal (Saintifikasi Jamu / Thibbun Nabawi)</span>
                      </div>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-none font-semibold">Evidence-Based Herbal</span>
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      <div className="space-y-2">
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">Formula Jamu & Ramuan Rebusan:</span>
                        {(integratif.herbal.resepRamuan || []).map((r, idx) => (
                          <div key={idx} className="p-3 rounded-none bg-emerald-50/40 border border-emerald-200 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-emerald-950 text-xs">{r.nama}</span>
                              <span className="text-[10px] bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded-none font-semibold">Takaran: {r.takaran}</span>
                            </div>
                            <p className="text-slate-700 text-[11px] pt-1"><strong className="text-slate-800">Cara Pengolahan:</strong> {r.caraPengolahan}</p>
                            <p className="text-blue-700 text-[11px] font-medium"><strong className="text-slate-800">Aturan Minum:</strong> {r.aturanMinum}</p>
                          </div>
                        ))}
                      </div>

                      {integratif.herbal.suplemenTambahan && (
                        <div className="p-2.5 rounded-none bg-slate-50 border border-slate-200">
                          <span className="font-bold text-slate-700 block text-[11px] mb-0.5">Suplemen Pendukung (Thibbun Nabawi):</span>
                          <p className="text-slate-600 text-xs">{integratif.herbal.suplemenTambahan}</p>
                        </div>
                      )}

                      {integratif.herbal.pantangan && (
                        <div className="p-2.5 rounded-none bg-rose-50 border border-rose-200 text-rose-800">
                          <span className="font-bold block text-[11px] mb-0.5">🚫 Pantangan Makanan/Minuman:</span>
                          <p className="text-xs">{integratif.herbal.pantangan}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Fallback untuk Format Legacy SOAP */
              <div className="bg-white p-3 rounded-none border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1 text-xs">💊 Terapi Awal / Simptomatis:</span>
                <p className="text-slate-600 text-xs">{plan.terapiAwal || '-'}</p>
              </div>
            )}

            {/* Edukasi Pasien & Kriteria Rujukan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
              <div className="bg-white p-3 rounded-none border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1 flex items-center gap-1.5">
                  <CalendarCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Edukasi & Gaya Hidup Pasien
                </span>
                <p className="text-slate-600 leading-relaxed">{plan.edukasiPasien || '-'}</p>
              </div>

              <div className="bg-white p-3 rounded-none border border-rose-200 bg-rose-50/30">
                <span className="font-bold text-rose-800 block mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  Kriteria Rujukan & Red Flags (Kapan ke IGD)
                </span>
                <p className="text-rose-900 leading-relaxed">{plan.kriteriaRujukan || '-'}</p>
              </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>* Resume kedokteran integratif ini merupakan asisten klinis AI. Verifikasi dan keputusan medis final tetap dilakukan oleh dokter / tenaga kesehatan berwenang.</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 font-semibold text-slate-700 rounded-none transition-colors cursor-pointer shrink-0 ml-4"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
}
