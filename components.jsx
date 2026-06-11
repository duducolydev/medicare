/* === Shared UI primitives === */

const Logo = ({ size = 32, color = 'var(--primary-700)', accent = 'var(--accent)' }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="20" r="18" stroke={color} strokeWidth="2.5" fill="white"/>
      <circle cx="20" cy="20" r="14" fill={color} opacity="0.08"/>
      <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill={color}/>
      <circle cx="30" cy="10" r="3.5" fill={accent}/>
    </svg>
    <div style={{ fontWeight: 800, fontSize: 18, color: color, letterSpacing: '-0.02em', lineHeight: 1 }}>
      MediCare<span style={{ color: accent, fontWeight: 800 }}>360</span>
    </div>
  </div>
);

/* === Button === */
const Button = ({ children, variant = 'primary', size = 'md', icon, iconRight, onClick, disabled, loading, fullWidth, as = 'button', style = {}, ...props }) => {
  const base = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    fontFamily: 'inherit', fontWeight: 600, letterSpacing: '-0.005em',
    transition: 'all 0.15s ease', cursor: disabled ? 'not-allowed' : 'pointer',
    border: '1px solid transparent', whiteSpace: 'nowrap',
    width: fullWidth ? '100%' : 'auto', opacity: disabled ? 0.5 : 1,
  };
  const sizes = {
    xs: { height: 28, padding: '0 10px', fontSize: 12, borderRadius: 8 },
    sm: { height: 34, padding: '0 14px', fontSize: 13, borderRadius: 10 },
    md: { height: 42, padding: '0 18px', fontSize: 14, borderRadius: 12 },
    lg: { height: 52, padding: '0 24px', fontSize: 15, borderRadius: 14 },
    xl: { height: 60, padding: '0 30px', fontSize: 16, borderRadius: 16 },
  };
  const variants = {
    primary: { background: 'var(--primary-700)', color: 'white', boxShadow: 'var(--shadow-glow-primary)' },
    accent: { background: 'var(--accent)', color: 'white', boxShadow: 'var(--shadow-glow-teal)' },
    secondary: { background: 'white', color: 'var(--primary-700)', borderColor: 'var(--neutral-200)', boxShadow: 'var(--shadow-xs)' },
    ghost: { background: 'transparent', color: 'var(--neutral-700)' },
    soft: { background: 'var(--primary-50)', color: 'var(--primary-700)' },
    danger: { background: 'var(--danger-600)', color: 'white' },
    'icon-only': { background: 'transparent', color: 'var(--neutral-600)' },
  };
  const Comp = as;
  return (
    <Comp
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{ ...base, ...sizes[size], ...variants[variant], ...style }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.transform = 'translateY(-1px)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; }}
      {...props}
    >
      {loading && <Icon name="activity" size={size === 'lg' ? 18 : 16} />}
      {!loading && icon && <Icon name={icon} size={size === 'lg' ? 18 : size === 'sm' ? 14 : 16} />}
      {children}
      {!loading && iconRight && <Icon name={iconRight} size={size === 'lg' ? 18 : size === 'sm' ? 14 : 16} />}
    </Comp>
  );
};

/* === Badge === */
const Badge = ({ children, tone = 'neutral', dot = false, size = 'sm', icon }) => {
  const tones = {
    neutral: { bg: 'var(--neutral-100)', fg: 'var(--neutral-700)', dot: 'var(--neutral-500)' },
    primary: { bg: 'var(--primary-50)', fg: 'var(--primary-700)', dot: 'var(--primary-500)' },
    success: { bg: 'var(--success-50)', fg: 'var(--success-700)', dot: 'var(--success-500)' },
    warning: { bg: 'var(--warning-50)', fg: 'var(--warning-700)', dot: 'var(--warning-500)' },
    danger: { bg: 'var(--danger-50)', fg: 'var(--danger-700)', dot: 'var(--danger-500)' },
    teal: { bg: 'var(--teal-50)', fg: 'var(--teal-700)', dot: 'var(--teal-500)' },
    info: { bg: 'var(--sky-100)', fg: 'var(--primary-700)', dot: 'var(--info-500)' },
  };
  const t = tones[tone];
  const sizes = {
    xs: { padding: '2px 8px', fontSize: 10.5, height: 18, borderRadius: 6 },
    sm: { padding: '3px 10px', fontSize: 11.5, height: 22, borderRadius: 7 },
    md: { padding: '4px 12px', fontSize: 12.5, height: 26, borderRadius: 8 },
  };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: t.bg, color: t.fg, fontWeight: 600, lineHeight: 1,
      ...sizes[size],
    }}>
      {dot && <span style={{ width: 6, height: 6, borderRadius: 999, background: t.dot }}/>}
      {icon && <Icon name={icon} size={11} />}
      {children}
    </span>
  );
};

