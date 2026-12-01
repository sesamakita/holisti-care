import React, { useState, useEffect } from 'react';
import { MapPin, Loader2, Edit3 } from 'lucide-react';
import { wilayahService, toTitleCase, detectVillageType } from '../services/wilayahService';

/**
 * Komponen Pemilih Wilayah Administrasi Indonesia Bertingkat (Kemendagri)
 * Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa/Kelurahan
 */
export default function RegionSelector({
  province = '',
  city = '',
  district = '',
  village = '',
  onChange,
  required = false
}) {
  const [provinces, setProvinces] = useState([]);
  const [regencies, setRegencies] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [villages, setVillages] = useState([]);

  const [selProvId, setSelProvId] = useState('');
  const [selRegId, setSelRegId] = useState('');
  const [selDistId, setSelDistId] = useState('');
  const [selVilId, setSelVilId] = useState('');

  const [loadingLevel, setLoadingLevel] = useState('');
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    let active = true;
    wilayahService.getProvinces().then((list) => {
      if (!active) return;
      setProvinces(list);
      if (province) {
        const matched = list.find(
          (p) => p.name.toLowerCase() === province.toLowerCase()
        );
        if (matched) setSelProvId(matched.id);
      }
    });
    return () => {
      active = false;
    };
  }, [province]);

  const emitChange = (next) => {
    if (onChange) {
      onChange({
        province,
        city,
        district,
        village,
        ...next
      });
    }
  };

  const handleProvChange = async (provId) => {
    setSelProvId(provId);
    setSelRegId('');
    setSelDistId('');
    setSelVilId('');
    setRegencies([]);
    setDistricts([]);
    setVillages([]);

    const provObj = provinces.find((p) => p.id === provId);
    const nextProv = provObj ? toTitleCase(provObj.name) : '';
    emitChange({ province: nextProv, city: '', district: '', village: '' });

    if (provId) {
      setLoadingLevel('regency');
      const data = await wilayahService.getRegencies(provId);
      setRegencies(data);
      setLoadingLevel('');
    }
  };

  const handleRegChange = async (regId) => {
    setSelRegId(regId);
    setSelDistId('');
    setSelVilId('');
    setDistricts([]);
    setVillages([]);

    const regObj = regencies.find((r) => r.id === regId);
    const nextCity = regObj ? toTitleCase(regObj.name) : '';
    emitChange({ city: nextCity, district: '', village: '' });

    if (regId) {
      setLoadingLevel('district');
      const data = await wilayahService.getDistricts(regId);
      setDistricts(data);
      setLoadingLevel('');
    }
  };

  const handleDistChange = async (distId) => {
    setSelDistId(distId);
    setSelVilId('');
    setVillages([]);

    const distObj = districts.find((d) => d.id === distId);
    const nextDistrict = distObj ? `Kecamatan ${toTitleCase(distObj.name)}` : '';
    emitChange({ district: nextDistrict, village: '' });

    if (distId) {
      setLoadingLevel('village');
      const data = await wilayahService.getVillages(distId);
      setVillages(data);
      setLoadingLevel('');
    }
  };

  const handleVilChange = (vilId) => {
    setSelVilId(vilId);
    const vilObj = villages.find((v) => v.id === vilId);
    if (!vilObj) {
      emitChange({ village: '' });
      return;
    }

    const detected = detectVillageType({
      villageCode: vilObj.id,
      villageName: vilObj.name,
      regencyName: city,
      districtName: district
    });
    emitChange({ village: detected.fullName });
  };

  const regionParts = [village, district, city, province].filter(Boolean);

  return (
    <div className="p-3.5 bg-slate-50 border border-slate-300 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-emerald-700" />
          <span className="swiss-label text-slate-800">Alamat Wilayah Otomatis (Kemendagri)</span>
          {loadingLevel && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />}
        </div>

        <button
          type="button"
          onClick={() => setManualMode((prev) => !prev)}
          className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wider border border-slate-300 bg-white text-slate-700 hover:bg-slate-900 hover:text-white cursor-pointer"
        >
          <Edit3 className="w-3 h-3" />
          <span>{manualMode ? 'Mode Pilih Otomatis' : 'Ketik Manual'}</span>
        </button>
      </div>

      {manualMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block swiss-label mb-1">Provinsi {required ? '*' : ''}</label>
            <input
              type="text"
              required={required}
              value={province}
              onChange={(e) => emitChange({ province: e.target.value })}
              placeholder="cth: Jawa Barat"
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div>
            <label className="block swiss-label mb-1">Kabupaten / Kota {required ? '*' : ''}</label>
            <input
              type="text"
              required={required}
              value={city}
              onChange={(e) => emitChange({ city: e.target.value })}
              placeholder="cth: Kota Bandung"
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div>
            <label className="block swiss-label mb-1">Kecamatan {required ? '*' : ''}</label>
            <input
              type="text"
              required={required}
              value={district}
              onChange={(e) => emitChange({ district: e.target.value })}
              placeholder="cth: Kecamatan Coblong"
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
            />
          </div>
          <div>
            <label className="block swiss-label mb-1">Desa / Kelurahan</label>
            <input
              type="text"
              value={village}
              onChange={(e) => emitChange({ village: e.target.value })}
              placeholder="cth: Kelurahan Dago"
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block swiss-label mb-1">1. Provinsi {required ? '*' : ''}</label>
            <select
              required={required}
              value={selProvId}
              onChange={(e) => handleProvChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white focus:outline-none focus:border-emerald-700 min-h-[40px]"
            >
              <option value="">{province ? `${province} (ganti...)` : '-- Pilih Provinsi --'}</option>
              {provinces.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block swiss-label mb-1">2. Kabupaten / Kota {required ? '*' : ''}</label>
            <select
              required={required && !city}
              disabled={!selProvId && regencies.length === 0}
              value={selRegId}
              onChange={(e) => handleRegChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-700 min-h-[40px]"
            >
              <option value="">
                {loadingLevel === 'regency'
                  ? 'Memuat Kab/Kota...'
                  : city
                    ? `${city}`
                    : '-- Pilih Kab/Kota --'}
              </option>
              {regencies.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block swiss-label mb-1">3. Kecamatan {required ? '*' : ''}</label>
            <select
              required={required && !district}
              disabled={!selRegId && districts.length === 0}
              value={selDistId}
              onChange={(e) => handleDistChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-700 min-h-[40px]"
            >
              <option value="">
                {loadingLevel === 'district'
                  ? 'Memuat Kecamatan...'
                  : district
                    ? `${district}`
                    : '-- Pilih Kecamatan --'}
              </option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block swiss-label mb-1">4. Desa / Kelurahan</label>
            <select
              disabled={!selDistId && villages.length === 0}
              value={selVilId}
              onChange={(e) => handleVilChange(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 bg-white disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:border-emerald-700 min-h-[40px]"
            >
              <option value="">
                {loadingLevel === 'village'
                  ? 'Memuat Desa/Kelurahan...'
                  : village
                    ? `${village}`
                    : '-- Pilih Desa / Kelurahan --'}
              </option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {regionParts.length > 0 && (
        <div className="px-3 py-2 bg-white border border-slate-300 text-xs text-slate-700 leading-relaxed">
          <span className="swiss-label text-emerald-700 mr-1.5">Wilayah Terpilih:</span>
          <span className="font-semibold text-slate-900">{regionParts.join(', ')}</span>
        </div>
      )}
    </div>
  );
}
