import React from 'react';
import Icon from './Icon';

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'soft' | 'danger';
type Size    = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: string;
  iconRight?: string;
  loading?: boolean;
  fullWidth?: boolean;
}

const sizes: Record<Size, React.CSSProperties> = {
  xs: { height: 28,  padding: '0 10px', fontSize: 12, borderRadius: 8  },
  sm: { height: 34,  padding: '0 14px', fontSize: 13, borderRadius: 10 },
  md: { height: 42,  padding: '0 18px', fontSize: 14, borderRadius: 12 },
  lg: { height: 52,  padding: '0 24px', fontSize: 15, borderRadius: 14 },
  xl: { height: 60,  padding: '0 30px', fontSize: 16, borderRadius: 16 },
};

const variants: Record<Variant, React.CSSProperties> = {
  primary:   { background: 'var(--primary-700)', color: 'white',              boxShadow: 'var(--shadow-glow-primary)', border: '1px solid transparent' },
  accent:    { background: 'var(--accent)',       color: 'white',              boxShadow: 'var(--shadow-glow-teal)',    border: '1px solid transparent' },
  secondary: { background: 'white',              color: 'var(--primary-700)', boxShadow: 'var(--shadow-xs)',           border: '1px solid var(--neutral-200)' },
  ghost:     { background: 'transparent',         color: 'var(--neutral-700)', border: '1px solid transparent' },
  soft:      { background: 'var(--primary-50)',   color: 'var(--primary-700)', border: '1px solid transparent' },
  danger:    { background: 'var(--danger-600)',   color: 'white',              border: '1px solid transparent' },
};

const Button: React.FC<ButtonProps> = ({
  children, variant = 'primary', size = 'md', icon, iconRight,
  loading, fullWidth, disabled, style, onClick, ...rest
}) => {
  const iconSize = size === 'lg' ? 18 : size === 'sm' ? 14 : 16;
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      onClick={disabled || loading ? undefined : onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        fontFamily: 'inherit', fontWeight: 600, letterSpacing: '-0.005em',
        transition: 'all 0.15s ease', cursor: disabled ? 'not-allowed' : 'pointer',
        whiteSpace: 'nowrap', width: fullWidth ? '100%' : 'auto',
        opacity: disabled ? 0.5 : 1,
        ...sizes[size],
        ...variants[variant],
        ...style,
      }}
      onMouseEnter={(e) => { if (!disabled) (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-1px)'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)'; }}
    >
      {loading ? <Icon name="activity" size={iconSize} /> : icon && <Icon name={icon} size={iconSize} />}
      {children}
      {!loading && iconRight && <Icon name={iconRight} size={iconSize} />}
    </button>
  );
};

export default Button;
