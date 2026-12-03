import { supabase, createUserSupabase } from '../services/supabaseService.js';

const VALID_ROLES = ['patient', 'clinic', 'homecare'];
const VALID_PROVIDER_KINDS = ['clinic', 'therapy', 'home_practice', 'nurse_homecare', 'midwife_homecare'];

export async function register(req, res) {
  try {
    const {
      email,
      password,
      full_name,
      role = 'patient',
      phone,
      province,
      city,
      district,
      village,
      address,
      provider_name,
      provider_kind,
      specialty,
      str_number,
      sip_number,
      str_expiry,
      sip_expiry,
      provider_terms_accepted
    } = req.body || {};

    if (!email || !password || !full_name) {
      return res.status(400).json({
        success: false,
        message: 'Email, password, dan nama lengkap wajib diisi.'
      });
    }

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: 'Peran pengguna tidak valid.' });
    }

    if ((role === 'clinic' || role === 'homecare') && !provider_terms_accepted) {
      return res.status(400).json({
        success: false,
        message: 'Anda wajib menyetujui Pakta Integritas & Hak/Kewajiban Penyedia Jasa untuk mendaftar.'
      });
    }

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: full_name.trim(),
          role,
          phone: phone?.trim() || null,
          province: province?.trim() || null,
          city: city?.trim() || null,
          district: district?.trim() || null,
          village: village?.trim() || null,
          address: address?.trim() || null
        }
      }
    });

    if (authError) {
      return res.status(400).json({ success: false, message: authError.message });
    }

    const user = authData.user;
    const session = authData.session;

    let profile = null;
    let provider = null;

    if (session?.access_token && user) {
      const db = createUserSupabase(session.access_token);
      const { data: upsertedProfile } = await db
        .from('profiles')
        .upsert({
          id: user.id,
          email: user.email,
          full_name: full_name.trim(),
          role,
          phone: phone?.trim() || null,
          province: province?.trim() || null,
          city: city?.trim() || null,
          district: district?.trim() || null,
          village: village?.trim() || null,
          address: address?.trim() || null
        })
        .select()
        .single();

      profile = upsertedProfile;

      if (role === 'clinic' || role === 'homecare') {
        const defaultKind = role === 'clinic' ? 'clinic' : 'nurse_homecare';
        const resolvedKind = VALID_PROVIDER_KINDS.includes(provider_kind) ? provider_kind : defaultKind;
        const { data: createdProvider } = await db
          .from('providers')
          .insert({
            owner_id: user.id,
            name: provider_name?.trim() || full_name.trim(),
            provider_kind: resolvedKind,
            specialty: specialty?.trim() || (role === 'clinic' ? 'Klinik & Praktek Umum' : 'Layanan Homecare'),
            province: province?.trim() || null,
            city: city?.trim() || 'Jakarta',
            district: district?.trim() || 'Pusat',
            village: village?.trim() || null,
            address: address?.trim() || '',
            phone: phone?.trim() || '',
            str_number: str_number?.trim() || null,
            sip_number: sip_number?.trim() || null,
            verification_status: (str_number || sip_number) ? 'verified' : 'pending',
            schedule_info: {
              days: 'Senin - Sabtu',
              hours: '08:00 - 20:00',
              accepts_walkin: role === 'clinic',
              accepts_homecare: role === 'homecare',
              daily_quota: 0,
              cancel_cutoff_hours: 2,
              str_expiry: str_expiry || null,
              sip_expiry: sip_expiry || null,
              terms_accepted_at: new Date().toISOString()
            }
          })
          .select()
          .single();

        provider = createdProvider;
      }
    }

    return res.json({
      success: true,
      requiresEmailConfirmation: !session,
      message: session
        ? 'Registrasi berhasil! Selamat datang di HolistiCare.'
        : 'Registrasi berhasil! Silakan cek email Anda untuk verifikasi akun sebelum masuk.',
      session,
      user,
      profile,
      provider
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email dan password wajib diisi.' });
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });

    if (error) {
      return res.status(401).json({ success: false, message: error.message });
    }

    const { session, user } = data;
    const db = createUserSupabase(session.access_token);

    let { data: profile } = await db
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) {
      const meta = user.user_metadata || {};
      const { data: inserted } = await db
        .from('profiles')
        .upsert({
          id: user.id,
          email: user.email,
          full_name: meta.full_name || user.email.split('@')[0],
          role: meta.role || 'patient',
          phone: meta.phone || null,
          province: meta.province || null,
          city: meta.city || null,
          district: meta.district || null,
          village: meta.village || null,
          address: meta.address || null
        })
        .select()
        .single();
      profile = inserted;
    }

    let provider = null;
    if (profile?.role === 'clinic' || profile?.role === 'homecare') {
      const { data: prov } = await db
        .from('providers')
        .select('*')
        .eq('owner_id', user.id)
        .maybeSingle();
      provider = prov || null;

      // Sinkronisasi otomatis provider jika user baru pertama kali login setelah konfirmasi email
      if (!provider) {
        const defaultKind = profile.role === 'clinic' ? 'clinic' : 'nurse_homecare';
        const { data: createdProvider } = await db
          .from('providers')
          .insert({
            owner_id: user.id,
            name: profile.full_name,
            provider_kind: defaultKind,
            specialty: profile.role === 'clinic' ? 'Klinik & Praktek Umum' : 'Layanan Homecare',
            province: profile.province || null,
            city: profile.city || 'Jakarta',
            district: profile.district || 'Pusat',
            village: profile.village || null,
            address: profile.address || '',
            phone: profile.phone || ''
          })
          .select()
          .single();
        provider = createdProvider || null;
      }
    }

    return res.json({
      success: true,
      session,
      user,
      profile,
      provider
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function getMe(req, res) {
  return res.json({
    success: true,
    user: req.user,
    profile: req.profile,
    provider: req.provider
  });
}

export async function updateMe(req, res) {
  try {
    const {
      full_name,
      phone,
      province,
      city,
      district,
      village,
      address,
      allergies,
      chronic_conditions,
      emergency_contact
    } = req.body || {};

    const updateFields = {
      full_name: full_name?.trim() || req.profile.full_name,
      phone: phone?.trim() || null,
      province: province?.trim() || null,
      city: city?.trim() || null,
      district: district?.trim() || null,
      village: village?.trim() || null,
      address: address?.trim() || null,
      updated_at: new Date().toISOString()
    };

    if (allergies !== undefined) updateFields.allergies = allergies?.trim() || null;
    if (chronic_conditions !== undefined) {
      updateFields.chronic_conditions = chronic_conditions?.trim() || null;
    }
    if (emergency_contact !== undefined) {
      updateFields.emergency_contact = emergency_contact?.trim() || null;
    }

    const { data, error } = await req.db
      .from('profiles')
      .update(updateFields)
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    return res.json({ success: true, profile: data });
  } catch (err) {
    console.error('updateMe error:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
