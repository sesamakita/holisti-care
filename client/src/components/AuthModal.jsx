import React, { useState } from 'react';
import { X, LogIn, UserPlus, Building2, HeartHandshake, User, Loader2, AlertCircle } from 'lucide-react';
import { apiLogin, apiRegister } from '../services/api';
import { PROVIDER_KINDS } from '../utils/holisticareHelpers';
import RegionSelector from './RegionSelector';

export default function AuthModal({ isOpen, onClose, onSuccess }) {
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [providerName, setProviderName] = useState('');
  const [providerKind, setProviderKind] = useState('clinic');
  const [specialty, setSpecialty] = useState('');
  const [strNumber, setStrNumber] = useState('');
  const [sipNumber, setSipNumber] = useState('');
  const [strExpiry, setStrExpiry] = useState('');
  const [sipExpiry, setSipExpiry] = useState('');
  const [providerTermsAccepted, setProviderTermsAccepted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [infoMsg, setInfoMsg] = useState(null);

  if (!isOpen) return null;

  const handleRoleSelect = (newRole) => {
    setRole(newRole);
    if (newRole === 'clinic') setProviderKind('clinic');
    if (newRole === 'homecare') setProviderKind('nurse_homecare');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await apiLogin(email, password);
        onSuccess(res);
        onClose();
      } else {
        const res = await apiRegister({
          email,
          password,
          full_name: fullName,
          role,
          phone,
          province,
          city,
          district,
          village,
          address,
          provider_name: providerName || fullName,
          provider_kind: providerKind,
          specialty,
          str_number: strNumber,
          sip_number: sipNumber,
          str_expiry: strExpiry || null,
          sip_expiry: sipExpiry || null,
          provider_terms_accepted: providerTermsAccepted
        });
        if (res.requiresEmailConfirmation) {
          setInfoMsg(res.message);
          setMode('login');
        } else {
          onSuccess(res);
          onClose();
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredKinds = PROVIDER_KINDS.filter((k) =>
    role === 'clinic' ? k.group === 'clinics' : k.group === 'homecare'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-lg border border-slate-900 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-300 bg-slate-50">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-700">
              Akses Akun LayananSehat
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              {mode === 'login' ? 'Masuk ke Platform' : 'Registrasi Akun Baru'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center border border-slate-300 bg-white text-slate-600 hover:bg-slate-900 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Grid Switch */}
        <div className="grid grid-cols-2 border-b border-slate-300 divide-x divide-slate-300">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); }}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer min-h-[44px] ${
              mode === 'login'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Masuk
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(null); }}
            className={`flex items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer min-h-[44px] ${
              mode === 'register'
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            Daftar Baru
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2.5 p-3 bg-rose-50 border border-rose-400 text-rose-800 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {infoMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-400 text-emerald-900 text-xs leading-relaxed">
              {infoMsg}
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label className="block swiss-label mb-2">Daftar Sebagai</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-300 gap-px border border-slate-300">
                  {[
                    { id: 'patient', label: 'Pasien / Keluarga', icon: User },
                    { id: 'clinic', label: 'Klinik / Dokter / Terapi', icon: Building2 },
                    { id: 'homecare', label: 'Perawat / Bidan Lokal', icon: HeartHandshake }
                  ].map((r) => {
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleRoleSelect(r.id)}
                        className={`flex items-center gap-2 p-3 text-left text-xs font-bold transition-colors cursor-pointer min-h-[44px] ${
                          role === r.id
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="leading-tight">{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block swiss-label mb-1">Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="cth: dr. Sinta Wijaya"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block swiss-label mb-1">No. HP / WhatsApp</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812xxxx"
                    className="w-full px-3 py-2.5 text-sm font-mono border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>

              <RegionSelector
                province={province}
                city={city}
                district={district}
                village={village}
                required
                onChange={(reg) => {
                  setProvince(reg.province);
                  setCity(reg.city);
                  setDistrict(reg.district);
                  setVillage(reg.village);
                }}
              />

              <div>
                <label className="block swiss-label mb-1">Detail Alamat (Jalan / RT-RW / Patokan)</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="cth: Jl. Merdeka No. 12, RT 02/RW 05"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
                />
              </div>

              {(role === 'clinic' || role === 'homecare') && (
                <div className="p-4 bg-slate-50 border border-slate-300 space-y-3">
                  <p className="swiss-label text-slate-800">Informasi Praktek & Kredensial</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block swiss-label mb-1">Nama Klinik / Praktek</label>
                      <input
                        type="text"
                        value={providerName}
                        onChange={(e) => setProviderName(e.target.value)}
                        placeholder={role === 'clinic' ? 'Klinik Sehat / Praktek dr. X' : 'Homecare Ns. Sari'}
                        className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">Kategori</label>
                      <select
                        value={providerKind}
                        onChange={(e) => setProviderKind(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      >
                        {filteredKinds.map((k) => (
                          <option key={k.value} value={k.value}>{k.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block swiss-label mb-1">Spesialisasi</label>
                      <input
                        type="text"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="Umum / Luka / ANC"
                        className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">No. STR</label>
                      <input
                        type="text"
                        value={strNumber}
                        onChange={(e) => setStrNumber(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">No. SIP</label>
                      <input
                        type="text"
                        value={sipNumber}
                        onChange={(e) => setSipNumber(e.target.value)}
                        placeholder="Opsional"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block swiss-label mb-1">Berlaku STR s/d (Opsional)</label>
                      <input
                        type="date"
                        value={strExpiry}
                        onChange={(e) => setStrExpiry(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block swiss-label mb-1">Berlaku SIP s/d (Opsional)</label>
                      <input
                        type="date"
                        value={sipExpiry}
                        onChange={(e) => setSipExpiry(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-slate-300 space-y-2 text-[11px] text-slate-700 leading-relaxed">
                    <p className="font-bold uppercase tracking-wider text-slate-900">
                      Hak & Kewajiban Mitra Penyedia Jasa
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                      <li><strong>Hak:</strong> Mengatur jam buka/tutup & kuota harian, menolak kasus gawat darurat IGD / di luar kewenangan STR/SIP / lokasi tidak aman, serta memberi klarifikasi atas ulasan pasien.</li>
                      <li><strong>Kewajiban:</strong> Menjamin keaslian STR/SIP, menjaga kerahasiaan rekam medis, transparan terhadap tarif, dan mengisi catatan tindakan/edukasi setelah layanan selesai.</li>
                    </ul>
                    <label className="flex items-start gap-2 pt-1 text-slate-900 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={providerTermsAccepted}
                        onChange={(e) => setProviderTermsAccepted(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-700 shrink-0"
                      />
                      <span>
                        Saya menyatakan data STR/SIP benar dan menyetujui Pakta Integritas serta Hak & Kewajiban Mitra Penyedia Jasa. *
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block swiss-label mb-1">Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div>
            <label className="block swiss-label mb-1">Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3 py-2.5 text-sm border border-slate-300 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs uppercase tracking-[0.08em] flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[44px]"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'login' ? 'Masuk Sekarang' : 'Buat Akun LayananSehat'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
