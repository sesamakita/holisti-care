import React, { useState, useEffect, useCallback } from 'react';
import {
  X, UserPlus, Users, HeartPulse, Search,
  Check, ArrowRight, Activity, ShieldCheck
} from 'lucide-react';
import { apiGetPatients } from '../services/api';
import { useUiDialog } from './UiDialogProvider';

export default function TriageModal({ isOpen, onClose, onStartWithTriage, preselectedPatient = null }) {
  const { uiAlert } = useUiDialog();
  const [activeTab, setActiveTab] = useState('existing'); // 'existing' | 'new'
  const [patients, setPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [loadingPatients, setLoadingPatients] = useState(false);

  // Form Pasien Baru
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState('L');
  const [newAge, setNewAge] = useState('');
  const [newOccupation, setNewOccupation] = useState('');
  const [newAllergies, setNewAllergies] = useState('');
  const [newChronic, setNewChronic] = useState('');

  // Form Tanda Vital Hari Ini
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [temperature, setTemperature] = useState('');

  const loadPatients = useCallback(async () => {
    try {
      setLoadingPatients(true);
      const list = await apiGetPatients();
      setPatients(list);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadPatients();
      setSearchQuery('');
      setNewName('');
      setNewGender('L');
      setNewAge('');
      setNewOccupation('');
      setNewAllergies('');
      setNewChronic('');
      setSystolic('');
      setDiastolic('');
      setHeartRate('');
      setTemperature('');
      if (preselectedPatient) {
        setActiveTab('existing');
        setSelectedPatient(preselectedPatient);
      } else {
        setSelectedPatient(null);
      }
    }
  }, [isOpen, preselectedPatient, loadPatients]);

  if (!isOpen) return null;

  const filteredPatients = patients.filter(p => {
    const q = searchQuery.toLowerCase();
    return (p.name || '').toLowerCase().includes(q) || 
           (p.no_rm || '').toLowerCase().includes(q) || 
           (p.occupation || '').toLowerCase().includes(q);
  });

  const handleSubmit = async (e) => {
    e.preventDefault();

    const vitalSigns = {
      systolic: systolic ? parseInt(systolic, 10) : null,
      diastolic: diastolic ? parseInt(diastolic, 10) : null,
      heartRate: heartRate ? parseInt(heartRate, 10) : null,
      temperature: temperature ? parseFloat(temperature) : null
    };

    if (activeTab === 'existing') {
      if (!selectedPatient) {
        uiAlert('Silakan pilih salah satu pasien terdaftar, atau beralih ke tab Pasien Baru.');
        return;
      }
      onStartWithTriage({
        patientId: selectedPatient.id,
        patientData: selectedPatient,
        vitalSigns
      });
    } else {
      if (!newName.trim() || !newAge) {
        uiAlert('Nama pasien dan usia wajib diisi.');
        return;
      }
      const newPatientData = {
        name: newName.trim(),
        gender: newGender,
        age: parseInt(newAge, 10),
        occupation: newOccupation.trim() || 'Umum',
        allergies: newAllergies.trim() || 'Tidak ada riwayat alergi',
        chronic_conditions: newChronic.trim() || 'Tidak ada riwayat penyakit kronis'
      };
      onStartWithTriage({
        patientData: newPatientData,
        vitalSigns
      });
    }
  };

  const handleSkip = () => {
    onStartWithTriage({
      patientId: null,
      patientData: null,
      vitalSigns: null
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 md:p-4 overflow-y-auto">
      <div className="bg-white rounded-none shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 my-6 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-none bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Registrasi Pasien & Tanda Vital Awal</h2>
              <p className="text-xs text-slate-500">Membantu Dokter AI menyusun diagnosis presisi berdasarkan okupasi & tensi</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-none hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selector: Pasien Terdaftar vs Pasien Baru */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center gap-2 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('existing')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-none text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'existing'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Pilih Pasien Terdaftar ({patients.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-none text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'new'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Pasien Baru</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          
          {/* TAB 1: PILIH PASIEN TERDAFTAR */}
          {activeTab === 'existing' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari nama pasien, No. RM, atau pekerjaan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="border border-slate-200 rounded-none max-h-[170px] overflow-y-auto divide-y divide-slate-100">
                {loadingPatients ? (
                  <div className="p-4 text-center text-xs text-slate-400">Memuat database pasien...</div>
                ) : filteredPatients.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    Tidak ada pasien ditemukan. Silakan klik tab <strong>+ Pasien Baru</strong>.
                  </div>
                ) : (
                  filteredPatients.map(p => {
                    const isSelected = selectedPatient?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPatient(p)}
                        className={`p-3 flex items-center justify-between cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/80 border-l-4 border-blue-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-800">{p.name}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                              {p.no_rm}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {p.gender === 'P' ? 'Wanita' : p.gender === 'L' ? 'Pria' : 'Pasien'}{p.age ? `, ${p.age} th` : ''} • Profesi: <strong>{p.occupation || 'Umum'}</strong>
                          </span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                      </div>
                    );
                  })
                )}
              </div>

              {selectedPatient && (
                <div className="p-3 bg-blue-50/60 rounded-none border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block">Pasien Terpilih: {selectedPatient.name} ({selectedPatient.no_rm})</span>
                    <span className="text-[11px] text-blue-800">
                      Riwayat: {selectedPatient.chronic_conditions || 'Tidak ada'} | Alergi: {selectedPatient.allergies || 'Tidak ada'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DAFTARKAN PASIEN BARU */}
          {activeTab === 'new' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Nama Lengkap Pasien *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bpk. Bambang Subagyo"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Usia (Tahun) *</label>
                <input
                  type="number"
                  required
                  min="1"
                  max="120"
                  placeholder="Contoh: 48"
                  value={newAge}
                  onChange={(e) => setNewAge(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Jenis Kelamin</label>
                <select
                  value={newGender}
                  onChange={(e) => setNewGender(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="L">Laki-laki (Pria)</option>
                  <option value="P">Perempuan (Wanita)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">
                  Pekerjaan / Aktivitas Sehari-hari (Faktor Ergonomi)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Supir Bus Malam (duduk > 10 jam/hari), Staff IT, Buruh Bangunan"
                  value={newOccupation}
                  onChange={(e) => setNewOccupation(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Riwayat Alergi Obat</label>
                <input
                  type="text"
                  placeholder="Contoh: Alergi Penisilin / NSAID"
                  value={newAllergies}
                  onChange={(e) => setNewAllergies(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Riwayat Penyakit Terdahulu</label>
                <input
                  type="text"
                  placeholder="Contoh: Maag kronis, Asma, Diabetes"
                  value={newChronic}
                  onChange={(e) => setNewChronic(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 rounded-none border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* SECTION: TANDA-TANDA VITAL AWAL HARI INI */}
          <div className="p-4 rounded-none bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center gap-2 font-bold text-slate-800 text-xs uppercase tracking-wider">
              <Activity className="w-4 h-4 text-rose-600" />
              <span>Tanda Vital Awal Hari Ini (Hasil Tensimeter / Triase)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-600 block mb-1">Tensi Sistolik</label>
                <div className="flex items-center">
                  <input
                    type="number"
                    placeholder="120"
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-800"
                  />
                  <span className="text-[10px] text-slate-400 ml-1">mmHg</span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 block mb-1">Tensi Diastolik</label>
                <div className="flex items-center">
                  <input
                    type="number"
                    placeholder="80"
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none font-bold text-slate-800"
                  />
                  <span className="text-[10px] text-slate-400 ml-1">mmHg</span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 block mb-1">Denyut Nadi</label>
                <div className="flex items-center">
                  <input
                    type="number"
                    placeholder="80"
                    value={heartRate}
                    onChange={(e) => setHeartRate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 ml-1">bpm</span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-600 block mb-1">Suhu Tubuh</label>
                <div className="flex items-center">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="36.5"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white rounded-none border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 ml-1">°C</span>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 italic">
              * Tanda vital ini akan memandu dosis farmasi dan menentukan apakah bekam basah aman/diindikasikan.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleSkip}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1 transition-colors cursor-pointer"
            >
              Lewati (Mode Tamu Cepat)
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-none transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-none shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <span>Mulai Wawancara Klinis</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </form>

      </div>
    </div>
  );
}