/* Statut RDV badge */
const RdvStatus = ({ status }) => {
  const map = {
    pending: { label: 'En attente', tone: 'warning' },
    confirmed: { label: 'Confirmé', tone: 'success' },
    cancelled: { label: 'Annulé', tone: 'neutral' },
    completed: { label: 'Terminé', tone: 'primary' },
    'no-show': { label: 'Absence', tone: 'danger' },
  };
  const m = map[status] || map.pending;
  return <Badge tone={m.tone} dot>{m.label}</Badge>;
};

/* Avatar (initiales colorées + photo placeholder) */
const Avatar = ({ name = 'A B', size = 36, src, status, color }) => {
  const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const palette = ['#1E40AF', '#0D9488', '#7C3AED', '#DB2777', '#DC2626', '#D97706', '#65A30D', '#0891B2'];
  const bg = color || palette[name.charCodeAt(0) % palette.length];
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <div style={{
        width: size, height: size, borderRadius: '50%',
        background: src ? `url(${src}) center/cover` : `linear-gradient(135deg, ${bg}, ${bg}cc)`,
        color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 700, fontSize: size * 0.38, letterSpacing: '-0.02em',
        boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.2)',
      }}>
        {!src && initials}
      </div>
      {status && (
        <span style={{
          position: 'absolute', bottom: 0, right: 0,
          width: size * 0.3, height: size * 0.3, borderRadius: '50%',
          background: status === 'online' ? 'var(--success-500)' : status === 'busy' ? 'var(--warning-500)' : 'var(--neutral-400)',
          border: '2px solid white',
        }}/>
      )}
    </div>
  );
};

/* AvatarGroup */
const AvatarGroup = ({ people, max = 4, size = 28 }) => {
  const visible = people.slice(0, max);
  const overflow = people.length - max;
  return (
    <div style={{ display: 'flex' }}>
      {visible.map((p, i) => (
        <div key={i} style={{ marginLeft: i === 0 ? 0 : -size * 0.3, border: '2px solid white', borderRadius: '50%' }}>
          <Avatar {...p} size={size} />
        </div>
      ))}
      {overflow > 0 && (
        <div style={{
          marginLeft: -size * 0.3, width: size, height: size, borderRadius: '50%',
          background: 'var(--neutral-100)', border: '2px solid white',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.34, fontWeight: 700, color: 'var(--neutral-700)',
        }}>+{overflow}</div>
      )}
    </div>
  );
};

/* Card */
const Card = ({ children, padding = 24, style = {}, hoverable, onClick, ...props }) => (
  <div
    data-card="true"
    onClick={onClick}
    style={{
      background: 'white', borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--neutral-200)', boxShadow: 'var(--shadow-xs)',
      padding, transition: 'all 0.2s ease',
      cursor: onClick || hoverable ? 'pointer' : 'default',
      ...style,
    }}
    onMouseEnter={hoverable ? (e) => {
      e.currentTarget.style.boxShadow = 'var(--shadow-md)';
      e.currentTarget.style.transform = 'translateY(-2px)';
    } : undefined}
    onMouseLeave={hoverable ? (e) => {
      e.currentTarget.style.boxShadow = 'var(--shadow-xs)';
      e.currentTarget.style.transform = 'translateY(0)';
    } : undefined}
    {...props}
  >
    {children}
  </div>
);

