import { Card } from '../../../components/ui';
import type { Emergency as EmergencyRecord } from '../../../services/emergency';

/** Passages aux urgences du patient. Extrait de `PatientDossier` sans modification du rendu. */
interface Props {
  emergencies: EmergencyRecord[];
  fmtDate: (d?: string | Date | null) => string;
  fmtTime: (d?: string | Date | null) => string;
}

export default function UrgencesTab({ emergencies, fmtDate, fmtTime }: Props) {
  const LEVEL_COLORS: Record<number, { bg: string; text: string; label: string }> = {
    1: { bg: '#FEE2E2', text: '#DC2626', label: 'N1 · Immédiat' },
    2: { bg: '#FFEDD5', text: '#EA580C', label: 'N2 · Urgent' },
    3: { bg: '#FEF9C3', text: '#CA8A04', label: 'N3 · Semi-urgent' },
    4: { bg: '#DCFCE7', text: '#16A34A', label: 'N4 · Peu urgent' },
    5: { bg: '#DBEAFE', text: '#2563EB', label: 'N5 · Non urgent' },
  };
  const STATUS_LABEL: Record<string, { label: string; color: string }> = {
    'waiting':     { label: 'En attente',  color: '#CA8A04' },
    'in-progress': { label: 'En cours',    color: '#2563EB' },
    'discharged':  { label: 'Orienté',     color: '#16A34A' },
  };
  const ORIENTATION_LABEL: Record<string, string> = {
    hospitalisation: 'Hospitalisation',
    consultation:    'Consultation externe',
    sortie:          'Sortie domicile',
    transfert:       'Transfert',
    deces:           'Décès',
  };
  function calcDuration(from: string, to?: string): string {
    if (!to) return '—';
    const diff = Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60000));
    if (diff < 60) return `${diff} min`;
    const h = Math.floor(diff / 60), m = diff % 60;
    return m > 0 ? `${h}h${m.toString().padStart(2, '0')}` : `${h}h`;
  }
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Historique des urgences</h3>
        <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
          {emergencies.length} passage{emergencies.length > 1 ? 's' : ''}
        </span>
      </div>
      {emergencies.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🚑</div>
          <p style={{ margin: 0, fontWeight: 600 }}>Aucun passage aux urgences</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {emergencies.map(emg => {
            const lc = LEVEL_COLORS[emg.triageLevel] ?? LEVEL_COLORS[3];
            const st = STATUS_LABEL[emg.status] ?? { label: emg.status, color: '#6B7280' };
            const doctor = emg.assignedDoctor as any;
            const dept   = emg.department as any;
            const destDept = emg.departmentDestination as any;
            return (
              <Card key={emg._id} style={{ padding: 20, borderLeft: `4px solid ${lc.text}` }}>
                {/* Header row */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ background: lc.bg, color: lc.text, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                      {lc.label}
                    </span>
                    <span style={{ background: '#F1F5F9', color: st.color, padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                      {st.label}
                    </span>
                    {emg.orientation && (
                      <span style={{ background: '#F0FDF4', color: '#15803D', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                        ↗ {ORIENTATION_LABEL[emg.orientation] ?? emg.orientation}
                      </span>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', fontSize: 12, color: 'var(--neutral-500)', flexShrink: 0 }}>
                    <div style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>{fmtDate(emg.arrivalTime)}</div>
                    <div>Arrivée {fmtTime(emg.arrivalTime)}</div>
                    {emg.dischargedAt && <div>Sortie {fmtTime(emg.dischargedAt)}</div>}
                  </div>
                </div>
                {/* Motif */}
                <p style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: 'var(--neutral-800)' }}>
                  {emg.motif}
                </p>
                {/* Details grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10, fontSize: 12, color: 'var(--neutral-600)' }}>
                  {doctor && (
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Médecin</div>
                      <div>Dr {doctor.user?.firstName} {doctor.user?.lastName}</div>
                      {doctor.specialty && <div style={{ color: 'var(--neutral-400)' }}>{doctor.specialty}</div>}
                    </div>
                  )}
                  {dept && (
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Service</div>
                      <div>{dept.name}</div>
                      {dept.floor && <div style={{ color: 'var(--neutral-400)' }}>{dept.floor}</div>}
                    </div>
                  )}
                  {emg.diagnosisRetenu && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Diagnostic retenu</div>
                      <div style={{ color: 'var(--neutral-800)' }}>{emg.diagnosisRetenu}</div>
                    </div>
                  )}
                  {destDept && (
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Destination</div>
                      <div>{destDept.name}</div>
                    </div>
                  )}
                  {emg.dischargedAt && (
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Durée totale</div>
                      <div>{calcDuration(emg.arrivalTime, emg.dischargedAt)}</div>
                    </div>
                  )}
                  {emg.ordonnanceSortie && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>Ordonnance de sortie</div>
                      <div style={{ whiteSpace: 'pre-line', color: 'var(--neutral-700)', background: '#F8FAFC', padding: '8px 10px', borderRadius: 6, fontSize: 12 }}>{emg.ordonnanceSortie}</div>
                    </div>
                  )}
                </div>
                {/* Vitals */}
                {emg.vitals && Object.values(emg.vitals).some(Boolean) && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--neutral-100)', display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12 }}>
                    {emg.vitals.bloodPressure    && <span><span style={{ color: 'var(--neutral-400)' }}>TA </span><strong>{emg.vitals.bloodPressure}</strong></span>}
                    {emg.vitals.heartRate        && <span><span style={{ color: 'var(--neutral-400)' }}>FC </span><strong>{emg.vitals.heartRate} bpm</strong></span>}
                    {emg.vitals.temperature      && <span><span style={{ color: 'var(--neutral-400)' }}>T° </span><strong>{emg.vitals.temperature}°C</strong></span>}
                    {emg.vitals.oxygenSaturation && <span><span style={{ color: 'var(--neutral-400)' }}>SpO₂ </span><strong>{emg.vitals.oxygenSaturation}%</strong></span>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
