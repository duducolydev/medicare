import { useState, useEffect } from 'react';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';
import { getPatientImagingHistory, type ImagingRequest as ImagingReqPortal } from '../../../services/imaging';

export default function ImagingSection() {
  const { fmtDate } = useDateFormatter();
  const { profile } = usePatientAuth();
  const [requests, setRequests] = useState<ImagingReqPortal[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (!profile?._id) return;
    getPatientImagingHistory(profile._id)
      .then(r => setRequests(r))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const IMG_STATUS: Record<string, { label: string; bg: string; color: string }> = {
    'requested':   { label: 'Reçue',     bg: 'var(--info-50)',    color: 'var(--info-700)'    },
    'scheduled':   { label: 'Planifiée', bg: 'var(--warning-50)', color: 'var(--warning-700)' },
    'in-progress': { label: 'En cours',  bg: 'var(--primary-50)', color: 'var(--primary-700)' },
    'completed':   { label: 'Terminée',  bg: 'var(--success-50)', color: 'var(--success-700)' },
    'cancelled':   { label: 'Annulée',   bg: 'var(--danger-50)',  color: 'var(--danger-700)'  },
  };

  const fmtD = (iso?: string) => iso ? fmtDate(iso) : '—';

  return (
    <div style={{ padding: '28px 32px', maxWidth: 780 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera" size={20} color="var(--primary-600)"/>
        </div>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Mon imagerie</div>
          <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>Radios, scanners, IRM, échographies</div>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 80, borderRadius: 14 }}/>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🩻</div>
          <p style={{ margin: 0, fontWeight: 600 }}>Aucun examen d'imagerie</p>
          <p style={{ margin: '6px 0 0', fontSize: 13 }}>Vos examens radiologiques apparaîtront ici</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {requests.map(req => {
            const st = IMG_STATUS[req.status] ?? { label: req.status, bg: 'var(--neutral-50)', color: 'var(--neutral-600)' };
            const isExpanded = expanded === req._id;
            const completedCount = req.exams.filter(e => e.status === 'completed').length;
            return (
              <div key={req._id} style={{ background: 'white', borderRadius: 16, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
                <button onClick={() => setExpanded(isExpanded ? null : req._id)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ width: 42, height: 42, borderRadius: 10, background: st.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name="camera" size={19} color={st.color}/>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 6, background: st.bg, color: st.color }}>{st.label}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 3 }}>
                      {req.exams.length} examen{req.exams.length > 1 ? 's' : ''} · {completedCount} terminé{completedCount > 1 ? 's' : ''} · {fmtD(req.createdAt)}
                    </div>
                  </div>
                  <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={16} color="var(--neutral-400)"/>
                </button>

                {isExpanded && (
                  <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {req.clinicalInfo && (
                      <div style={{ padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic' }}>
                        📋 {req.clinicalInfo}
                      </div>
                    )}
                    {req.exams.map(exam => (
                      <div key={exam._id} style={{ border: '1px solid var(--neutral-200)', borderRadius: 10, overflow: 'hidden' }}>
                        <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700 }}>{exam.examType.name}</div>
                            {exam.examType.bodyPart && <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 1 }}>{exam.examType.bodyPart}</div>}
                          </div>
                          <span style={{ fontSize: 11.5, fontWeight: 600, padding: '3px 8px', borderRadius: 6, background: exam.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-100)', color: exam.status === 'completed' ? 'var(--success-700)' : 'var(--neutral-500)' }}>
                            {exam.status === 'completed' ? '✓ Terminé' : 'En attente'}
                          </span>
                        </div>
                        {exam.report ? (
                          <div style={{ padding: '10px 14px', background: 'white' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--teal-700)', marginBottom: 6 }}>📄 Compte-rendu</div>
                            <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.6 }}>{exam.report.text}</p>
                            {exam.report.impression && (
                              <div style={{ padding: '8px 10px', background: 'var(--teal-50)', borderRadius: 7, fontSize: 13, color: 'var(--teal-800)', fontStyle: 'italic' }}>
                                <strong>Conclusion :</strong> {exam.report.impression}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ padding: '8px 14px', fontSize: 12, color: 'var(--neutral-400)', fontStyle: 'italic' }}>
                            Compte-rendu en cours de rédaction…
                          </div>
                        )}
                        {exam.images.length > 0 && (
                          <div style={{ padding: '8px 14px', display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid var(--neutral-100)' }}>
                            {exam.images.map((img, i) => (
                              <a key={i} href={img.url} target="_blank" rel="noopener noreferrer">
                                <div style={{ width: 60, height: 60, borderRadius: 8, background: 'var(--neutral-100)', overflow: 'hidden', border: '1px solid var(--neutral-200)' }}>
                                  <img src={img.url} alt={img.filename} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}/>
                                </div>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
