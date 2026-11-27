import { useState, useEffect } from 'react';
import Icon from '../../../components/ui/Icon';
import { useDateFormatter } from '../../../context/SettingsContext';
import { getConsultations, type Consultation } from '../../../services/consultations';
import { api } from '../../../services/api';
import { CONSULT_TYPE_LABEL, CONSULT_TYPE_COLOR, CONSULT_TYPE_ICON } from '../shared';

function StarRating({ consultationId, onRated }: { consultationId: string; onRated: () => void }) {
  const [hover,    setHover]    = useState(0);
  const [score,    setScore]    = useState(0);
  const [comment,  setComment]  = useState('');
  const [saving,   setSaving]   = useState(false);
  const [done,     setDone]     = useState(false);
  const [err,      setErr]      = useState('');

  const submit = async () => {
    if (!score) { setErr('Choisissez une note.'); return; }
    setSaving(true); setErr('');
    try {
      await api.post(`/consultations/${consultationId}/rate`, { score, comment: comment.trim() || undefined });
      setDone(true);
      onRated();
    } catch (e: any) {
      setErr(e?.response?.data?.message ?? 'Erreur lors de l\'envoi.');
    } finally { setSaving(false); }
  };

  if (done) return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#f0fdf4', borderRadius: 10, fontSize: 13, color: '#15803d' }}>
      ✅ Merci pour votre avis !
    </div>
  );

  return (
    <div style={{ padding: '14px 16px', background: '#fafaf9', borderRadius: 12, border: '1px solid var(--neutral-200)' }}>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 10 }}>NOTER CETTE CONSULTATION</div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {[1,2,3,4,5].map(s => (
          <button key={s}
            onMouseEnter={() => setHover(s)}
            onMouseLeave={() => setHover(0)}
            onClick={() => setScore(s)}
            style={{ fontSize: 26, background: 'none', border: 'none', cursor: 'pointer', padding: '0 2px', color: s <= (hover || score) ? '#f59e0b' : 'var(--neutral-300)', transition: 'color 0.1s' }}
          >★</button>
        ))}
        {score > 0 && (
          <span style={{ fontSize: 12, color: 'var(--neutral-500)', alignSelf: 'center', marginLeft: 4 }}>
            {['','Mauvais','Passable','Bien','Très bien','Excellent'][score]}
          </span>
        )}
      </div>
      <textarea
        value={comment}
        onChange={e => setComment(e.target.value)}
        placeholder="Commentaire facultatif…"
        rows={2}
        style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--neutral-200)', fontSize: 12.5, resize: 'none', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
      />
      {err && <div style={{ fontSize: 12, color: 'var(--danger-600)', marginTop: 6 }}>{err}</div>}
      <button
        onClick={submit}
        disabled={saving || !score}
        style={{ marginTop: 10, padding: '8px 20px', background: score ? 'var(--primary-700)' : 'var(--neutral-200)', color: score ? 'white' : 'var(--neutral-400)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: score ? 'pointer' : 'not-allowed' }}
      >
        {saving ? 'Envoi…' : 'Envoyer ma note'}
      </button>
    </div>
  );
}

