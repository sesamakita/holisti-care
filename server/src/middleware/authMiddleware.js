import { supabase, createUserSupabase } from '../services/supabaseService.js';

/**
 * Middleware opsional: memverifikasi Bearer token jika ada, lalu menyisipkan req.user, req.profile, req.provider, dan req.db
 */
export async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      req.user = null;
      req.profile = null;
      req.provider = null;
      req.db = supabase;
      return next();
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      req.user = null;
      req.profile = null;
      req.provider = null;
      req.db = supabase;
      return next();
    }

    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      req.user = null;
      req.profile = null;
      req.provider = null;
      req.db = supabase;
      return next();
    }

    const db = createUserSupabase(token);
    req.user = user;
    req.accessToken = token;
    req.db = db;

    const { data: profile } = await db
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    req.profile = profile || {
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Pengguna',
      role: user.user_metadata?.role || 'patient'
    };

    if (req.profile.role === 'clinic' || req.profile.role === 'homecare') {
      const { data: provider } = await db
        .from('providers')
        .select('*')
        .eq('owner_id', user.id)
        .maybeSingle();
      req.provider = provider || null;
    } else {
      req.provider = null;
    }

    return next();
  } catch (err) {
    console.error('optionalAuth error:', err);
    req.user = null;
    req.db = supabase;
    return next();
  }
}

/**
 * Middleware wajib login
 */
export async function requireAuth(req, res, next) {
  await optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Silakan masuk (login) terlebih dahulu untuk mengakses fitur ini.'
      });
    }
    return next();
  });
}

/**
 * Middleware pengecekan peran (role)
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !req.profile) {
      return res.status(401).json({
        success: false,
        message: 'Autentikasi diperlukan.'
      });
    }
    if (!allowedRoles.includes(req.profile.role)) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki izin peran untuk mengakses fitur ini.'
      });
    }
    return next();
  };
}
