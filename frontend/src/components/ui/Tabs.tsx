import React from 'react';

interface Tab { value: string; label: string; count?: number }
interface TabsProps {
  tabs: Tab[];
  value: string;
  onChange: (v: string) => void;
  variant?: 'underline' | 'pills';
}

const Tabs: React.FC<TabsProps> = ({ tabs, value, onChange, variant = 'underline' }) => {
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
          }}>
            {t.label}{t.count != null && <span style={{ marginLeft: 6, color: 'var(--neutral-400)' }}>{t.count}</span>}
          </button>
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
          marginBottom: -1, transition: 'all 0.15s',
        }}>
          {t.label}{t.count != null && <span style={{ marginLeft: 6, color: 'var(--neutral-400)', fontWeight: 500 }}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
};

export default Tabs;