export default function ConsultationsSection() {
  const { fmtDate } = useDateFormatter();
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [selected,      setSelected]      = useState<Consultation | null>(null);
  const [period,        setPeriod]        = useState<'all' | 'month' | 'quarter'>('all');
  const [rated,         setRated]         = useState<Set<string>>(new Set());

  useEffect(() => {
    setLoading(true);
    const params: Record<string, string> = { limit: '100' };
    if (period === 'month') {
      const d = new Date(); d.setDate(1);
      params.dateFrom = d.toISOString().split('T')[0];
    } else if (period === 'quarter') {
      const d = new Date(); d.setMonth(d.getMonth() - 3);
      params.dateFrom = d.toISOString().split('T')[0];
    }
    getConsultations(params as any)
      .then(r => setConsultations(r.consultations))
      .catch(() => setConsultations([]))
      .finally(() => setLoading(false));
  }, [period]);

  return (
    <div style={{ padding: '28px 32px 40px', maxWidth: 900 }}>

      {/* Filtres période */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 24, background: 'var(--neutral-100)', padding: 4, borderRadius: 10, width: 'fit-content' }}>
        {([['all','Toutes'],['month','Ce mois'],['quarter','3 derniers mois']] as const).map(([val, lbl]) => (
          <button key={val} onClick={() => { setPeriod(val); setSelected(null); }} style={{
            padding: '7px 16px', borderRadius: 7, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: 'none',
            background: period === val ? 'white' : 'transparent',
            color: period === val ? 'var(--primary-700)' : 'var(--neutral-600)',
            boxShadow: period === val ? 'var(--shadow-xs)' : 'none',
          }}>{lbl}</button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1,2,3].map(i => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 16 }}/>)}
        </div>
      ) : consultations.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 44, marginBottom: 14 }}>🩺</div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Aucune consultation</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Vos consultations médicales apparaîtront ici.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {consultations.map(c => {
            const doc      = c.doctor;
            const drName   = `Dr. ${doc.user.firstName} ${doc.user.lastName}`;
            const typeColor = CONSULT_TYPE_COLOR[c.type] ?? CONSULT_TYPE_COLOR['consultation'];
            const isOpen    = selected?._id === c._id;
            const hasPx     = c.prescriptions.length > 0;
            return (
              <div key={c._id} style={{ background: 'white', borderRadius: 16, border: `1.5px solid ${isOpen ? 'var(--primary-300)' : 'var(--neutral-100)'}`, overflow: 'hidden', boxShadow: isOpen ? '0 0 0 3px var(--primary-50)' : '0 1px 4px rgba(0,0,0,0.04)', transition: 'border-color 0.15s' }}>
                {/* Ligne principale */}
                <button onClick={() => setSelected(isOpen ? null : c)} style={{
                  display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer',
                }}>
                  {/* Icône */}
                  <div style={{ width: 46, height: 46, borderRadius: 12, background: typeColor.bg, color: typeColor.text, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={CONSULT_TYPE_ICON[c.type] ?? 'stethoscope'} size={20}/>
                  </div>
                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14.5, fontWeight: 700 }}>{drName}</span>
                      <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{doc.specialty}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {c.chiefComplaint ?? c.appointment?.motif ?? c.diagnosis ?? '—'}
                    </div>
                  </div>
                  {/* Droite */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>
                      {fmtDate(c.date)}
                    </span>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <span style={{ padding: '2px 8px', borderRadius: 99, background: typeColor.bg, color: typeColor.text, fontSize: 11, fontWeight: 700 }}>
                        {CONSULT_TYPE_LABEL[c.type] ?? c.type}
                      </span>
                      {hasPx && (
                        <span style={{ padding: '2px 8px', borderRadius: 99, background: '#f0fdf4', color: '#15803d', fontSize: 11, fontWeight: 700 }}>
                          💊 Ordonnance
                        </span>
                      )}
                      {c.followUpDate && (
                        <span style={{ padding: '2px 8px', borderRadius: 99, background: '#fef9c3', color: '#854d0e', fontSize: 11, fontWeight: 700 }}>
                          📅 Suivi
                        </span>
                      )}
                    </div>
                  </div>
                  <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={15} color={isOpen ? 'var(--primary-500)' : 'var(--neutral-300)'}/>
                </button>

                {/* Détail dépliable */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>

                    {/* Diagnostic */}
                    {c.diagnosis && (
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>DIAGNOSTIC</div>
                        <div style={{ padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 10, borderLeft: '3px solid var(--primary-500)', fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-900)', lineHeight: 1.5 }}>
                          {c.diagnosis}
                        </div>
                      </div>
                    )}

                    {/* Traitement */}
                    {c.treatment && (
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>TRAITEMENT PRESCRIT</div>
                        <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                          {c.treatment}
                        </div>
                      </div>
                    )}

                    {/* Ordonnance */}
                    {c.prescriptions.length > 0 && (
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>ORDONNANCE ({c.prescriptions.length} médicament{c.prescriptions.length > 1 ? 's' : ''})</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {c.prescriptions.map((rx, i) => (
                            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 10, borderLeft: '3px solid var(--primary-300)' }}>
                              <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--primary-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                💊
                              </div>
                              <div style={{ flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                                  <span style={{ fontSize: 13.5, fontWeight: 700 }}>{rx.medication}</span>
                                  <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', background: 'var(--primary-50)', color: 'var(--primary-700)', padding: '1px 7px', borderRadius: 6, fontWeight: 600 }}>{rx.dosage}</span>
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--neutral-600)' }}>
                                  {rx.frequency} · {rx.duration}
                                  {rx.instructions && <span style={{ color: 'var(--neutral-400)', fontStyle: 'italic' }}> · {rx.instructions}</span>}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Suivi planifié */}
                    {c.followUpDate && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: '#fef9c3', borderRadius: 10, border: '1px solid #fde68a' }}>
                        <Icon name="calendar" size={16} color="#d97706"/>
                        <div>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#92400e' }}>SUIVI PLANIFIÉ</div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#78350f' }}>
                            {fmtDate(c.followUpDate)}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Notes du médecin */}
                    {c.notes && (
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>NOTE DU MÉDECIN</div>
                        <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 13, color: 'var(--neutral-600)', lineHeight: 1.6, fontStyle: 'italic', whiteSpace: 'pre-wrap' }}>
                          {c.notes}
                        </div>
                      </div>
                    )}

                    {!c.diagnosis && !c.treatment && c.prescriptions.length === 0 && !c.notes && (
                      <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '12px 0' }}>
                        Aucun détail clinique enregistré pour cette consultation.
                      </div>
                    )}

                    {/* Rating */}
                    {!rated.has(c._id) ? (
                      <StarRating
                        consultationId={c._id}
                        onRated={() => setRated(prev => new Set([...prev, c._id]))}
                      />
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#f0fdf4', borderRadius: 10, fontSize: 13, color: '#15803d' }}>
                        ✅ Consultation notée — merci !
                      </div>
                    )}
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

// ── Section Téléconsultation ──────────────────────────────────────────────────
