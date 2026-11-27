import { Badge, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import type { ImagingRequest as ImagingRequestRecord } from '../../../services/imaging';

/** Examens d'imagerie du patient. Extrait de `PatientDossier` sans modification du rendu. */
interface Props {
  requests: ImagingRequestRecord[];
  canEdit: boolean;
  fmtDate: (d?: string | Date | null) => string;
  onPrescribe: () => void;
}

export default function ImagerieTab({ requests, canEdit, fmtDate, onPrescribe }: Props) {
  const IMG_STATUS: Record<string, { label: string; tone: string }> = {
    'requested':   { label: 'Reçue',      tone: 'info'    },
    'scheduled':   { label: 'Planifiée',  tone: 'warning' },
    'in-progress': { label: 'En cours',   tone: 'primary' },
    'completed':   { label: 'Terminée',   tone: 'success' },
    'cancelled':   { label: 'Annulée',    tone: 'danger'  },
  };
  const IMG_URGENCY: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'STAT' };
  const IMG_URGENCY_TONE: Record<string, string> = { routine: 'neutral', urgent: 'warning', stat: 'danger' };
  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Examens d'imagerie</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
            {requests.length} demande{requests.length > 1 ? 's' : ''}
          </span>
          {canEdit && (
            <button
              onClick={onPrescribe}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--info-50)', border: '1.5px solid var(--info-200)', color: 'var(--info-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
              <Icon name="plus" size={12}/> Prescrire imagerie
            </button>
          )}
        </div>
      </div>
      {requests.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🩻</div>
          <p style={{ margin: 0, fontWeight: 600 }}>Aucun examen d'imagerie prescrit</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {requests.map(req => {
            const st = IMG_STATUS[req.status] ?? { label: req.status, tone: 'neutral' };
            const completedExams = req.exams.filter(e => e.status === 'completed').length;
            return (
              <Card key={req._id} style={{ padding: 0, overflow: 'hidden', borderRadius: 14, border: '1px solid var(--neutral-100)' }}>
                <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                    <Badge tone={st.tone as never} size="xs">{st.label}</Badge>
                    <Badge tone={IMG_URGENCY_TONE[req.urgency] as never} size="xs">{IMG_URGENCY[req.urgency]}</Badge>
                    <span style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{completedExams}/{req.exams.length} examen{req.exams.length > 1 ? 's' : ''} terminé{completedExams > 1 ? 's' : ''}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{fmtDate(req.createdAt)}</div>
                </div>
                <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {req.clinicalInfo && (
                    <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic' }}>📋 {req.clinicalInfo}</div>
                  )}
                  {req.exams.map(exam => (
                    <div key={exam._id} style={{ padding: '8px 12px', borderRadius: 9, background: exam.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)', border: `1px solid ${exam.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-200)'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{exam.examType.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2 }}>{exam.examType.bodyPart ?? ''}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          {exam.images.length > 0 && (
                            <span style={{ fontSize: 11, color: 'var(--info-600)', background: 'var(--info-50)', padding: '2px 7px', borderRadius: 5, fontWeight: 600 }}>
                              {exam.images.length} image{exam.images.length > 1 ? 's' : ''}
                            </span>
                          )}
                          <Badge tone={exam.status === 'completed' ? 'success' : 'neutral'} size="xs">
                            {exam.status === 'completed' ? 'Terminé' : 'En attente'}
                          </Badge>
                        </div>
                      </div>
                      {exam.report && (
                        <div style={{ marginTop: 8, padding: '8px 10px', background: 'var(--teal-50)', borderRadius: 7, border: '1px solid var(--teal-200)' }}>
                          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--teal-700)', marginBottom: 3 }}>Compte-rendu</div>
                          <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--neutral-700)', lineHeight: 1.5 }}>{exam.report.text}</p>
                          {exam.report.impression && (
                            <p style={{ margin: 0, fontSize: 12, fontStyle: 'italic', color: 'var(--teal-800)' }}>
                              <strong>Conclusion :</strong> {exam.report.impression}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
