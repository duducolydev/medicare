import { useState, useEffect } from 'react';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';
import { getPatientLabHistory, type LabRequest as LabReqPortal } from '../../../services/laboratory';

export default function AnalysesSection() {
  const { fmtDate } = useDateFormatter();
  const { profile } = usePatientAuth();
  const [requests,  setRequests]  = useState<LabReqPortal[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [expanded,  setExpanded]  = useState<string | null>(null);

  useEffect(() => {
    if (!profile?._id) return;
    getPatientLabHistory(profile._id)
      .then(r => setRequests(r.requests))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const LAB_STATUS: Record<string, { label: string; bg: string; color: string }> = {
    'requested':        { label: 'Reçue',          bg: 'var(--info-50)',    color: 'var(--info-700)'    },
    'sample-collected': { label: 'Collecte faite', bg: 'var(--warning-50)', color: 'var(--warning-700)' },
    'in-progress':      { label: 'En cours',       bg: 'var(--accent-50)',  color: 'var(--accent-700)'  },
    'completed':        { label: 'Terminée',       bg: 'var(--success-50)', color: 'var(--success-700)' },
    'cancelled':        { label: 'Annulée',        bg: 'var(--danger-50)',  color: 'var(--danger-700)'  },
  };
  const URGENCY_LABEL: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'STAT' };
  const FLAG_COLOR: Record<string, string>    = { H: '#DC2626', HH: '#991B1B', L: '#2563EB', LL: '#1E40AF', POS: '#DC2626', NEG: '#16A34A' };
  const fmtD = (iso?: string) => iso ? fmtDate(iso) : '—';

  return (
    <div style={{ padding: '28px 32px', maxWidth: 780 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="flask" size={20} color="var(--primary-600)"/>
        </div>
        <div>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Mes analyses</div>
          <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>Résultats de vos examens biologiques</div>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton" style={{ height: 88, borderRadius: 14 }}/>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🧪</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--neutral-700)', marginBottom: 6 }}>Aucune analyse prescrite</div>
          <div style={{ fontSize: 13 }}>Vos résultats d'analyses apparaîtront ici.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {requests.map(req => {
            const isOpen    = expanded === req._id;
            const st        = LAB_STATUS[req.status] ?? { label: req.status, bg: 'var(--neutral-50)', color: 'var(--neutral-700)' };
            const abnormCount = req.tests.filter(t => t.result?.isAbnormal).length;
            const drName    = `Dr. ${req.doctor.user.firstName} ${req.doctor.user.lastName}`;

            return (
              <div key={req._id} style={{
                background: 'white', borderRadius: 14,
                border: `1.5px solid ${abnormCount > 0 ? 'var(--danger-200)' : 'var(--neutral-100)'}`,
                overflow: 'hidden',
                boxShadow: '0 1px 6px rgba(0,0,0,0.05)',
              }}>
                {/* En-tête cliquable */}
                <button
                  onClick={() => setExpanded(isOpen ? null : req._id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ width: 40, height: 40, borderRadius: 10, background: st.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name="flask" size={18} color={st.color}/>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, fontWeight: 700, color: 'var(--primary-700)' }}>{req.requestNumber}</span>
                      <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 6, background: st.bg, color: st.color, fontWeight: 600 }}>{st.label}</span>
                      {req.urgency !== 'routine' && (
                        <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 6, background: 'var(--warning-50)', color: 'var(--warning-700)', fontWeight: 600 }}>{URGENCY_LABEL[req.urgency]}</span>
                      )}
                      {abnormCount > 0 && (
                        <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 6, background: 'var(--danger-50)', color: 'var(--danger-700)', fontWeight: 600 }}>⚠ {abnormCount} résultat{abnormCount > 1 ? 's' : ''} anormal{abnormCount > 1 ? 'aux' : ''}</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                      {drName} · {req.doctor.specialty} · {fmtD(req.createdAt)}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--neutral-400)', marginTop: 2 }}>
                      {req.tests.length} analyse{req.tests.length > 1 ? 's' : ''} · {req.tests.filter(t => t.status === 'completed').length} résultat{req.tests.filter(t => t.status === 'completed').length > 1 ? 's' : ''} disponible{req.tests.filter(t => t.status === 'completed').length > 1 ? 's' : ''}
                    </div>
                  </div>
                  <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={16} color="var(--neutral-400)"/>
                </button>

                {/* Détail dépliable */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {req.clinicalInfo && (
                      <div style={{ fontSize: 13, color: 'var(--neutral-600)', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontStyle: 'italic' }}>
                        📋 {req.clinicalInfo}
                      </div>
                    )}
                    {req.tests.map((item, i) => {
                      const t = item.test;
                      const r = item.result;
                      return (
                        <div key={i} style={{
                          padding: '10px 14px', borderRadius: 10,
                          background: r?.isAbnormal ? 'var(--danger-50)' : (item.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)'),
                          border: `1px solid ${r?.isAbnormal ? 'var(--danger-200)' : (item.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-150)')}`,
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: r ? 6 : 0 }}>
                                <span style={{ fontSize: 13.5, fontWeight: 700 }}>{t?.name ?? '—'}</span>
                                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, background: 'rgba(0,0,0,0.06)', padding: '1px 5px', borderRadius: 4, color: 'var(--neutral-600)' }}>{t?.code}</span>
                              </div>
                              {r ? (
                                <>
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: 18, fontWeight: 800, color: r.isAbnormal ? 'var(--danger-700)' : 'var(--success-700)' }}>{r.value}</span>
                                    {r.flag && (
                                      <span style={{ fontSize: 12, fontWeight: 800, padding: '2px 8px', borderRadius: 5, color: FLAG_COLOR[r.flag] ?? '#555', background: `${FLAG_COLOR[r.flag] ?? '#666'}18` }}>{r.flag}</span>
                                    )}
                                    {t?.unit && <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{t.unit}</span>}
                                  </div>
                                  {t?.normalRange?.text && (
                                    <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 3 }}>
                                      Valeurs de référence : {t.normalRange.text}
                                    </div>
                                  )}
                                  {r.comment && (
                                    <div style={{ fontSize: 12, color: 'var(--neutral-600)', fontStyle: 'italic', marginTop: 4 }}>💬 {r.comment}</div>
                                  )}
                                </>
                              ) : (
                                <div style={{ fontSize: 12.5, color: 'var(--neutral-400)' }}>Résultat en attente</div>
                              )}
                            </div>
                            {r && (
                              <div style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, fontWeight: 600, flexShrink: 0,
                                background: r.isAbnormal ? 'var(--danger-100)' : 'var(--success-100)',
                                color: r.isAbnormal ? 'var(--danger-700)' : 'var(--success-700)' }}>
                                {r.isAbnormal ? '⚠ Anormal' : '✓ Normal'}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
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

// ── Mes factures ─────────────────────────────────────────────────────────────
