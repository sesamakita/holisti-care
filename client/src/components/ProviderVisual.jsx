import React, { useState } from 'react';
import { Building2, HeartHandshake, Stethoscope, Sparkles } from 'lucide-react';
import { PROVIDER_KIND_MAP } from '../utils/holisticareHelpers';

const KIND_THEME = {
  clinic: {
    bg: 'from-slate-800 via-slate-900 to-emerald-950',
    accent: 'text-emerald-300 border-emerald-400/40 bg-emerald-950/60',
    Icon: Building2
  },
  therapy: {
    bg: 'from-teal-800 via-emerald-900 to-slate-900',
    accent: 'text-teal-200 border-teal-400/40 bg-teal-950/60',
    Icon: Sparkles
  },
  home_practice: {
    bg: 'from-slate-700 via-slate-800 to-slate-900',
    accent: 'text-sky-200 border-sky-400/40 bg-slate-950/60',
    Icon: Stethoscope
  },
  nurse_homecare: {
    bg: 'from-emerald-800 via-teal-900 to-slate-900',
    accent: 'text-emerald-200 border-emerald-400/40 bg-emerald-950/60',
    Icon: HeartHandshake
  },
  midwife_homecare: {
    bg: 'from-teal-700 via-cyan-900 to-slate-900',
    accent: 'text-cyan-200 border-cyan-400/40 bg-cyan-950/60',
    Icon: HeartHandshake
  }
};

function getInitials(name) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'HC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export default function ProviderVisual({
  provider,
  variant = 'cover',
  compact = false,
  className = ''
}) {
  const [failedUrl, setFailedUrl] = useState(null);

  const isAvatar = variant === 'avatar' || compact;
  const imageUrl = isAvatar ? provider?.avatar_url : provider?.image_url;
  const theme = KIND_THEME[provider?.provider_kind] || KIND_THEME.clinic;
  const Icon = theme.Icon;
  const kindLabel = PROVIDER_KIND_MAP[provider?.provider_kind]?.label || 'Layanan Kesehatan';

  if (imageUrl && failedUrl !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={provider?.name || (isAvatar ? 'Logo atau foto profil' : 'Foto penyedia layanan')}
        loading="lazy"
        onError={() => setFailedUrl(imageUrl)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${theme.bg} relative overflow-hidden flex items-center justify-center select-none ${className}`}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.28) 1px, transparent 1px)',
          backgroundSize: isAvatar ? '10px 10px' : '24px 24px'
        }}
      />

      {isAvatar ? (
        <div className="relative z-10 flex flex-col items-center justify-center text-white leading-none">
          <Icon className="w-4 h-4 text-emerald-300 mb-0.5" />
          <span className="font-mono font-extrabold text-[11px] tracking-wider">
            {getInitials(provider?.name)}
          </span>
        </div>
      ) : (
        <div className="relative z-10 flex items-center gap-3 px-4 pt-5">
          <div className={`w-11 h-11 border flex items-center justify-center shrink-0 ${theme.accent}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 text-left">
            <span className="block font-mono text-lg font-extrabold tracking-widest text-white/90 leading-none">
              {getInitials(provider?.name)}
            </span>
            <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-slate-300/80 mt-1 truncate max-w-[180px]">
              {kindLabel}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