/* Input */
const Input = ({ label, icon, suffix, error, hint, type = 'text', size = 'md', ...props }) => {
  const heights = { sm: 36, md: 44, lg: 52 };
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {label && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{label}</span>}
      <div style={{
        display: 'flex', alignItems: 'center',
        background: 'white', border: `1px solid ${error ? 'var(--danger-500)' : 'var(--neutral-200)'}`,
        borderRadius: 12, height: heights[size], padding: '0 14px',
        transition: 'all 0.15s', boxShadow: 'var(--shadow-xs)',
      }}>
        {icon && <Icon name={icon} size={16} color="var(--neutral-500)" style={{ marginRight: 8 }}/>}
        <input
          type={type}
          style={{
            flex: 1, border: 'none', outline: 'none', background: 'transparent',
            fontSize: 14, color: 'var(--neutral-800)', fontFamily: 'inherit',
          }}
          {...props}
        />
        {suffix && <div style={{ marginLeft: 8, color: 'var(--neutral-500)', fontSize: 13 }}>{suffix}</div>}
      </div>
      {hint && !error && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{hint}</span>}
      {error && <span style={{ fontSize: 12, color: 'var(--danger-600)' }}>{error}</span>}
    </label>
  );
};

/* KPI Card */
const KpiCard = ({ label, value, delta, deltaType = 'up', icon, sparkData, color = 'primary' }) => {
  const colors = {
    primary: { bg: 'var(--primary-50)', fg: 'var(--primary-700)' },
    teal: { bg: 'var(--teal-50)', fg: 'var(--teal-700)' },
    warning: { bg: 'var(--warning-50)', fg: 'var(--warning-700)' },
    success: { bg: 'var(--success-50)', fg: 'var(--success-700)' },
  };
  const c = colors[color];
  return (
    <Card padding={20}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{
          width: 38, height: 38, borderRadius: 10,
          background: c.bg, color: c.fg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon name={icon} size={18} strokeWidth={2}/>
        </div>
        {delta && (
          <Badge tone={deltaType === 'up' ? 'success' : 'danger'} size="xs">
            {deltaType === 'up' ? '↑' : '↓'} {delta}
          </Badge>
        )}
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--neutral-900)', lineHeight: 1, marginBottom: 6 }}>
        {value}
      </div>
      <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontWeight: 500 }}>{label}</div>
      {sparkData && (
        <div style={{ marginTop: 12, height: 28 }}>
          <Sparkline data={sparkData} color={c.fg}/>
        </div>
      )}
    </Card>
  );
};

/* Sparkline */
const Sparkline = ({ data, color = 'var(--primary-500)', height = 28 }) => {
  const w = 100, h = height;
  const max = Math.max(...data), min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * (h - 4) - 2}`).join(' ');
  const area = `0,${h} ${pts} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
      <polygon points={area} fill={color} opacity="0.12"/>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
    </svg>
  );
};

/* Toggle */
const Toggle = ({ checked, onChange, label }) => (
  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
    <span
      onClick={() => onChange?.(!checked)}
      style={{
        width: 38, height: 22, borderRadius: 11,
        background: checked ? 'var(--accent)' : 'var(--neutral-300)',
        position: 'relative', transition: 'all 0.2s',
      }}
    >
      <span style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2,
        width: 18, height: 18, borderRadius: '50%', background: 'white',
        transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
      }}/>
    </span>
    {label && <span style={{ fontSize: 13, color: 'var(--neutral-700)' }}>{label}</span>}
  </label>
);

