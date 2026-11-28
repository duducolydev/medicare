import React from 'react';
import type { AdmissionStatus, AdmissionSource } from '../../services/hospitalisation';
import { STATUS_CFG, SOURCE_CFG } from './shared';

export const StatusBadge: React.FC<{ status: AdmissionStatus }> = ({ status }) => {
  const s = STATUS_CFG[status];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 20, background: s.bg, border: `1px solid ${s.border}`, fontSize: 11.5, fontWeight: 700, color: s.color }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.dot, flexShrink: 0 }} />
      {s.label}
    </span>
  );
};

export const SourceBadge: React.FC<{ source: AdmissionSource }> = ({ source }) => {
  const s = SOURCE_CFG[source];
  return <span style={{ fontSize: 11, fontWeight: 600, color: s.color, background: s.color + '18', padding: '2px 8px', borderRadius: 20 }}>{s.label}</span>;
};
