import React from 'react';
import type { Emergency } from '../../services/emergency';
import { useDateFormatter } from '../../context/SettingsContext';
import { TRIAGE, timeAgo } from './shared';
import { TriageBadge, OrientBadge } from './badges';

const EmergencyCard: React.FC<{
  item: Emergency;
  isAdmin: boolean;
  onTakeCharge: () => void;
  onOrient: () => void;
  onDelete: () => void;
  onViewDossier: (patientId: string) => void;
}> = ({ item, isAdmin, onTakeCharge, onOrient, onDelete, onViewDossier }) => {
  const { fmtTime } = useDateFormatter();
  const t = TRIAGE[item.triageLevel];
  const doctor = item.assignedDoctor as any;

  return (
    <div style={{
      background: 'white', borderRadius: 12, border: `1px solid ${t.border}`,
      borderLeft: `4px solid ${t.color}`, padding: 16,
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--neutral-900)', marginBottom: 2 }}>
            {item.patientName}
            {item.patientAge && <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 6, fontSize: 13 }}>{item.patientAge} ans{item.patientGender ? ` · ${item.patientGender}` : ''}</span>}
          </div>
          <TriageBadge level={item.triageLevel} size="sm" />
        </div>
        {isAdmin && (
          <button onClick={onDelete} title="Supprimer" style={{
            background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-300)', fontSize: 13, padding: '2px 4px', lineHeight: 1,
          }}
            onMouseEnter={e => e.currentTarget.style.color = '#DC2626'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--neutral-300)'}
          >✕</button>
        )}
      </div>

      {/* Motif */}
      <div style={{ fontSize: 13, color: 'var(--neutral-700)', marginBottom: 8, lineHeight: 1.4 }}>{item.motif}</div>

      {/* Vitales si présentes */}
      {item.vitals && Object.values(item.vitals).some(Boolean) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          {item.vitals.bloodPressure    && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>TA {item.vitals.bloodPressure}</span>}
          {item.vitals.heartRate        && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>♥ {item.vitals.heartRate} bpm</span>}
          {item.vitals.temperature      && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>🌡 {item.vitals.temperature}°C</span>}
          {item.vitals.oxygenSaturation && <span style={{ fontSize: 11, background: 'var(--neutral-50)', border: '1px solid var(--neutral-200)', borderRadius: 6, padding: '2px 7px', color: 'var(--neutral-600)' }}>SpO₂ {item.vitals.oxygenSaturation}%</span>}
        </div>
      )}

      {/* Médecin assigné */}
      {doctor && (
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 4 }}>
          👨‍⚕️ Dr. {doctor.user?.firstName} {doctor.user?.lastName}
        </div>
      )}

      {/* Dossier patient lié */}
      {item.linkedPatient && (
        <button onClick={e => { e.stopPropagation(); onViewDossier(item.linkedPatient!._id); }} style={{
          display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 8,
          padding: '3px 10px', borderRadius: 20, cursor: 'pointer',
          background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#15803D',
          fontSize: 11, fontWeight: 700,
        }}>
          📋 {item.linkedPatient.user.firstName} {item.linkedPatient.user.lastName}
          <span style={{ fontSize: 10, fontFamily: 'monospace', opacity: 0.8 }}>{item.linkedPatient.patientId}</span>
          → Voir dossier
        </button>
      )}

      {/* Orientation */}
      {item.orientation && <div style={{ marginBottom: 8 }}><OrientBadge o={item.orientation} /></div>}

      {/* Notes */}
      {item.notes && (
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic', marginBottom: 8, lineHeight: 1.4 }}>
          {item.notes}
        </div>
      )}

      {/* Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--neutral-100)', marginTop: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>
          {fmtTime(item.arrivalTime)} · {timeAgo(item.arrivalTime)}
        </span>
        {item.status === 'waiting'     && <button onClick={onTakeCharge} style={{ fontSize: 12, fontWeight: 700, color: '#1E40AF', background: '#EFF6FF', border: '1px solid #BFDBFE', padding: '5px 12px', borderRadius: 6, cursor: 'pointer' }}>Prendre en charge →</button>}
        {item.status === 'in-progress' && <button onClick={onOrient}     style={{ fontSize: 12, fontWeight: 700, color: '#059669', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '5px 12px', borderRadius: 6, cursor: 'pointer' }}>Orienter →</button>}
        {item.status === 'discharged'  && item.dischargedAt && (
          <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Sorti à {fmtTime(item.dischargedAt)}</span>
        )}
      </div>
    </div>
  );
};

export default EmergencyCard;
