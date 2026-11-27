import React from 'react';

// Sparkline
export const Sparkline: React.FC<{ data: number[]; color?: string; height?: number }> = ({
  data, color = 'var(--primary-500)', height = 28,
}) => {
  const w = 100, h = height;
  const max = Math.max(...data), min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * (h - 4) - 2}`).join(' ');
  const area = `0,${h} ${pts} ${w},${h}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
      <polygon points={area} fill={color} opacity="0.12" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

// KPI Card
interface KpiCardProps {
  label: string;
  value: string;
  delta?: string;
  deltaType?: 'up' | 'down';
  icon: string;
  color?: 'primary' | 'teal' | 'warning' | 'success';
  sparkData?: number[];
}

import Icon from './Icon';
import Badge from './Badge';

export const KpiCard: React.FC<KpiCardProps> = ({
  label, value, delta, deltaType = 'up', icon, color = 'primary', sparkData,
}) => {
  const colors = {
    primary: { bg: 'var(--primary-50)', fg: 'var(--primary-700)' },
    teal:    { bg: 'var(--teal-50)',    fg: 'var(--teal-700)' },
    warning: { bg: 'var(--warning-50)', fg: 'var(--warning-700)' },
    success: { bg: 'var(--success-50)', fg: 'var(--success-700)' },
  };
  const c = colors[color];
  return (
    <div data-card="true" style={{ background: 'white', borderRadius: 'var(--radius-lg)', border: '1px solid var(--neutral-200)', boxShadow: 'var(--shadow-xs)', padding: 20 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ width: 38, height: 38, borderRadius: 10, background: c.bg, color: c.fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={18} strokeWidth={2} />
        </div>
        {delta && (
          <Badge tone={deltaType === 'up' ? 'success' : 'danger'} size="xs">
            {deltaType === 'up' ? '↑' : '↓'} {delta}
          </Badge>
        )}
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--neutral-900)', lineHeight: 1, marginBottom: 6 }}>{value}</div>
      <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontWeight: 500 }}>{label}</div>
      {sparkData && (
        <div style={{ marginTop: 12, height: 28 }}>
          <Sparkline data={sparkData} color={c.fg} />
        </div>
      )}
    </div>
  );
};

// Line Chart
export const LineChart: React.FC<{
  data: number[][];
  labels?: string[];
  height?: number;
  color?: string;
  accent?: string;
}> = ({ data, height = 200, color = 'var(--primary-500)', accent = 'var(--accent)', labels }) => {
  const w = 600, h = height, padL = 30, padR = 10, padT = 10, padB = 24;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const max = Math.max(...data.flat()) * 1.1;
  const series = (Array.isArray(data[0]) ? data : [data]) as number[][];
  const cols = [color, accent];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height }}>
      {[0, 0.25, 0.5, 0.75, 1].map((p, i) => (
        <g key={i}>
          <line x1={padL} y1={padT + innerH * p} x2={w - padR} y2={padT + innerH * p} stroke="var(--neutral-100)" strokeWidth="1" />
          <text x={padL - 6} y={padT + innerH * p + 3} fontSize="9" fill="var(--neutral-400)" textAnchor="end" fontFamily="var(--font-mono)">
            {Math.round(max * (1 - p))}
          </text>
        </g>
      ))}
      {labels?.map((l, i) => (
        <text key={i} x={padL + (innerW / (labels.length - 1)) * i} y={h - 6} fontSize="10" fill="var(--neutral-500)" textAnchor="middle">{l}</text>
      ))}
      {series.map((s, si) => {
        const pts = s.map((v, i) => `${padL + (innerW / (s.length - 1)) * i},${padT + innerH - (v / max) * innerH}`).join(' ');
        const area = `${padL},${padT + innerH} ${pts} ${padL + innerW},${padT + innerH}`;
        return (
          <g key={si}>
            <polygon points={area} fill={cols[si]} opacity={si === 0 ? 0.1 : 0.05} />
            <polyline points={pts} fill="none" stroke={cols[si]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {s.map((v, i) => (
              <circle key={i} cx={padL + (innerW / (s.length - 1)) * i} cy={padT + innerH - (v / max) * innerH} r="3" fill="white" stroke={cols[si]} strokeWidth="1.5" />
            ))}
          </g>
        );
      })}
    </svg>
  );
};

// Bar Chart
export const BarChart: React.FC<{
  data:      { label: string; value: number; color?: string }[];
  height?:   number;
  maxValue?: number;
  formatY?:  (v: number) => string;
}> = ({ data, height = 180, maxValue, formatY }) => {
  const max    = maxValue ?? (Math.max(...data.map(d => d.value)) * 1.1 || 1);
  const w      = 600;
  const padL   = 36, padR = 10, padT = 10, padB = 28;
  const innerW = w - padL - padR;
  const innerH = height - padT - padB;
  const bw     = Math.min(36, (innerW / data.length) * 0.5);
  const gap    = innerW / data.length;
  const fmt    = formatY ?? ((v: number) => v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));

  return (
    <svg viewBox={`0 0 ${w} ${height}`} style={{ width: '100%', height }}>
      {[0, 0.25, 0.5, 0.75, 1].map((p, i) => (
        <g key={i}>
          <line x1={padL} y1={padT + innerH * p} x2={w - padR} y2={padT + innerH * p} stroke="var(--neutral-100)" strokeWidth="1" />
          <text x={padL - 4} y={padT + innerH * p + 3} fontSize="9" fill="var(--neutral-400)" textAnchor="end" fontFamily="var(--font-mono)">
            {fmt(max * (1 - p))}
          </text>
        </g>
      ))}
      {data.map((d, i) => {
        const bh  = (d.value / max) * innerH;
        const x   = padL + gap * i + gap / 2 - bw / 2;
        const y   = padT + innerH - bh;
        const col = d.color ?? 'var(--primary-500)';
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={Math.max(bh, 2)} rx="3" fill={col} opacity="0.85" />
            <text x={x + bw / 2} y={height - 8} fontSize="10" fill="var(--neutral-500)" textAnchor="middle">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
};

// Horizontal bar
export const HBar: React.FC<{
  label:   string;
  value:   number;
  max:     number;
  color?:  string;
  suffix?: string;
}> = ({ label, value, max, color = 'var(--primary-500)', suffix = '' }) => (
  <div style={{ marginBottom: 10 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12 }}>
      <span style={{ color: 'var(--neutral-700)', fontWeight: 500 }}>{label}</span>
      <span style={{ color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{value}{suffix}</span>
    </div>
    <div style={{ height: 6, background: 'var(--neutral-100)', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${Math.min(100, (value / max) * 100)}%`, background: color, borderRadius: 4, transition: 'width 0.6s ease' }} />
    </div>
  </div>
);

// Donut Chart
export const Donut: React.FC<{
  data: { value: number; color: string }[];
  size?: number;
  thickness?: number;
  centerValue?: string;
  centerLabel?: string;
}> = ({ data, size = 140, thickness = 18, centerValue, centerLabel }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = size / 2 - thickness / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--neutral-100)" strokeWidth={thickness} />
        {data.map((d, i) => {
          const len = (d.value / total) * c;
          const seg = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color} strokeWidth={thickness} strokeDasharray={`${len} ${c}`} strokeDashoffset={-offset} strokeLinecap="butt" />;
          offset += len + 1;
          return seg;
        })}
      </svg>
      {centerValue && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{centerValue}</div>
          <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 500 }}>{centerLabel}</div>
        </div>
      )}
    </div>
  );
};
