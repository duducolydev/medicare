import React from 'react';
import type { EmergencyVitals } from '../../services/emergency';

import { inp } from './shared';

const VitalsForm: React.FC<{ value: EmergencyVitals; onChange: (v: EmergencyVitals) => void }> = ({ value, onChange }) => {
  const set = (k: keyof EmergencyVitals, v: string) =>
    onChange({ ...value, [k]: v === '' ? undefined : (k === 'bloodPressure' ? v : Number(v)) });
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {[
        { k: 'bloodPressure',    l: 'Tension',       u: 'mmHg', type: 'text'   },
        { k: 'heartRate',        l: 'Pouls',         u: 'bpm',  type: 'number' },
        { k: 'temperature',      l: 'Température',   u: '°C',   type: 'number' },
        { k: 'oxygenSaturation', l: 'SpO₂',          u: '%',    type: 'number' },
      ].map(({ k, l, u, type }) => (
        <div key={k} style={{ position: 'relative' }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', display: 'block', marginBottom: 4 }}>{l}</label>
          <div style={{ position: 'relative' }}>
            <input style={{ ...inp, paddingRight: 44 }} type={type}
              value={(value as any)[k] ?? ''} placeholder="—"
              onChange={e => set(k as keyof EmergencyVitals, e.target.value)} />
            <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 11, color: 'var(--neutral-400)', fontWeight: 600 }}>{u}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

export default VitalsForm;
