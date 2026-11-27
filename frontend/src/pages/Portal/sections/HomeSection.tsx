import { useState, useEffect } from 'react';
import { Badge, Avatar, Button, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';

import { fetchMyAppointments, type MyAppointment } from '../../../services/portal';
import { getPatientDocuments } from '../../../services/patients';
import type { PatientDocument } from '../../../types';
import { type Section, STATUS_LABEL, STATUS_TONE, daysUntilLabel, DOC_ICON } from '../shared';

export default function HomeSection({ onNavigate }: { onNavigate: (s: Section) => void }) {
  const { fmtDate } = useDateFormatter();
  const { user, profile } = usePatientAuth();
  const name = user?.firstName ?? '';
  const [nextAppt,    setNextAppt]    = useState<MyAppointment | null>(null);
  const [recentDocs,  setRecentDocs]  = useState<PatientDocument[]>([]);
  const [apptLoading, setApptLoading] = useState(true);
  const [docsLoading, setDocsLoading] = useState(true);

  useEffect(() => {
    if (!profile?._id) return;
    fetchMyAppointments(profile._id)
      .then(all => {
        const upcoming = all
          .filter(a => ['pending', 'confirmed'].includes(a.status))
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        setNextAppt(upcoming[0] ?? null);
      })
      .catch(() => {})
      .finally(() => setApptLoading(false));
    getPatientDocuments(profile._id)
      .then(r => setRecentDocs(r.documents.slice(0, 3)))
      .catch(() => {})
      .finally(() => setDocsLoading(false));
  }, [profile?._id]);

  return (
    <div style={{ padding: '28px 32px 40px', maxWidth: 1200 }}>
      {/* Greeting */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 4px' }}>
          Bonjour, {name} 👋
        </h1>
        <div style={{ fontSize: 13.5, color: 'var(--neutral-500)' }}>
          {fmtDate(new Date())}
        </div>
      </div>

      {/* Ligne haute */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 24 }}>
        {/* Prochain RDV — données réelles */}
        <Card padding={20} style={{ gridColumn: '1 / 3' }}>
          <div className="label-tiny" style={{ marginBottom: 12 }}>PROCHAIN RENDEZ-VOUS</div>
          {apptLoading ? (
            <div className="skeleton" style={{ height: 100, borderRadius: 10 }}/>
          ) : !nextAppt ? (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <Icon name="calendar" size={36} color="var(--neutral-200)"/>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-500)', marginTop: 10, marginBottom: 16 }}>
                Aucun rendez-vous à venir
              </div>
              <Button variant="primary" size="sm" icon="plus" onClick={() => onNavigate('booking')}>
                Prendre un RDV
              </Button>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                <Badge tone={STATUS_TONE[nextAppt.status] as never} dot>
                  {STATUS_LABEL[nextAppt.status]}
                </Badge>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontWeight: 600, background: 'var(--neutral-50)', padding: '4px 10px', borderRadius: 8 }}>
                  {daysUntilLabel(nextAppt.date)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
                <Avatar name={`${nextAppt.doctor.user.firstName} ${nextAppt.doctor.user.lastName}`} size={48}/>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>
                    Dr. {nextAppt.doctor.user.firstName} {nextAppt.doctor.user.lastName}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginTop: 2 }}>
                    {nextAppt.doctor.specialty} · {nextAppt.motif}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                {[
                  { i: 'calendar', t: fmtDate(nextAppt.date) },
                  { i: 'clock',    t: nextAppt.startTime },
                  { i: nextAppt.type === 'teleconsultation' ? 'video' : 'building', t: nextAppt.type === 'teleconsultation' ? 'Vidéo' : 'Présentiel' },
                ].map(b => (
                  <div key={b.i} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5, fontWeight: 500 }}>
                    <Icon name={b.i} size={13} color="var(--primary-700)"/>{b.t}
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="secondary" size="sm" onClick={() => onNavigate('appointments')}>Voir mes RDV</Button>
                {nextAppt.type === 'teleconsultation' && (
                  <Button variant="accent" size="sm" icon="video" onClick={() => onNavigate('teleconsult')}>
                    Rejoindre la téléconsultation
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>

        {/* Résumé santé */}
        <Card padding={20}>
          <div className="label-tiny" style={{ marginBottom: 16 }}>MA SANTÉ</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { label: 'Groupe sanguin',  value: profile?.bloodGroup ?? '—',                      icon: 'activity', tone: 'primary'  },
              { label: 'Allergies',       value: profile?.allergies?.join(', ') || 'Aucune',       icon: 'alert',    tone: 'danger'   },
              { label: 'Assurance',       value: profile?.insurance?.provider || 'Non renseignée', icon: 'shield',   tone: 'success'  },
            ].map(r => (
              <div key={r.label} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div style={{ width: 36, height: 36, borderRadius: 9, background: `var(--${r.tone}-50)`, color: `var(--${r.tone}-600)`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon name={r.icon} size={16}/>
                </div>
                <div>
                  <div style={{ fontSize: 10.5, color: 'var(--neutral-500)', fontWeight: 600 }}>{r.label.toUpperCase()}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginTop: 1 }}>{r.value}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Actions rapides */}
      <Card padding={24} style={{ marginBottom: 24 }}>
        <div className="label-tiny" style={{ marginBottom: 16 }}>ACTIONS RAPIDES</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {[
            { icon: 'plus',         label: 'Prendre un RDV',    color: 'var(--primary-700)',  bg: 'var(--primary-50)',  section: 'booking'      as Section },
            { icon: 'video',        label: 'Téléconsultation',   color: 'var(--accent)',       bg: 'var(--teal-50)',     section: 'teleconsult'  as Section },
            { icon: 'calendar',     label: 'Mes rendez-vous',    color: '#7C3AED',             bg: '#EDE9FE',           section: 'appointments' as Section },
            { icon: 'user',         label: 'Mon profil',          color: '#D97706',             bg: '#FEF3C7',           section: 'profile'      as Section },
          ].map(a => (
            <button key={a.label} onClick={() => onNavigate(a.section)}
              style={{ padding: '18px 16px', borderRadius: 14, background: a.bg, border: 'none', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'white', color: a.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
                <Icon name={a.icon} size={20} strokeWidth={1.75}/>
              </div>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-900)', lineHeight: 1.3 }}>{a.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Constantes + Documents */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Card padding={24}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div className="label-tiny">CONSTANTES</div>
            <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Dernière màj 12 avr.</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { l: 'Tension',  v: '128/82', u: 'mmHg', tone: 'warning' },
              { l: 'Pouls',    v: '76',     u: 'bpm',  tone: 'success' },
              { l: 'Poids',    v: '64',     u: 'kg',   tone: 'neutral' },
              { l: 'Glycémie', v: '1.04',   u: 'g/L',  tone: 'success' },
            ].map(v => (
              <div key={v.l} style={{ padding: '12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                <div style={{ fontSize: 10.5, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 4 }}>{v.l.toUpperCase()}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em' }}>{v.v}</span>
                  <span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'var(--font-mono)' }}>{v.u}</span>
                  <span style={{ marginLeft: 'auto', width: 8, height: 8, borderRadius: '50%', background: `var(--${v.tone}-500)` }}/>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card padding={24}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <div className="label-tiny">DOCUMENTS RÉCENTS</div>
            <button onClick={() => onNavigate('documents')} style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>Tout voir</button>
          </div>
          {docsLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[1,2,3].map(i => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10 }}/>)}
            </div>
          ) : recentDocs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--neutral-400)', fontSize: 13 }}>
              Aucun document disponible
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentDocs.map((doc, i) => {
                const isNew = (Date.now() - new Date(doc.createdAt).getTime()) < 7 * 86_400_000;
                const drName = (doc as any).uploadedBy
                  ? `${(doc as any).uploadedBy.role === 'doctor' ? 'Dr. ' : ''}${(doc as any).uploadedBy.firstName} ${(doc as any).uploadedBy.lastName}`
                  : '';
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 9, background: 'var(--primary-50)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name={DOC_ICON[doc.type] ?? 'file'} size={16}/>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>
                        {fmtDate(doc.createdAt)}
                        {drName ? ` · ${drName}` : ''}
                      </div>
                    </div>
                    {isNew && <Badge tone="teal" size="xs">Nouveau</Badge>}
                    <Icon name="chevron-right" size={13} color="var(--neutral-400)"/>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

// ── Section Prise de RDV ─────────────────────────────────────────────────────
