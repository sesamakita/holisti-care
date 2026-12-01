import { supabase } from '../services/supabaseService.js';

const CLINIC_KINDS = ['clinic', 'therapy', 'home_practice'];
const HOMECARE_KINDS = ['nurse_homecare', 'midwife_homecare'];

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
      .order('verification_status', { ascending: false })
      .order('created_at', { ascending: false });

    if (kind && kind !== 'all') {
      query = query.eq('provider_kind', kind);
    } else if (group === 'clinics') {
      query = query.in('provider_kind', CLINIC_KINDS);
    } else if (group === 'homecare') {
      query = query.in('provider_kind', HOMECARE_KINDS);
    }

    if (province && province.trim() !== '') {
      query = query.ilike('province', `%${province.trim()}%`);
    }

    if (city && city.trim() !== '') {
      query = query.ilike('city', `%${city.trim()}%`);
    }

    if (district && district.trim() !== '') {
      query = query.ilike('district', `%${district.trim()}%`);
    }

    if (village && village.trim() !== '') {
      query = query.ilike('village', `%${village.trim()}%`);
    }

    if (verified === 'true') {
      query = query.eq('verification_status', 'verified');
    }

    if (q && q.trim() !== '') {
      const term = q.trim();
      query = query.or(
        `name.ilike.%${term}%,specialty.ilike.%${term}%,bio.ilike.%${term}%,village.ilike.%${term}%,district.ilike.%${term}%,city.ilike.%${term}%,province.ilike.%${term}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      console.warn('listProviders error:', error.message);
      return res.json({ success: true, providers: [] });
    }

    const providers = (data || []).map((p) => ({
      ...p,
      services: (p.services || []).filter((s) => s.is_active !== false)
    }));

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
