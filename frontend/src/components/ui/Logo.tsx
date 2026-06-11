import React from 'react';

interface LogoProps {
  size?: number;
  color?: string;
  accent?: string;
  src?: string;
  name?: string;
}

const Logo: React.FC<LogoProps> = ({ size = 32, color = 'var(--primary-700)', accent = 'var(--accent)', src, name }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    {src ? (
      <img src={src} alt={name ?? 'Logo'} style={{ width: size, height: size, objectFit: 'contain' }} />
    ) : (
      <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
        <circle cx="20" cy="20" r="18" stroke={color} strokeWidth="2.5" fill="white" />
        <circle cx="20" cy="20" r="14" fill={color} opacity="0.08" />
        <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill={color} />
        <circle cx="30" cy="10" r="3.5" fill={accent} />
      </svg>
    )}
    <div style={{ fontWeight: 800, fontSize: 18, color, letterSpacing: '-0.02em', lineHeight: 1 }}>
      {name ?? 'MediCare360'}
    </div>
  </div>
);

export default Logo;
