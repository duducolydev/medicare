import { Badge, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import type { LabRequest as LabRequestRecord } from '../../../services/laboratory';

/** Analyses de laboratoire du patient. Extrait de `PatientDossier` sans modification du rendu. */
interface Props {
  requests: LabRequestRecord[];
  canEdit: boolean;
  fmtDateTime: (d?: string | Date | null) => string;
  onPrescribe: () => void;
}

export default function AnalysesTab({ requests, canEdit, fmtDateTime, onPrescribe }: Props) {
  const LAB_STATUS: Record<string, { label: string; tone: string }> = {
    'requested':        { label: 'Reçue',          tone: 'info'    },
    'sample-collected': { label: 'Collecte faite', tone: 'warning' },
    'in-progress':      { label: 'En cours',       tone: 'accent'  },
    'completed':        { label: 'Terminée',       tone: 'success' },
    'cancelled':        { label: 'Annulée',        tone: 'danger'  },
  };
  const LAB_URGENCY: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'STAT' };
  const LAB_URGENCY_TONE: Record<string, string> = { routine: 'neutral', urgent: 'warning', stat: 'danger' };
  const FLAG_COLOR: Record<string, string> = { H: '#DC2626', HH: '#991B1B', L: '#2563EB', LL: '#1E40AF', POS: '#DC2626', NEG: '#16A34A' };
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Analyses de laboratoire</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
            {requests.length} demande{requests.length > 1 ? 's' : ''}
          </span>
          {canEdit && (
            <button
              onClick={onPrescribe}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--teal-50)', border: '1.5px solid var(--teal-200)', color: 'var(--teal-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
              <Icon name="plus" size={12}/>Prescrire analyses
            </button>
          )}
        </div>
      </div>
      {requests.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🧪</div>
          <p style={{ margin: 0, fontWeight: 600 }}>Aucune analyse prescrite</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {requests.map(req => {
            const abnormCount = req.tests.filter(t => t.result?.isAbnormal).length;
            const st = LAB_STATUS[req.status] ?? { label: req.status, tone: 'neutral' };
            return (
              <Card key={req._id} style={{ padding: 0, overflow: 'hidden', borderRadius: 14, border: `1.5px solid ${abnormCount > 0 ? 'var(--danger-200)' : 'var(--neutral-100)'}` }}>
                {/* En-tête demande */}
                <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, background: abnormCount > 0 ? 'var(--danger-50)' : 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                    <Badge tone={st.tone as never} size="xs">{st.label}</Badge>
                    <Badge tone={LAB_URGENCY_TONE[req.urgency] as never} size="xs">{LAB_URGENCY[req.urgency]}</Badge>
                    {abnormCount > 0 && <Badge tone="danger" size="xs" icon="alert">{abnormCount} anormal{abnormCount > 1 ? 'aux' : ''}</Badge>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{fmtDateTime(req.createdAt)}</div>
                </div>
                {/* Tests */}
                <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {req.clinicalInfo && (
                    <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic', marginBottom: 4 }}>📋 {req.clinicalInfo}</div>
                  )}
                  {req.tests.map((item, i) => {
                    const t = item.test;
                    const r = item.result;
                    return (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px', borderRadius: 9,
                        background: r?.isAbnormal ? 'var(--danger-50)' : (item.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)'),
                        border: `1px solid ${r?.isAbnormal ? 'var(--danger-200)' : (item.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-150)')}`,
                      }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 13, fontWeight: 600 }}>{t?.name ?? '—'}</span>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, background: 'rgba(0,0,0,0.06)', padding: '1px 5px', borderRadius: 4 }}>{t?.code}</span>
                            {item.status === 'pending' && <Badge tone="neutral" size="xs">En attente</Badge>}
                          </div>
                          {r && (
                            <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontSize: 14, fontWeight: 800, color: r.isAbnormal ? 'var(--danger-700)' : 'var(--success-700)' }}>{r.value}</span>
                              {r.flag && (
                                <span style={{ fontSize: 11, fontWeight: 800, color: FLAG_COLOR[r.flag] ?? 'var(--neutral-700)', padding: '1px 7px', borderRadius: 5, background: `${FLAG_COLOR[r.flag] ?? '#666'}18` }}>{r.flag}</span>
                              )}
                              {t?.normalRange?.text && (
                                <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Réf: {t.normalRange.text}</span>
                              )}
                            </div>
                          )}
                          {r?.comment && (
                            <div style={{ fontSize: 11.5, color: 'var(--neutral-600)', fontStyle: 'italic', marginTop: 3 }}>💬 {r.comment}</div>
                          )}
                        </div>
                        {item.status === 'completed' && (
                          <Badge tone={r?.isAbnormal ? 'danger' : 'success'} size="xs">{r?.isAbnormal ? 'Anormal' : 'Normal'}</Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