/* Tab strip */
const Tabs = ({ tabs, value, onChange, variant = 'underline' }) => {
  if (variant === 'pills') {
    return (
      <div style={{ display: 'inline-flex', background: 'var(--neutral-100)', padding: 4, borderRadius: 10, gap: 2 }}>
        {tabs.map(t => (
          <button key={t.value} onClick={() => onChange(t.value)} style={{
            padding: '7px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
            background: value === t.value ? 'white' : 'transparent',
            color: value === t.value ? 'var(--neutral-900)' : 'var(--neutral-600)',
            boxShadow: value === t.value ? 'var(--shadow-xs)' : 'none',
            transition: 'all 0.15s',
          }}>{t.label}{t.count != null && <span style={{ marginLeft: 6, color: 'var(--neutral-400)' }}>{t.count}</span>}</button>
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--neutral-200)' }}>
      {tabs.map(t => (
        <button key={t.value} onClick={() => onChange(t.value)} style={{
          padding: '10px 14px', fontSize: 13.5, fontWeight: 600,
          color: value === t.value ? 'var(--primary-700)' : 'var(--neutral-600)',
          borderBottom: `2px solid ${value === t.value ? 'var(--primary-700)' : 'transparent'}`,
          marginBottom: -1,
        }}>{t.label}{t.count != null && <span style={{ marginLeft: 6, color: 'var(--neutral-400)', fontWeight: 500 }}>{t.count}</span>}</button>
      ))}
    </div>
  );
};

/* Toast */
const Toast = ({ message, tone = 'success', icon = 'check-circle', onClose }) => {
  const tones = {
    success: { bg: 'var(--success-50)', fg: 'var(--success-700)', accent: 'var(--success-500)' },
    danger: { bg: 'var(--danger-50)', fg: 'var(--danger-700)', accent: 'var(--danger-500)' },
    info: { bg: 'var(--primary-50)', fg: 'var(--primary-700)', accent: 'var(--primary-500)' },
  };
  const t = tones[tone];
  return (
    <div className="slide-in" style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px',
      background: 'white', border: `1px solid ${t.accent}33`, borderLeft: `3px solid ${t.accent}`,
      borderRadius: 12, boxShadow: 'var(--shadow-lg)', minWidth: 320, maxWidth: 420,
    }}>
      <Icon name={icon} size={18} color={t.accent}/>
      <div style={{ flex: 1, fontSize: 13.5, color: 'var(--neutral-800)', fontWeight: 500 }}>{message}</div>
      {onClose && <button onClick={onClose} style={{ color: 'var(--neutral-400)' }}><Icon name="x" size={16}/></button>}
    </div>
  );
};

/* Mini line chart */
const LineChart = ({ data, height = 200, color = 'var(--primary-500)', accent = 'var(--accent)', labels }) => {
  const w = 600, h = height, padL = 30, padR = 10, padT = 10, padB = 24;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const max = Math.max(...data.flat()) * 1.1;
  const series = Array.isArray(data[0]) ? data : [data];
  const colors = [color, accent];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height }}>
      {[0, 0.25, 0.5, 0.75, 1].map((p, i) => (
        <g key={i}>
          <line x1={padL} y1={padT + innerH * p} x2={w - padR} y2={padT + innerH * p} stroke="var(--neutral-100)" strokeWidth="1"/>
          <text x={padL - 6} y={padT + innerH * p + 3} fontSize="9" fill="var(--neutral-400)" textAnchor="end" fontFamily="var(--font-mono)">
            {Math.round(max * (1 - p))}
          </text>
        </g>
      ))}
      {labels && labels.map((l, i) => (
        <text key={i} x={padL + (innerW / (labels.length - 1)) * i} y={h - 6} fontSize="10" fill="var(--neutral-500)" textAnchor="middle">
          {l}
        </text>
      ))}
      {series.map((s, si) => {
        const pts = s.map((v, i) => `${padL + (innerW / (s.length - 1)) * i},${padT + innerH - (v / max) * innerH}`).join(' ');
        const area = `${padL},${padT + innerH} ${pts} ${padL + innerW},${padT + innerH}`;
        return (
          <g key={si}>
            <polygon points={area} fill={colors[si]} opacity={si === 0 ? 0.1 : 0.05}/>
            <polyline points={pts} fill="none" stroke={colors[si]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
            {s.map((v, i) => (
              <circle key={i} cx={padL + (innerW / (s.length - 1)) * i} cy={padT + innerH - (v / max) * innerH} r="3" fill="white" stroke={colors[si]} strokeWidth="1.5"/>
            ))}
          </g>
        );
      })}
    </svg>
  );
};

/* Donut chart */
const Donut = ({ data, size = 140, thickness = 18, centerLabel, centerValue }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = size / 2 - thickness / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--neutral-100)" strokeWidth={thickness}/>
        {data.map((d, i) => {
          const len = (d.value / total) * c;
          const seg = (
            <circle key={i} cx={size/2} cy={size/2} r={r} fill="none"
              stroke={d.color} strokeWidth={thickness}
              strokeDasharray={`${len} ${c}`} strokeDashoffset={-offset} strokeLinecap="butt"/>
          );
          offset += len + 1;
          return seg;
        })}
      </svg>
      {centerValue && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', textAlign: 'center',
        }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{centerValue}</div>
          <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 500 }}>{centerLabel}</div>
        </div>
      )}
    </div>
  );
};

Object.assign(window, { Logo, Button, Badge, RdvStatus, Avatar, AvatarGroup, Card, Input, KpiCard, Sparkline, Toggle, Tabs, Toast, LineChart, Donut });