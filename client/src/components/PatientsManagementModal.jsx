import React, { useState, useEffect, useCallback } from 'react';
import {
  X, Users, UserPlus, Search, Stethoscope, FileText,
  Trash2, RefreshCw, Clock, Pencil, Phone, MapPin
} from 'lucide-react';
import {
  apiGetPatients,
  apiGetPatientDetail,
  apiSavePatient,
  apiDeletePatient
} from '../services/api';
import { useUiDialog } from './UiDialogProvider';

const EMPTY_FORM = {
  id: null,
  name: '',
  gender: 'L',
  age: '',
  occupation: '',
  phone: '',
  address: '',
  allergies: '',
  chronic_conditions: ''
};

export default function PatientsManagementModal({
  isOpen,
  onClose,
  onStartConsultationForPatient,
  onOpenSoapReport
}) {
  const { uiAlert, uiConfirm } = useUiDialog();
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Form Tambah / Edit Pasien
  const [showAddForm, setShowAddForm] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadPatientDetail = useCallback(async (patientId) => {
    try {
      setLoadingDetail(true);
      const detail = await apiGetPatientDetail(patientId);
      setSelectedPatient(detail);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiGetPatients();
      setPatients(data);
      if (data.length > 0) {
        loadPatientDetail(data[0].id);
      } else {
        setSelectedPatient(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [loadPatientDetail]);

  useEffect(() => {
    if (isOpen) {
      loadPatients();
    }
  }, [isOpen, loadPatients]);

  const openNewForm = () => {
    setFormData(EMPTY_FORM);
    setShowAddForm(true);
  };

  const openEditForm = (patient) => {
    setFormData({
      id: patient.id,
      no_rm: patient.no_rm,
      name: patient.name || '',
      gender: patient.gender || 'L',
      age: patient.age ? String(patient.age) : '',
      occupation: patient.occupation || '',
      phone: patient.phone || '',
      address: patient.address || '',
      allergies: patient.allergies || '',
      chronic_conditions: patient.chronic_conditions || ''
    });
    setShowAddForm(true);
  };

  const handleSavePatient = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      uiAlert('Nama pasien wajib diisi.');
      return;
    }

    try {
      setSaving(true);
      const saved = await apiSavePatient({
        ...(formData.id ? { id: formData.id, no_rm: formData.no_rm } : {}),
        name: formData.name.trim(),
        gender: formData.gender,
        age: formData.age ? parseInt(formData.age, 10) : null,
        occupation: formData.occupation.trim() || 'Umum',
        phone: formData.phone.trim() || null,
        address: formData.address.trim() || null,
        allergies: formData.allergies.trim() || 'Tidak ada riwayat alergi',
        chronic_conditions: formData.chronic_conditions.trim() || 'Tidak ada riwayat penyakit kronis'
      });

      setShowAddForm(false);
      setFormData(EMPTY_FORM);
      await loadPatients();
      if (saved) {
        loadPatientDetail(saved.id);
      }
    } catch (err) {
      console.error(err);
      uiAlert('Gagal menyimpan data pasien.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePatient = async (patientId, patientName) => {
    const ok = await uiConfirm({
      title: 'Hapus Data Pasien',
      message: `Yakin ingin menghapus data pasien "${patientName}" beserta seluruh rekam medisnya?`,
      confirmText: 'Ya, Hapus',
      danger: true
    });
    if (!ok) {
      return;
    }

    try {
      await apiDeletePatient(patientId);
      setSelectedPatient(null);
      await loadPatients();
    } catch (err) {
      console.error(err);
      uiAlert('Gagal menghapus data pasien.');
    }
  };

  if (!isOpen) return null;

  const filtered = patients.filter(p => {
    const q = searchQuery.toLowerCase();
    return (p.name || '').toLowerCase().includes(q) || 
           (p.no_rm || '').toLowerCase().includes(q) || 
           (p.occupation || '').toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-none shadow-2xl w-full max-w-5xl overflow-hidden border border-slate-200 my-auto animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 bg-slate-50/90 shrink-0 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-none bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-800 truncate">Manajemen Data Pasien & Rekam Medis</h2>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-100 text-indigo-800 rounded-none border border-indigo-200 uppercase tracking-wider shrink-0">
                  Master Database
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">Kelola identitas, faktor ergonomi pekerjaan, dan riwayat kunjungan berkala</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={openNewForm}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-none shadow-2xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ Pasien Baru</span>
            </button>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-none hover:bg-slate-200/60 transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body Wrapper */}
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto md:overflow-hidden">
          {/* Form Tambah / Edit Pasien (Scrollable on smaller screens!) */}
          {showAddForm && (
            <div className="p-4 bg-indigo-50/60 border-b border-indigo-200 text-xs shrink-0 md:max-h-[48vh] md:overflow-y-auto animate-in slide-in-from-top-2">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-indigo-900 text-sm">
                  {formData.id ? `Edit Data Pasien (${formData.no_rm})` : 'Pendaftaran Pasien Baru'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSavePatient} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Nama Pasien *</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Usia & Gender</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="1"
                      placeholder="Usia"
                      value={formData.age}
                      onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                      className="w-20 px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <select
                      value={formData.gender}
                      onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                      className="flex-1 px-2 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="L">Laki-laki</option>
                      <option value="P">Perempuan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">No. HP / WhatsApp</label>
                  <input
                    type="text"
                    placeholder="0812xxxx"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Pekerjaan / Aktivitas</label>
                  <input
                    type="text"
                    placeholder="Supir, Staff IT, Buruh, IRT"
                    value={formData.occupation}
                    onChange={(e) => setFormData({ ...formData, occupation: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Alamat Domisili</label>
                  <input
                    type="text"
                    placeholder="Alamat lengkap pasien"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Riwayat Alergi Obat</label>
                  <input
                    type="text"
                    placeholder="Alergi Penisilin, dll."
                    value={formData.allergies}
                    onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-semibold text-slate-700 block mb-1">Riwayat Penyakit Kronis</label>
                  <input
                    type="text"
                    placeholder="Maag, Hipertensi, Asma, Diabetes"
                    value={formData.chronic_conditions}
                    onChange={(e) => setFormData({ ...formData, chronic_conditions: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-3 py-1.5 rounded-none bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-1.5 rounded-none bg-indigo-600 text-white hover:bg-indigo-700 font-bold shadow-xs cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : formData.id ? 'Simpan Perubahan' : 'Simpan Data Pasien'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Content Body: 2 Kolom (Kiri: Daftar Pasien, Kanan: Detail Pasien & Kunjungan) */}
          <div className="md:flex-1 md:min-h-0 grid grid-cols-1 md:grid-cols-12 md:overflow-hidden">
            
            {/* Kolom Kiri: List Pasien & Search */}
            <div className="md:col-span-5 md:border-r border-b md:border-b-0 border-slate-200 flex flex-col bg-slate-50/50 min-h-0 max-h-[260px] md:max-h-none">
            <div className="p-3 border-b border-slate-200 bg-white">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari pasien, no RM, pekerjaan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {loading && (
                <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-1.5">
                  <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                  <span>Memuat data pasien...</span>
                </div>
              )}

              {!loading && filtered.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  Tidak ada pasien ditemukan.
                </div>
              )}

              {!loading && filtered.map(p => {
                const isSelected = selectedPatient?.id === p.id;
                const visitCount = p.consultation_sessions?.[0]?.count || 0;

                return (
                  <div
                    key={p.id}
                    onClick={() => loadPatientDetail(p.id)}
                    className={`p-3.5 cursor-pointer transition-all flex items-center justify-between text-xs ${
                      isSelected ? 'bg-indigo-50/90 border-l-4 border-indigo-600 shadow-2xs' : 'hover:bg-white'
                    }`}
                  >
                    <div className="truncate mr-2">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-bold text-slate-800 truncate">{p.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 font-semibold shrink-0">
                          {p.no_rm}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {p.gender === 'P' ? 'Wanita' : p.gender === 'L' ? 'Pria' : 'Pasien'}, {p.age ? `${p.age} th` : 'Usia -'} • Profesi: <strong>{p.occupation || 'Umum'}</strong>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] px-2 py-0.5 rounded-none bg-slate-100 text-slate-600 font-semibold border border-slate-200">
                        {visitCount} Kunjungan
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Kolom Kanan: Detail Pasien & Riwayat Kunjungan */}
          <div className="md:col-span-7 flex flex-col bg-white overflow-y-auto p-5">
            {loadingDetail ? (
              <div className="m-auto text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
                <span>Memuat rekam medis pasien...</span>
              </div>
            ) : selectedPatient ? (
              <div className="space-y-4">
                
                {/* Header Profil Pasien */}
                <div className="p-4 rounded-none bg-indigo-50/50 border border-indigo-100 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3 className="text-base font-bold text-slate-900">{selectedPatient.name}</h3>
                      <span className="text-xs font-mono font-bold px-2 py-0.5 bg-indigo-600 text-white rounded-none shadow-2xs">
                        {selectedPatient.no_rm}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {selectedPatient.gender === 'P' ? 'Perempuan' : selectedPatient.gender === 'L' ? 'Laki-laki' : 'Pasien'}, {selectedPatient.age ? `${selectedPatient.age} Tahun` : 'Usia belum diisi'} • Profesi: <strong className="text-slate-800">{selectedPatient.occupation || 'Umum'}</strong>
                    </p>
                    {(selectedPatient.phone || selectedPatient.address) && (
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-600">
                        {selectedPatient.phone && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {selectedPatient.phone}
                          </span>
                        )}
                        {selectedPatient.address && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {selectedPatient.address}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditForm(selectedPatient)}
                      className="px-2.5 py-1.5 rounded-none bg-white border border-slate-300 hover:bg-slate-900 hover:text-white text-slate-700 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                      title="Edit data pasien"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      onClick={() => onStartConsultationForPatient(selectedPatient)}
                      className="px-3 py-1.5 rounded-none bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      <span>Konsultasi Baru</span>
                    </button>

                    <button
                      onClick={() => handleDeletePatient(selectedPatient.id, selectedPatient.name)}
                      className="p-1.5 rounded-none text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Hapus data pasien"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Informasi Riwayat Klinis Pasien */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-none bg-slate-50 border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 block mb-0.5">Riwayat Penyakit Terdahulu:</span>
                    <p className="text-slate-800 font-medium">{selectedPatient.chronic_conditions || 'Tidak ada riwayat penyakit'}</p>
                  </div>

                  <div className="p-3 rounded-none bg-amber-50/60 border border-amber-200">
                    <span className="text-[11px] font-bold text-amber-900 block mb-0.5">Riwayat Alergi Obat:</span>
                    <p className="text-amber-950 font-medium">{selectedPatient.allergies || 'Tidak ada riwayat alergi'}</p>
                  </div>
                </div>

                {/* Riwayat Kunjungan / Konsultasi */}
                <div className="pt-2">
                  <div className="flex items-center justify-between mb-2.5">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Riwayat Konsultasi & Resume Medis ({selectedPatient.sessions?.length || 0})
                    </h4>
                  </div>

                  {(!selectedPatient.sessions || selectedPatient.sessions.length === 0) ? (
                    <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-none">
                      Belum ada riwayat kunjungan untuk pasien ini. Klik <strong>"Konsultasi Baru"</strong> untuk memulai.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedPatient.sessions.map((sess) => {
                        const dateStr = sess.created_at
                          ? new Date(sess.created_at).toLocaleString('id-ID', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })
                          : '-';

                        const rawAssessment = sess.soap_report?.assessment;
                        const diagnosis = typeof rawAssessment === 'string'
                          ? rawAssessment
                          : (rawAssessment?.diagnosisKerja || 'Wawancara klinis');
                        const tensiStr = sess.vital_signs?.systolic && sess.vital_signs?.diastolic
                          ? `${sess.vital_signs.systolic}/${sess.vital_signs.diastolic} mmHg`
                          : null;

                        return (
                          <div
                            key={sess.id}
                            className="p-3 rounded-none border border-slate-200 hover:border-slate-300 bg-slate-50/50 transition-colors text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-slate-400" />
                                {dateStr}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {tensiStr && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold text-[10px] border border-rose-200">
                                    TD: {tensiStr}
                                  </span>
                                )}
                                {sess.is_concluded && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[10px] border border-emerald-200">
                                    Selesai
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="font-semibold text-slate-800">
                              "{sess.chief_complaint || 'Keluhan umum'}"
                            </p>

                            <div className="flex items-center justify-between pt-1">
                              <span className="text-[11px] text-slate-500 truncate mr-2">
                                Diagnosa: <strong className="text-slate-700">{diagnosis}</strong>
                              </span>

                              {sess.soap_report && (
                                <button
                                  onClick={() => onOpenSoapReport(sess)}
                                  className="px-2.5 py-1 text-xs font-semibold rounded-none bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>Buka SOAP</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

              </div>
            ) : (
              <div className="m-auto text-center text-xs text-slate-400">
                Pilih salah satu pasien di kolom kiri untuk melihat rekam medis lengkap.
              </div>
            )}
          </div>

          </div>
        </div>

      </div>
    </div>
  );
}
