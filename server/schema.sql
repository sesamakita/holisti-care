-- ========================================================
-- SKRIP INISIALISASI & MIGRASI DATABASE HOLISTICARE (SUPABASE)
-- Jalankan skrip ini di: Supabase Dashboard -> SQL Editor -> Run
-- ========================================================

-- 1. Tabel Profil Pengguna (Terhubung ke Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT NOT NULL,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'clinic', 'homecare')),
    province TEXT,
    city TEXT,
    district TEXT,
    village TEXT,
    address TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS village TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS allergies TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS chronic_conditions TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact TEXT;

-- 2. Tabel Penyedia Layanan (Klinik, Terapi, Praktek Rumahan, Perawat/Bidan Homecare)
CREATE TABLE IF NOT EXISTS public.providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    provider_kind TEXT NOT NULL CHECK (
        provider_kind IN ('clinic', 'therapy', 'home_practice', 'nurse_homecare', 'midwife_homecare')
    ),
    specialty TEXT DEFAULT 'Layanan Kesehatan Umum',
    province TEXT,
    city TEXT NOT NULL,
    district TEXT NOT NULL,
    village TEXT,
    address TEXT,
    phone TEXT,
    bio TEXT,
    str_number TEXT,
    sip_number TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        verification_status IN ('pending', 'verified', 'rejected')
    ),
    schedule_info JSONB DEFAULT '{
      "days": "Senin - Sabtu",
      "hours": "08:00 - 20:00",
      "accepts_walkin": true,
      "accepts_homecare": false
    }'::jsonb,
    homecare_fee INTEGER DEFAULT 0,
    homecare_coverage TEXT,
    image_url TEXT,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS village TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS homecare_fee INTEGER DEFAULT 0;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS homecare_coverage TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS str_expiry DATE;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS sip_expiry DATE;
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP WITH TIME ZONE;

-- 3. Tabel Layanan & Tarif Transparan
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    service_mode TEXT NOT NULL DEFAULT 'clinic' CHECK (service_mode IN ('clinic', 'homecare', 'both')),
    price INTEGER NOT NULL DEFAULT 0,
    duration_minutes INTEGER DEFAULT 30,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_service_mode_check;
ALTER TABLE public.services ADD CONSTRAINT services_service_mode_check CHECK (service_mode IN ('clinic', 'homecare', 'both'));

-- 4. Tabel Master Pasien (Dengan Isolasi Multi-Tenant per Provider)
CREATE TABLE IF NOT EXISTS public.patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    no_rm TEXT UNIQUE NOT NULL, -- Contoh: RM-2026-0001
    name TEXT NOT NULL,
    gender TEXT CHECK (gender IN ('L', 'P')),
    age INTEGER,
    occupation TEXT,
    phone TEXT,
    address TEXT,
    allergies TEXT DEFAULT 'Tidak ada alergi obat',
    chronic_conditions TEXT DEFAULT 'Tidak ada',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.patients ALTER COLUMN age DROP NOT NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS address TEXT;

-- 5. Tabel Booking, Antrean Klinik & Kunjungan Homecare
CREATE TABLE IF NOT EXISTS public.bookings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    patient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
    booking_type TEXT NOT NULL CHECK (
        booking_type IN ('clinic_appointment', 'clinic_walkin', 'homecare_visit')
    ),
    queue_number TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT,
    patient_address TEXT,
    chief_complaint TEXT NOT NULL,
    scheduled_date DATE NOT NULL DEFAULT CURRENT_DATE,
    scheduled_time TEXT DEFAULT '09:00',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled', 'no_show')
    ),
    notes TEXT,
    consultation_session_id TEXT,
    is_emergency_cleared BOOLEAN DEFAULT false,
    consent_accepted BOOLEAN DEFAULT false,
    companion_name TEXT,
    companion_phone TEXT,
    location_landmark TEXT,
    rejection_reason TEXT,
    checkin_pin TEXT,
    homecare_fee INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS is_emergency_cleared BOOLEAN DEFAULT false;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS consent_accepted BOOLEAN DEFAULT false;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS companion_name TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS companion_phone TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS location_landmark TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS checkin_pin TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS homecare_fee INTEGER DEFAULT 0;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS allergies_info TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS patient_rating INTEGER CHECK (patient_rating BETWEEN 1 AND 5);
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS patient_review TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS provider_reply TEXT;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS provider_replied_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_status_check CHECK (
  status IN ('pending', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled', 'no_show')
);

-- 6. Tabel Rekam Medis Sesi Konsultasi (Clinical Co-Pilot & SOAP)
CREATE TABLE IF NOT EXISTS public.consultation_sessions (
    id TEXT PRIMARY KEY,
    provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL,
    patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    turn INTEGER DEFAULT 1,
    urgency_level TEXT DEFAULT 'routine',
    is_concluded BOOLEAN DEFAULT false,
    chief_complaint TEXT,
    vital_signs JSONB DEFAULT '{
      "systolic": null,
      "diastolic": null,
      "heart_rate": null,
      "temperature": null
    }'::jsonb,
    identified_symptoms JSONB DEFAULT '[]'::jsonb,
    hypotheses JSONB DEFAULT '[]'::jsonb,
    history JSONB DEFAULT '[]'::jsonb,
    soap_report JSONB,
    is_locked BOOLEAN DEFAULT false,
    locked_at TIMESTAMP WITH TIME ZONE,
    locked_by TEXT,
    addendums JSONB DEFAULT '[]'::jsonb
);

ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS provider_id UUID REFERENCES public.providers(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS locked_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS locked_by TEXT;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS addendums JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS vital_signs JSONB DEFAULT '{
  "systolic": null,
  "diastolic": null,
  "heart_rate": null,
  "temperature": null
}'::jsonb;

