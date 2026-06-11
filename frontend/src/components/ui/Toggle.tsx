import React from 'react';

interface ToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

const Toggle: React.FC<ToggleProps> = ({ checked, onChange, label, size = 'md', disabled }) => {
  const w = size === 'sm' ? 32 : 38;
  const h = size === 'sm' ? 18 : 22;
  const knob = size === 'sm' ? 14 : 18;
  const off = 2;
  const on = w - knob - off;

  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1 }}>
      <span
        role="switch"
        aria-checked={checked}
        onClick={() => !disabled && onChange(!checked)}
        style={{ width: w, height: h, borderRadius: 999, background: checked ? 'var(--accent)' : 'var(--neutral-300)', position: 'relative', transition: 'background 0.2s', flexShrink: 0, display: 'inline-block' }}
      >
        <span style={{
          position: 'absolute', top: off, left: checked ? on : off,
          width: knob, height: knob, borderRadius: '50%',
          background: 'white', transition: 'left 0.2s',
          boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
        }}/>
      </span>
      {label && <span style={{ fontSize: 13.5, color: 'var(--neutral-700)', userSelect: 'none' }}>{label}</span>}
    </label>
  );
};

export default Toggle;
