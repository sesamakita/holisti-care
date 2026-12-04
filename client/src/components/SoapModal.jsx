import React, { useState, useEffect } from 'react';
import {
  X, Copy, Check, Printer, FileText, Pill, Activity,
  Sparkles, Leaf, ShieldAlert, AlertCircle, Stethoscope,
  CalendarCheck, MapPin, Eye, EyeOff, Lock, Receipt, MessageSquarePlus
} from 'lucide-react';
import BodyMapVisualizer from './BodyMapVisualizer.jsx';
import { formatClinicalText } from '../utils/holisticareHelpers';
import { useUiDialog } from './UiDialogProvider';

export default function SoapModal({
  isOpen,
  onClose,
  soapReport,
  sessionId = null,
  isLocked = false,
  lockedAt = null,
  lockedBy = null,
  addendums = [],
  onLockSession = null,
  onAddAddendum = null,
  bookingId = null,
  onCompleteAndInvoice = null
}) {
  const { uiConfirm } = useUiDialog();
  const [copied, setCopied] = useState(false);
  const [copiedPatient, setCopiedPatient] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'farmasi' | 'bekam' | 'akupunktur' | 'herbal'
  const [showBodyMap, setShowBodyMap] = useState(true);
  const [addendumText, setAddendumText] = useState('');
  const [submittingLock, setSubmittingLock] = useState(false);
  const [submittingAddendum, setSubmittingAddendum] = useState(false);
  const [modalError, setModalError] = useState(null);

  useEffect(() => {
    if (isOpen && soapReport) {
      document.body.classList.add('printing-soap');
      setActiveTab('all');
      setModalError(null);
    } else {
      document.body.classList.remove('printing-soap');
    }
    return () => document.body.classList.remove('printing-soap');
  }, [isOpen, soapReport]);

  if (!isOpen || !soapReport) return null;

  const plan = soapReport.plan || {};
  const integratif = plan.terapiIntegratif;
  const patientSummary = soapReport.patientSummary || null;
  const hasFarmasi = Boolean(integratif?.farmasi);
  const hasBekam = Boolean(integratif?.bekam);
  const hasAkupunktur = Boolean(integratif?.akupunktur);
  const hasHerbal = Boolean(integratif?.herbal);
  const availablePillarCount = [hasFarmasi, hasBekam, hasAkupunktur, hasHerbal].filter(Boolean).length;
  const isIntegrativeFull = availablePillarCount >= 3;

  const handleCopyPatientSummary = () => {
    if (!patientSummary) return;
    const lines = [
      'RINGKASAN ANJURAN PERAWATAN DI RUMAH (LAYANANSEHAT)',
      patientSummary.ringkasan || '-',
      '',
      'ANJURAN PERAWATAN:',
      ...(patientSummary.anjuranRumah || []).map((a) => `• ${a}`),
      '',
      `TANDA WASPADA (SEGERA KE IGD): ${patientSummary.tandaWaspada || '-'}`
    ];
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedPatient(true);
    setTimeout(() => setCopiedPatient(false), 2000);
  };

  const handleLockClick = async () => {
    if (!onLockSession || isLocked) return;
    const ok = await uiConfirm({
      title: 'Kunci & Tandatangani SOAP',
      message: 'Kunci & tandatangani rekam medis SOAP ini? Setelah dikunci, isi utama SOAP tidak dapat diubah lagi.',
      confirmText: 'Ya, Sign & Lock',
      danger: false
    });
    if (!ok) {
      return;
    }
    setModalError(null);
    setSubmittingLock(true);
    try {
      await onLockSession();
    } catch (err) {
      setModalError(err?.message || 'Gagal mengunci rekam medis SOAP.');
    } finally {
      setSubmittingLock(false);
    }
  };

  const handleAddendumSubmit = async (e) => {
    e.preventDefault();
    if (!onAddAddendum || !addendumText.trim()) return;
    setModalError(null);
    setSubmittingAddendum(true);
    try {
      await onAddAddendum(addendumText.trim());
      setAddendumText('');
    } catch (err) {
      setModalError(err?.message || 'Gagal menambahkan catatan addendum.');
    } finally {
      setSubmittingAddendum(false);
    }
  };

  const handleCopy = () => {
    let text = `
REKAM MEDIS RESUME KLINIS (LAYANANSEHAT AI)
==========================================
[S] SUBJECTIVE:
${formatClinicalText(soapReport.subjective)}

[O] OBJECTIVE:
${formatClinicalText(soapReport.objective)}

[A] ASSESSMENT:
${formatClinicalText(soapReport.assessment)}

[P] PLAN & TATALAKSANA (${isIntegrativeFull ? '4-PILAR INTEGRATIF' : 'SESUAI PROFESI'}):
- Pemeriksaan Penunjang: ${formatClinicalText(plan.diagnostik)}
${plan.terapiAwal ? `- Terapi Awal: ${formatClinicalText(plan.terapiAwal)}\n` : ''}${plan.asuhanProfesi ? `- Asuhan Profesi: ${formatClinicalText(plan.asuhanProfesi)}\n` : ''}`;

    if (plan.keamananInteraksi) {
      text += `\n⚠️ ATURAN KEAMANAN & INTERAKSI:\n${formatClinicalText(plan.keamananInteraksi)}\n`;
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
    }

    text += `
- Edukasi Pasien: ${formatClinicalText(plan.edukasiPasien)}
- Kriteria Rujukan: ${formatClinicalText(plan.kriteriaRujukan)}`;

    if (patientSummary) {
      text += `\n\nRINGKASAN UNTUK PASIEN:\n${formatClinicalText(patientSummary.ringkasan)}`;
      if (patientSummary.tandaWaspada) {
        text += `\nTanda Waspada (IGD): ${formatClinicalText(patientSummary.tandaWaspada)}`;
      }
    }

    text += `\n==========================================
Waktu Resume: ${new Date().toLocaleString('id-ID')}`.trim();

    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div
        id="holisticare-print-soap"
        className="bg-white rounded-none shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh] print:max-h-none print:overflow-visible print:my-0 print:border-0 print:shadow-none"
      >
        
        {/* Header Modal */}
        <div className="flex flex-wrap items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0 gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-none bg-blue-600 text-white flex items-center justify-center shadow-xs no-print-in-soap">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-800">
                  {isIntegrativeFull ? 'Resume Klinis & Terapi Integratif' : 'Resume Klinis & Asuhan Profesi'}
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-700 rounded-none border border-blue-200 uppercase tracking-wider">
                  {isIntegrativeFull ? 'SOAP 4-Pilar' : 'SOAP Adaptif'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {isIntegrativeFull
                  ? 'Evaluasi Anamnesis Terpadu (Farmasi, Bekam, Akupunktur, Herbal)'
                  : 'Evaluasi Anamnesis & Rencana Tatalaksana Sesuai Kewenangan Profesi'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print-in-soap">
            {sessionId && onLockSession && (
              isLocked ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Terkunci{lockedBy ? ` • ${lockedBy}` : ''}</span>
                </span>
              ) : (
                <button
                  onClick={handleLockClick}
                  disabled={submittingLock}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white bg-slate-900 hover:bg-emerald-700 transition-colors cursor-pointer"
                  title="Tandatangani dan kunci rekam medis SOAP"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{submittingLock ? 'Mengunci...' : 'Sign & Lock'}</span>
                </button>
              )
            )}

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
          {modalError && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-xs text-rose-800 flex items-center justify-between gap-2 no-print-in-soap">
              <span>{modalError}</span>
              <button
                type="button"
                onClick={() => setModalError(null)}
                className="text-rose-700 font-bold uppercase text-[11px] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {/* [S] Subjective */}
          <div className="p-4 rounded-none bg-slate-50 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-blue-700 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-blue-100 flex items-center justify-center text-blue-700 font-black">S</span>
              Subjective (Keluhan Utama & Riwayat Pasien)
            </div>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{formatClinicalText(soapReport.subjective)}</p>
          </div>

          {/* [O] Objective */}
          <div className="p-4 rounded-none bg-slate-50 border border-slate-200/80 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-indigo-700 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-indigo-100 flex items-center justify-center text-indigo-700 font-black">O</span>
              Objective (Temuan Klinis & Rekomendasi Pemeriksaan Fisik)
            </div>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{formatClinicalText(soapReport.objective)}</p>
          </div>

          {/* [A] Assessment */}
          <div className="p-4 rounded-none bg-emerald-50/70 border border-emerald-200 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-emerald-800 text-xs uppercase tracking-wider mb-2">
              <span className="w-5 h-5 rounded-none bg-emerald-200 flex items-center justify-center text-emerald-900 font-black">A</span>
              Assessment (Diagnosis Kerja & Diferensial Diagnosis)
            </div>
            <p className="text-slate-800 leading-relaxed whitespace-pre-wrap font-medium">{formatClinicalText(soapReport.assessment)}</p>
          </div>

          {/* [P] PLAN - ADAPTIF / 4 PILAR */}
          <div className="p-4 rounded-none bg-slate-50/90 border border-slate-200 space-y-4 shadow-2xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-800 text-xs uppercase tracking-wider">
                <span className="w-5 h-5 rounded-none bg-amber-200 flex items-center justify-center text-amber-900 font-black">P</span>
                {availablePillarCount >= 3
                  ? 'Plan (Rencana Tatalaksana 4-Pilar Integratif)'
                  : 'Plan (Rencana Tatalaksana Klinis Adaptif)'}
              </div>

              {/* Tab Selector hanya tampil untuk pilar yang tersedia */}
              {availablePillarCount > 1 && (
                <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-none border border-slate-200 text-xs font-medium print:hidden">
                  <button
                    onClick={() => setActiveTab('all')}
                    className={`px-2.5 py-1 rounded-none transition-all cursor-pointer ${
                      activeTab === 'all' ? 'bg-slate-800 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Semua ({availablePillarCount})
                  </button>
                  {hasFarmasi && (
                    <button
                      onClick={() => setActiveTab('farmasi')}
                      className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                        activeTab === 'farmasi' ? 'bg-blue-600 text-white shadow-2xs' : 'text-blue-700 hover:bg-blue-50'
                      }`}
                    >
                      <Pill className="w-3 h-3" /> Farmasi
                    </button>
                  )}
                  {hasBekam && (
                    <button
                      onClick={() => setActiveTab('bekam')}
                      className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                        activeTab === 'bekam' ? 'bg-rose-600 text-white shadow-2xs' : 'text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      <Activity className="w-3 h-3" /> Bekam
                    </button>
                  )}
                  {hasAkupunktur && (
                    <button
                      onClick={() => setActiveTab('akupunktur')}
                      className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                        activeTab === 'akupunktur' ? 'bg-purple-600 text-white shadow-2xs' : 'text-purple-700 hover:bg-purple-50'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" /> Akupunktur
                    </button>
                  )}
                  {hasHerbal && (
                    <button
                      onClick={() => setActiveTab('herbal')}
                      className={`px-2.5 py-1 rounded-none transition-all cursor-pointer flex items-center gap-1 ${
                        activeTab === 'herbal' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      <Leaf className="w-3 h-3" /> Herbal
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Diagnostic & Laboratory Support */}
            <div className="bg-white p-3.5 rounded-none border border-slate-200">
              <span className="font-bold text-slate-800 block mb-1 text-xs flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                Pemeriksaan Penunjang (Laboratorium / Radiologi Disarankan):
              </span>
              <p className="text-slate-600 text-xs leading-relaxed">{formatClinicalText(plan.diagnostik)}</p>
            </div>

            {plan.terapiAwal && (
              <div className="bg-white p-3.5 rounded-none border border-slate-200">
                <span className="font-bold text-slate-800 block mb-1 text-xs">
                  Tatalaksana / Terapi Awal Disarankan:
                </span>
                <p className="text-slate-600 text-xs leading-relaxed">{formatClinicalText(plan.terapiAwal)}</p>
              </div>
            )}

            {/* Alert Interaksi & Keamanan Obat-Herbal */}
            {plan.keamananInteraksi && (
              <div className="p-3.5 rounded-none bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-amber-950 mb-0.5">⚠️ Rambu Keselamatan & Aturan Interaksi Obat-Herbal:</span>
                  <p className="leading-relaxed">{formatClinicalText(plan.keamananInteraksi)}</p>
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
                <p className="text-slate-600 leading-relaxed">{formatClinicalText(plan.edukasiPasien)}</p>
              </div>

              <div className="p-3 rounded-none border border-rose-200 bg-rose-50/40">
                <span className="font-bold text-rose-800 block mb-1 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                  Kriteria Rujukan & Red Flags (Kapan ke IGD)
                </span>
                <p className="text-rose-900 leading-relaxed">{formatClinicalText(plan.kriteriaRujukan)}</p>
              </div>
            </div>

            {plan.asuhanProfesi && (
              <div className="bg-white p-3.5 border border-teal-300 text-xs space-y-1">
                <span className="font-bold uppercase tracking-wider text-teal-800 block">
                  Asuhan Khusus Profesi Pemeriksa
                </span>
                <p className="text-slate-700 leading-relaxed">{formatClinicalText(plan.asuhanProfesi)}</p>
              </div>
            )}

            {patientSummary && (
              <div className="bg-emerald-50/50 p-4 border border-emerald-300 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-emerald-900">
                    Ringkasan Anjuran untuk Pasien (Take-Home)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyPatientSummary}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-emerald-300 text-emerald-800 font-bold text-[11px] hover:bg-emerald-700 hover:text-white cursor-pointer"
                  >
                    {copiedPatient ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedPatient ? 'Tersalin' : 'Salin untuk Pasien'}</span>
                  </button>
                </div>
                <p className="text-slate-800 leading-relaxed">{patientSummary.ringkasan}</p>
                {Array.isArray(patientSummary.anjuranRumah) && patientSummary.anjuranRumah.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                    {patientSummary.anjuranRumah.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                )}
                {patientSummary.tandaWaspada && (
                  <p className="text-rose-800 font-semibold">
                    Tanda Waspada (Segera ke IGD): {patientSummary.tandaWaspada}
                  </p>
                )}
              </div>
            )}

            {/* Sign & Lock Info + Catatan Addendum */}
            {(isLocked || (addendums && addendums.length > 0)) && (
              <div className="bg-white p-4 border border-slate-300 text-xs space-y-3">
                {isLocked && (
                  <div className="flex items-center justify-between text-[11px] text-emerald-800 bg-emerald-50 p-2.5 border border-emerald-200">
                    <span className="font-bold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      Rekam medis dikunci secara permanen oleh {lockedBy || 'Nakes'}
                    </span>
                    {lockedAt && (
                      <span className="font-mono">
                        {new Date(lockedAt).toLocaleString('id-ID')}
                      </span>
                    )}
                  </div>
                )}

                {addendums && addendums.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-bold uppercase tracking-wider text-slate-700 block">
                      Catatan Tambahan (Addendum)
                    </span>
                    {addendums.map((ad, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                          <span>{ad.author}</span>
                          <span>{new Date(ad.created_at).toLocaleString('id-ID')}</span>
                        </div>
                        <p className="text-slate-800">{ad.note}</p>
                      </div>
                    ))}
                  </div>
                )}

                {isLocked && onAddAddendum && (
                  <form onSubmit={handleAddendumSubmit} className="flex gap-2 no-print-in-soap">
                    <input
                      type="text"
                      value={addendumText}
                      onChange={(e) => setAddendumText(e.target.value)}
                      placeholder="Tambahkan catatan koreksi / addendum..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="submit"
                      disabled={submittingAddendum || !addendumText.trim()}
                      className="px-3 py-2 bg-slate-900 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </form>
                )}
              </div>
            )}

          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 shrink-0 no-print-in-soap">
          <span>* Resume kedokteran integratif ini merupakan asisten klinis AI. Verifikasi dan keputusan medis final tetap dilakukan oleh dokter / tenaga kesehatan berwenang.</span>
          <div className="flex items-center gap-2 shrink-0">
            {bookingId && onCompleteAndInvoice && (
              <button
                onClick={() => onCompleteAndInvoice(soapReport)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 font-bold text-white uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Selesai & Buat Invoice</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 font-semibold text-slate-700 rounded-none transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
