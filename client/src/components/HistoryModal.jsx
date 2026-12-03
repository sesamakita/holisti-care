import React, { useState, useEffect } from 'react';
import { 
  X, History, FileText, Calendar, Clock, AlertTriangle, 
  CheckCircle2, Search, ArrowRight, RefreshCw, Stethoscope, 
  Database, UserCheck
} from 'lucide-react';
import { apiGetHistory } from '../services/api';
import { formatClinicalText } from '../utils/holisticareHelpers';

export default function HistoryModal({ isOpen, onClose, onSelectSession, onOpenSoapForSession }) {
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadHistory();
    }
  }, [isOpen]);

  const loadHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiGetHistory();
      setHistoryList(data);
    } catch (err) {
      console.error(err);
      setError('Belum dapat memuat riwayat. Pastikan tabel di Supabase sudah dibuat.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const filtered = historyList.filter((item) => {
    const q = searchQuery.toLowerCase();
    const complaint = (item.chief_complaint || '').toLowerCase();
    const diagnosis = typeof item.assessment === 'string' 
      ? item.assessment.toLowerCase() 
      : typeof item.soap_report?.assessment === 'string' 
      ? item.soap_report.assessment.toLowerCase() 
      : '';
    const id = (item.id || '').toLowerCase();
    return complaint.includes(q) || diagnosis.includes(q) || id.includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-4 overflow-y-auto">
      <div className="bg-white rounded-none shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[88vh]">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-none bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">Riwayat Rekam Medis Pasien</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-none border border-emerald-200 uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-none bg-emerald-500 animate-pulse" />
                  Supabase Live
                </span>
              </div>
              <p className="text-xs text-slate-500">Daftar sesi konsultasi anamnesis & resume SOAP yang tersimpan di cloud</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadHistory}
              disabled={loading}
              className="p-1.5 rounded-none text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
              title="Segarkan Riwayat"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-none hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari berdasarkan keluhan pasien, diagnosis, atau ID sesi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent placeholder-slate-400 shadow-2xs"
            />
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Total: <strong>{filtered.length}</strong> sesi
          </span>
        </div>

        {/* Content Body: Daftar Riwayat */}
        <div className="p-6 overflow-y-auto space-y-3.5 flex-1 bg-slate-50/30">
          
          {loading && (
            <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
              <span>Menghubungi Supabase & memuat riwayat rekam medis...</span>
            </div>
          )}

          {error && !loading && (
            <div className="p-4 rounded-none bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">Tabel Supabase Belum Terdeteksi:</span>
                <p className="leading-relaxed mb-2">{error}</p>
                <p className="text-[11px] text-amber-800">
                  Jalankan skrip SQL di Supabase SQL Editor agar tabel <code>consultation_sessions</code> terbuat otomatis.
                </p>
              </div>
            </div>
          )}

          {!loading && !error && filtered.length === 0 && (
            <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
              <History className="w-10 h-10 text-slate-300 stroke-1" />
              <span className="font-medium text-slate-500">Belum ada riwayat konsultasi yang tersimpan.</span>
              <p className="text-[11px] text-slate-400 max-w-sm">
                Setiap kali Anda menyelesaikan sesi anamnesis dan menyusun resume SOAP, datanya akan otomatis tersimpan di sini.
              </p>
            </div>
          )}

          {!loading && filtered.map((item) => {
            const dateStr = item.created_at 
              ? new Date(item.created_at).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : '-';

            const diagnosis = formatClinicalText(
              item.soap_report?.assessment || item.hypotheses?.[0]?.disease,
              'Sedang proses anamnesis'
            );
            const hasSoap = Boolean(item.soap_report);

            return (
              <div
                key={item.id}
                className="p-4 rounded-none bg-white border border-slate-200 hover:border-slate-300 shadow-2xs transition-all space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-none bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                      {item.id}
                    </span>
                    <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
                      <Clock className="w-3 h-3" />
                      {dateStr}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasSoap ? (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-none bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Resume Selesai
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10px] font-medium rounded-none bg-amber-50 text-amber-700 border border-amber-200">
                        Putaran {item.turn || 1}
                      </span>
                    )}

                    {item.urgency_level === 'emergency' && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-none bg-rose-100 text-rose-700 border border-rose-200">
                        🚨 Gawat Darurat
                      </span>
                    )}
                  </div>
                </div>

                {/* Keluhan Pasien */}
                <div>
                  <span className="text-[11px] text-slate-500 font-bold block mb-0.5">Keluhan Utama:</span>
                  <p className="text-xs font-semibold text-slate-800 line-clamp-2">
                    "{item.chief_complaint || 'Tidak ada catatan keluhan awal'}"
                  </p>
                </div>

                {/* Diagnosis Ringkas */}
                <div className="p-2.5 rounded-none bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div className="truncate mr-2">
                    <span className="text-[11px] text-slate-500 block">Indikasi Diagnosis / Assessment:</span>
                    <span className="font-bold text-slate-700 truncate block">
                      {diagnosis}
                    </span>
                  </div>

                  {/* Tombol Aksi */}
                  <div className="flex items-center gap-2 shrink-0">
                    {hasSoap && (
                      <button
                        onClick={() => onOpenSoapForSession(item)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-none bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Buka SOAP</span>
                      </button>
                    )}

                    <button
                      onClick={() => onSelectSession(item.id)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-none bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Buka sesi percakapan"
                    >
                      <span>Lihat Chat</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>* Data riwayat rekam medis tersimpan secara terenkripsi dan aman di PostgreSQL Supabase.</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 font-semibold text-slate-700 rounded-none transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
}