-- 7. Tabel Invoice / Billing Sederhana
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT UNIQUE NOT NULL,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL,
    provider_id UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    patient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    patient_name TEXT NOT NULL,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_amount INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
    payment_method TEXT DEFAULT 'cash' CHECK (payment_method IN ('cash', 'transfer', 'qris')),
    paid_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. Tabel Notifikasi Lintas-User (Pasien, Klinik & Homecare)
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL DEFAULT 'info',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    target_tab TEXT,
    booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 9. Indeks Pencarian
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications (user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_providers_region ON public.providers (province, city, district, village);
CREATE INDEX IF NOT EXISTS idx_providers_city_district ON public.providers (city, district);
CREATE INDEX IF NOT EXISTS idx_providers_kind ON public.providers (provider_kind);
CREATE INDEX IF NOT EXISTS idx_providers_owner ON public.providers (owner_id);
CREATE INDEX IF NOT EXISTS idx_services_provider ON public.services (provider_id);
CREATE INDEX IF NOT EXISTS idx_bookings_provider_date ON public.bookings (provider_id, scheduled_date DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_patient_user ON public.bookings (patient_user_id);
CREATE INDEX IF NOT EXISTS idx_invoices_provider ON public.invoices (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_created_at ON public.consultation_sessions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_patient_id ON public.consultation_sessions (patient_id);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_provider_id ON public.consultation_sessions (provider_id);
CREATE INDEX IF NOT EXISTS idx_patients_no_rm ON public.patients (no_rm);
CREATE INDEX IF NOT EXISTS idx_patients_provider_id ON public.patients (provider_id);

-- 9. Trigger Otomatis Pembuatan Profil saat Register di Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, phone, province, city, district, village, address)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'patient'),
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'province',
    NEW.raw_user_meta_data->>'city',
    NEW.raw_user_meta_data->>'district',
    NEW.raw_user_meta_data->>'village',
    NEW.raw_user_meta_data->>'address'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 10. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

-- Profiles: user kelola profil sendiri
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Providers: Direktori publik boleh dibaca siapa saja (anon & authenticated), write hanya owner
DROP POLICY IF EXISTS "Public can view active providers" ON public.providers;
CREATE POLICY "Public can view active providers" ON public.providers
  FOR SELECT USING (is_active = true OR auth.uid() = owner_id);

DROP POLICY IF EXISTS "Owners can manage own providers" ON public.providers;
CREATE POLICY "Owners can manage own providers" ON public.providers
  FOR ALL USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);

-- Services: Publik bisa lihat layanan aktif, pemilik provider bisa kelola
DROP POLICY IF EXISTS "Public can view active services" ON public.services;
CREATE POLICY "Public can view active services" ON public.services
  FOR SELECT USING (
    is_active = true OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Provider owners can manage services" ON public.services;
CREATE POLICY "Provider owners can manage services" ON public.services
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = services.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Patients: Terisolasi ketat ke pemilik provider terkait (dan user pasien sendiri untuk baca)
DROP POLICY IF EXISTS "Provider owners can manage their patients" ON public.patients;
CREATE POLICY "Provider owners can manage their patients" ON public.patients
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = patients.provider_id AND p.owner_id = auth.uid()
    ) OR user_id = auth.uid()
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = patients.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Bookings: Pasien melihat booking miliknya, Provider melihat booking yang ditujukan padanya
DROP POLICY IF EXISTS "Users and providers can view relevant bookings" ON public.bookings;
CREATE POLICY "Users and providers can view relevant bookings" ON public.bookings
  FOR SELECT USING (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Authenticated users can create bookings" ON public.bookings;
CREATE POLICY "Authenticated users can create bookings" ON public.bookings
  FOR INSERT WITH CHECK (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Providers and patients can update bookings" ON public.bookings;
CREATE POLICY "Providers and patients can update bookings" ON public.bookings
  FOR UPDATE USING (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = bookings.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Consultation Sessions: Terisolasi ketat ke pemilik provider (+ akses baca pasien untuk sesi miliknya yang tertaut)
DROP POLICY IF EXISTS "Provider owners can manage consultation sessions" ON public.consultation_sessions;
CREATE POLICY "Provider owners can manage consultation sessions" ON public.consultation_sessions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = consultation_sessions.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = consultation_sessions.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Patients can view linked consultation sessions" ON public.consultation_sessions;
CREATE POLICY "Patients can view linked consultation sessions" ON public.consultation_sessions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.consultation_session_id = consultation_sessions.id
        AND b.patient_user_id = auth.uid()
    )
  );

-- Invoices: Pasien bisa lihat invoice miliknya, Provider bisa kelola invoice miliknya
DROP POLICY IF EXISTS "Patients and providers can view invoices" ON public.invoices;
CREATE POLICY "Patients and providers can view invoices" ON public.invoices
  FOR SELECT USING (
    patient_user_id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Provider owners can manage invoices" ON public.invoices;
CREATE POLICY "Provider owners can manage invoices" ON public.invoices
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  ) WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers p WHERE p.id = invoices.provider_id AND p.owner_id = auth.uid()
    )
  );

-- Notifications: User membaca/menandai miliknya, peserta booking sah dapat mengirim notifikasi ke pihak lawan
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Participants can create notifications" ON public.notifications;
CREATE POLICY "Participants can create notifications" ON public.notifications
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      user_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.bookings b
        JOIN public.providers p ON p.id = b.provider_id
        WHERE b.id = notifications.booking_id
          AND (
            (b.patient_user_id = auth.uid() AND p.owner_id = notifications.user_id)
            OR (p.owner_id = auth.uid() AND b.patient_user_id = notifications.user_id)
          )
      )
    )
  );
