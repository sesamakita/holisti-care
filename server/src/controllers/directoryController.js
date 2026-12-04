import { supabase } from '../services/supabaseService.js';

const CLINIC_KINDS = ['clinic', 'therapy', 'home_practice'];

const PROVIDER_KIND_LABELS = {
  clinic: 'Klinik Dokter Umum',
  therapy: 'Klinik Terapi Holistik',
  home_practice: 'Praktek Dokter Rumahan',
  nurse_homecare: 'Perawat Homecare Lokal',
  midwife_homecare: 'Bidan Homecare Lokal'
};

/**
 * Mengumpulkan seluruh teks/kata kunci yang tampil pada card direktori publik
 * sehingga pencarian `q` mencakup nama, kategori, spesialisasi, wilayah, jadwal, bio, STR/SIP, dan daftar layanan/terapi.
 */
function buildProviderSearchText(provider) {
  const kindLabel = PROVIDER_KIND_LABELS[provider.provider_kind] || '';
  const verifiedText = provider.verification_status === 'verified' ? 'str sip terverifikasi' : '';
  const homecareText = provider.schedule_info?.accepts_homecare ? 'homecare home visit layanan rumah' : '';
  const scheduleText = provider.schedule_info
    ? `${provider.schedule_info.days || ''} ${provider.schedule_info.hours || ''}`
    : '';
  const servicesText = (provider.services || [])
    .map((s) => `${s.title || ''} ${s.description || ''} ${s.service_mode || ''} ${s.price ?? ''}`)
    .join(' ');

  return [
    provider.name,
    provider.specialty,
    provider.provider_kind,
    kindLabel,
    provider.bio,
    provider.village,
    provider.district,
    provider.city,
    provider.province,
    provider.address,
    provider.homecare_coverage,
    homecareText,
    scheduleText,
    verifiedText,
    servicesText
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/**
 * Direktori Publik: Mencari Klinik, Terapi, Praktek Rumahan, serta Perawat & Bidan Homecare Lokal
 */
export async function listProviders(req, res) {
  try {
    const { kind, group, province, city, district, village, q, verified } = req.query;

    let query = supabase
      .from('providers')
      .select('*, services(id, title, description, service_mode, price, duration_minutes, is_active)')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (kind && kind !== 'all') {
      query = query.eq('provider_kind', kind);
    } else if (group === 'clinics') {
      query = query.in('provider_kind', CLINIC_KINDS);
    } else if (group === 'homecare') {
      query = query.or('provider_kind.in.(nurse_homecare,midwife_homecare),schedule_info->>accepts_homecare.eq.true');
    }

    if (province && province.trim() !== '') {
      query = query.ilike('province', `%${province.trim()}%`);
    }

    if (city && city.trim() !== '') {
      query = query.ilike('city', `%${city.trim()}%`);
    }

    if (village && village.trim() !== '') {
      query = query.ilike('village', `%${village.trim()}%`);
    }

    if (verified === 'true') {
      query = query.eq('verification_status', 'verified');
    }

    const { data, error } = await query;
    if (error) {
      console.warn('listProviders error:', error.message);
      return res.json({ success: true, providers: [] });
    }

    let providers = (data || [])
      .filter((p) => p.is_suspended !== true)
      .map((p) => ({
        ...p,
        services: (p.services || []).filter((s) => s.is_active !== false)
      }));

    if (district && district.trim() !== '') {
      const cleanDistrict = district
        .trim()
        .replace(/^kecamatan\s+/i, '')
        .toLowerCase();
      if (cleanDistrict) {
        providers = providers.filter((p) => {
          const districtText = (p.district || '').toLowerCase();
          const coverageText = (p.homecare_coverage || '').toLowerCase();
          const addressText = (p.address || '').toLowerCase();
          return (
            districtText.includes(cleanDistrict) ||
            coverageText.includes(cleanDistrict) ||
            addressText.includes(cleanDistrict)
          );
        });
      }
    }

    const tokens =
      q && q.trim() !== ''
        ? q.trim().toLowerCase().split(/\s+/).filter(Boolean)
        : [];

    if (tokens.length > 0) {
      providers = providers.filter((p) => {
        const haystack = buildProviderSearchText(p);
        return tokens.every((token) => haystack.includes(token));
      });
    }

    const verificationRank = { verified: 3, pending: 2, rejected: 1 };
    const getQueryRelevance = (p) => {
      if (tokens.length === 0) return 0;
      const primary = [
        p.name,
        p.specialty,
        ...(p.services || []).map((s) => s.title)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return tokens.reduce((score, token) => score + (primary.includes(token) ? 1 : 0), 0);
    };

    providers.sort((a, b) => {
      const rankDiff =
        (verificationRank[b.verification_status] || 0) -
        (verificationRank[a.verification_status] || 0);
      if (rankDiff !== 0) return rankDiff;

      const relDiff = getQueryRelevance(b) - getQueryRelevance(a);
      if (relDiff !== 0) return relDiff;

      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    return res.json({ success: true, providers });
  } catch (err) {
    console.error('listProviders error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getProviderDetail(req, res) {
  try {
    const { id } = req.params;
    const { data, error } = await supabase
      .from('providers')
      .select('*, services(id, title, description, service_mode, price, duration_minutes, is_active)')
      .eq('id', id)
      .single();

    if (error || !data) {
      return res.status(404).json({ success: false, message: 'Penyedia layanan tidak ditemukan.' });
    }

    return res.json({
      success: true,
      provider: {
        ...data,
        services: (data.services || []).filter((s) => s.is_active !== false)
      }
    });
  } catch (err) {
    console.error('getProviderDetail error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
