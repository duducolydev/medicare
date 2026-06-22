import React, { useState, useEffect, useCallback } from 'react';
import { Card } from '../components/ui';
import { KpiCard, LineChart, Donut, BarChart, HBar } from '../components/ui/charts';
import Topbar from '../components/layout/Topbar';
import Icon from '../components/ui/Icon';
import { getAnalytics, type AnalyticsData, type Period } from '../services/analytics';
import { useSettings } from '../context/SettingsContext';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtAmount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} M`;
  if (n >= 1_000)     return `${Math.round(n / 1_000)} K`;
  return String(Math.round(n));
}
function fmtFull(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const PERIOD_OPTIONS: { id: Period; label: string }[] = [
  { id: '7d',  label: '7 jours'  },
  { id: '30d', label: '30 jours' },
  { id: '90d', label: '3 mois'   },
  { id: '1y',  label: '1 an'     },
];

const PAY_LABEL: Record<string, string> = {
  cash:         'Espèces',
  mobile_money: 'Mobile Money',
  insurance:    'Assurance',
  card:         'Carte bancaire',
  autre:        'Autre',
};
const PAY_COLOR: Record<string, string> = {
  cash:         '#1d4ed8',
  mobile_money: '#0d9488',
  insurance:    '#7c3aed',
  card:         '#d97706',
  autre:        '#6b7280',
};
const CONSULT_LABEL: Record<string, string> = {
  consultation: 'Consultation',
  teleconsultation: 'Téléconsult.',
  urgence:      'Urgence',
  suivi:        'Suivi',
};
const CONSULT_COLOR = ['#1d4ed8','#0d9488','#dc2626','#d97706','#7c3aed'];
const TRIAGE_LABEL: Record<number, { label: string; color: string }> = {
  1: { label: 'Critique',    color: '#dc2626' },
  2: { label: 'Urgent',      color: '#d97706' },
  3: { label: 'Semi-urgent', color: '#f59e0b' },
  4: { label: 'Non urgent',  color: '#10b981' },
  5: { label: 'Mineur',      color: '#6b7280' },
};
const LAB_LABEL: Record<string, string> = {
  requested:        'Demandée',
  'sample-collected':'Prélèvement',
  'in-progress':    'En cours',
  completed:        'Terminée',
  cancelled:        'Annulée',
};
const LAB_COLOR: Record<string, string> = {
  requested:        '#94a3b8',
  'sample-collected':'#d97706',
  'in-progress':    '#2563eb',
  completed:        '#16a34a',
  cancelled:        '#dc2626',
};

// ── Section header ────────────────────────────────────────────────────────────

const Section: React.FC<{ title: string; sub?: string; children: React.ReactNode }> = ({ title, sub, children }) => (
  <div style={{ marginBottom: 24 }}>
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{title}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>{sub}</div>}
    </div>
    {children}
  </div>
);

// ── Skeleton ──────────────────────────────────────────────────────────────────

const Skel: React.FC<{ h?: number; w?: string }> = ({ h = 16, w = '100%' }) => (
  <div className="skeleton" style={{ height: h, width: w, borderRadius: 6 }} />
);

// ── Main ──────────────────────────────────────────────────────────────────────

const Analytique: React.FC = () => {
  const { settings }          = useSettings();
  const [period, setPeriod]   = useState<Period>('30d');
  const [data, setData]       = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const load = useCallback(async (p: Period) => {
    setLoading(true); setError('');
    try {
      setData(await getAnalytics(p));
    } catch {
      setError('Impossible de charger les données analytiques.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(period); }, [period]);

  const currency = settings?.currency ?? 'XOF';

  // ── Derived data ──────────────────────────────────────────────────────
  const revenueLabels  = data?.revenueByMonth.map(m => m.month)   ?? [];
  const revenueSeries  = data?.revenueByMonth.map(m => m.amount)  ?? [];
  const apptSeries     = data?.activityByMonth.map(m => m.appointments) ?? [];
  const consultSeries  = data?.activityByMonth.map(m => m.consultations) ?? [];

  const totalGender    = (data?.patientsByGender ?? []).reduce((s, g) => s + g.count, 0) || 1;
  const totalConsults  = (data?.consultTypes ?? []).reduce((s, c) => s + c.count, 0) || 1;
  const totalTriage    = (data?.emergencyByTriage ?? []).reduce((s, t) => s + t.count, 0) || 1;
  const totalLab       = (data?.labByStatus ?? []).reduce((s, l) => s + l.count, 0) || 1;

  const maxConsult = Math.max(...(data?.topDoctors ?? []).map(d => d.consultations), 1);

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', background: 'var(--neutral-50)' }}>
      <Topbar title="Analytique" subtitle="MODULE" />

      <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px' }}>

        {/* ── Period selector ── */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 4 }}>Période de comparaison</div>
            <div style={{ display: 'flex', gap: 4, background: 'white', borderRadius: 10, padding: 4, border: '1px solid var(--neutral-200)' }}>
              {PERIOD_OPTIONS.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => setPeriod(opt.id)}
                  style={{
                    padding: '6px 16px', borderRadius: 7, fontSize: 13, fontWeight: 600,
                    background: period === opt.id ? 'var(--primary-700)' : 'transparent',
                    color:      period === opt.id ? 'white' : 'var(--neutral-600)',
                    border: 'none', cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {data && (
            <div style={{ fontSize: 12, color: 'var(--neutral-400)', textAlign: 'right' }}>
              Mise à jour maintenant · {new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              <br/>
              <span style={{ color: 'var(--neutral-600)', fontWeight: 600 }}>
                {fmtFull(data.totals.patients)} patients · {fmtFull(data.totals.revenue)} {currency} CA total
              </span>
            </div>
          )}
        </div>

        {error && (
          <div style={{ background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 10, padding: 16, marginBottom: 20, color: 'var(--danger-700)', fontSize: 13 }}>
            <Icon name="alert-triangle" size={14} /> {error}
          </div>
        )}

        {/* ── KPI Cards ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {loading ? (
            [0,1,2,3].map(i => (
              <div key={i} style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-200)', padding: 20 }}>
                <Skel h={38} w="38px" /><div style={{ marginTop: 16 }}><Skel h={28} w="60%" /></div><div style={{ marginTop: 8 }}><Skel h={12} w="80%" /></div>
              </div>
            ))
          ) : data ? (
            <>
              <KpiCard
                label="Chiffre d'affaires"
                value={`${fmtAmount(data.kpis.revenue.current)} ${currency}`}
                delta={data.kpis.revenue.delta != null ? `${Math.abs(data.kpis.revenue.delta)}%` : undefined}
                deltaType={data.kpis.revenue.delta != null && data.kpis.revenue.delta >= 0 ? 'up' : 'down'}
                icon="wallet" color="primary"
                sparkData={revenueSeries.slice(-8)}
              />
              <KpiCard
                label="Nouveaux patients"
                value={String(data.kpis.patients.current)}
                delta={data.kpis.patients.delta != null ? `${Math.abs(data.kpis.patients.delta)}%` : undefined}
                deltaType={data.kpis.patients.delta != null && data.kpis.patients.delta >= 0 ? 'up' : 'down'}
                icon="users" color="teal"
                sparkData={data.newPatientsRaw.map(p => p.count)}
              />
              <KpiCard
                label="Rendez-vous"
                value={String(data.kpis.appointments.current)}
                delta={data.kpis.appointments.delta != null ? `${Math.abs(data.kpis.appointments.delta)}%` : undefined}
                deltaType={data.kpis.appointments.delta != null && data.kpis.appointments.delta >= 0 ? 'up' : 'down'}
                icon="calendar" color="warning"
                sparkData={apptSeries.slice(-8)}
              />
              <KpiCard
                label="Consultations"
                value={String(data.kpis.consultations.current)}
                delta={data.kpis.consultations.delta != null ? `${Math.abs(data.kpis.consultations.delta)}%` : undefined}
                deltaType={data.kpis.consultations.delta != null && data.kpis.consultations.delta >= 0 ? 'up' : 'down'}
                icon="stethoscope" color="success"
                sparkData={consultSeries.slice(-8)}
              />
            </>
          ) : null}
        </div>

        {/* ── Revenue chart (full width) ── */}
        <Section title="Chiffre d'affaires mensuel" sub="12 derniers mois · factures payées">
          <Card padding={24}>
            {loading ? <Skel h={200} /> : data ? (
              <LineChart
                data={[revenueSeries]}
                labels={revenueLabels}
                height={200}
                color="var(--primary-500)"
              />
            ) : null}
          </Card>
        </Section>

        {/* ── Activity + Payment donut ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20, marginBottom: 24 }}>
          <Section title="Activité clinique" sub="RDV & consultations sur 12 mois">
            <Card padding={24}>
              {loading ? <Skel h={200} /> : data ? (
                <>
                  <div style={{ display: 'flex', gap: 20, marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--neutral-600)' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--primary-500)', display: 'inline-block' }} />
                      Rendez-vous
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--neutral-600)' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--accent)', display: 'inline-block' }} />
                      Consultations
                    </div>
                  </div>
                  <LineChart
                    data={[apptSeries, consultSeries]}
                    labels={revenueLabels}
                    height={180}
                    color="var(--primary-500)"
                    accent="var(--accent)"
                  />
                </>
              ) : null}
            </Card>
          </Section>

          <Section title="Modes de paiement" sub="Répartition du CA encaissé">
            <Card padding={24}>
              {loading ? <Skel h={200} /> : data ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
                  <Donut
                    size={140}
                    thickness={20}
                    centerValue={`${data.paymentMethods.length}`}
                    centerLabel="méthodes"
                    data={(data.paymentMethods).map(m => ({
                      value: m.amount,
                      color: PAY_COLOR[m._id] ?? '#94a3b8',
                    }))}
                  />
                  <div style={{ width: '100%' }}>
                    {data.paymentMethods.map(m => (
                      <div key={m._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ width: 10, height: 10, borderRadius: 3, background: PAY_COLOR[m._id] ?? '#94a3b8', flexShrink: 0 }} />
                          <span style={{ fontSize: 12.5, color: 'var(--neutral-700)' }}>{PAY_LABEL[m._id] ?? m._id}</span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-900)' }}>{m.count}</div>
                          <div style={{ fontSize: 10, color: 'var(--neutral-400)', fontFamily: 'var(--font-mono)' }}>{fmtAmount(m.amount)} {currency}</div>
                        </div>
                      </div>
                    ))}
                    {data.paymentMethods.length === 0 && (
                      <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: 16 }}>Aucune donnée</div>
                    )}
                  </div>
                </div>
              ) : null}
            </Card>
          </Section>
        </div>

        {/* ── Consultations + Demographics ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 20, marginBottom: 24 }}>

          {/* Consultation types */}
          <Section title="Types de consultation">
            <Card padding={20}>
              {loading ? <Skel h={200} /> : data ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                  <Donut
                    size={120}
                    thickness={16}
                    centerValue={String(totalConsults)}
                    centerLabel="total"
                    data={data.consultTypes.map((t, i) => ({
                      value: t.count,
                      color: CONSULT_COLOR[i % CONSULT_COLOR.length],
                    }))}
                  />
                  <div style={{ width: '100%' }}>
                    {data.consultTypes.map((t, i) => (
                      <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 2, background: CONSULT_COLOR[i % CONSULT_COLOR.length], flexShrink: 0 }} />
                          <span style={{ fontSize: 12, color: 'var(--neutral-600)' }}>{CONSULT_LABEL[t._id] ?? t._id}</span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-900)' }}>
                          {t.count} <span style={{ color: 'var(--neutral-400)', fontWeight: 400 }}>({Math.round(t.count / totalConsults * 100)}%)</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </Card>
          </Section>

          {/* Patient demographics */}
          <Section title="Démographie patients">
            <Card padding={20}>
              {loading ? <Skel h={200} /> : data ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 10 }}>GENRE</div>
                    {data.patientsByGender.map(g => (
                      <HBar
                        key={g._id}
                        label={g._id === 'M' ? 'Masculin' : g._id === 'F' ? 'Féminin' : (g._id ?? 'Non renseigné')}
                        value={g.count}
                        max={totalGender}
                        color={g._id === 'M' ? 'var(--primary-500)' : g._id === 'F' ? '#ec4899' : 'var(--neutral-400)'}
                        suffix=""
                      />
                    ))}
                    {data.patientsByGender.length === 0 && (
                      <div style={{ color: 'var(--neutral-400)', fontSize: 13 }}>Aucune donnée</div>
                    )}
                  </div>
                  <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>TOTAL PATIENTS</div>
                    <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--neutral-900)', letterSpacing: '-0.02em' }}>{fmtFull(data.totals.patients)}</div>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>inscrits dans le système</div>
                  </div>
                </div>
              ) : null}
            </Card>
          </Section>

          {/* Urgences + Lab */}
          <Section title="Urgences & Labo">
            <Card padding={20}>
              {loading ? <Skel h={200} /> : data ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 10 }}>URGENCES PAR TRIAGE</div>
                    {data.emergencyByTriage.map(t => {
                      const info = TRIAGE_LABEL[t._id] ?? { label: `Niveau ${t._id}`, color: '#94a3b8' };
                      return (
                        <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ width: 22, height: 22, borderRadius: 6, background: info.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: info.color }}>
                              {t._id}
                            </span>
                            <span style={{ fontSize: 12, color: 'var(--neutral-600)' }}>{info.label}</span>
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 700, color: info.color }}>{t.count}</span>
                        </div>
                      );
                    })}
                    {data.emergencyByTriage.length === 0 && <div style={{ color: 'var(--neutral-400)', fontSize: 13 }}>Aucune urgence</div>}
                  </div>
                  <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 14 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>STATUT ANALYSES</div>
                    {data.labByStatus.map(l => (
                      <div key={l._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: LAB_COLOR[l._id] ?? '#94a3b8' }} />
                          <span style={{ fontSize: 12, color: 'var(--neutral-600)' }}>{LAB_LABEL[l._id] ?? l._id}</span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-900)' }}>
                          {l.count} <span style={{ color: 'var(--neutral-400)', fontWeight: 400 }}>({Math.round(l.count / totalLab * 100)}%)</span>
                        </span>
                      </div>
                    ))}
                    {data.labByStatus.length === 0 && <div style={{ color: 'var(--neutral-400)', fontSize: 13 }}>Aucune analyse</div>}
                  </div>
                </div>
              ) : null}
            </Card>
          </Section>
        </div>

        {/* ── Top doctors + Invoices ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20, marginBottom: 24 }}>
          <Section title="Top médecins" sub="Par nombre de consultations">
            <Card padding={0}>
              {loading ? (
                <div style={{ padding: 20 }}><Skel h={180} /></div>
              ) : data?.topDoctors.length ? (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--neutral-100)' }}>
                      {['#','Médecin','Spécialité','Consultations','Note','Part'].map(h => (
                        <th key={h} style={{ padding: '10px 16px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.topDoctors.map((d, i) => (
                      <tr key={i} style={{ borderBottom: '1px solid var(--neutral-50)' }}>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{ width: 22, height: 22, borderRadius: 6, background: i === 0 ? '#fef3c7' : 'var(--neutral-100)', color: i === 0 ? '#d97706' : 'var(--neutral-500)', fontSize: 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            {i + 1}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-900)' }}>Dr. {d.name}</td>
                        <td style={{ padding: '12px 16px', fontSize: 12.5, color: 'var(--neutral-500)', textTransform: 'capitalize' }}>{d.specialty}</td>
                        <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: 'var(--primary-700)' }}>{d.consultations}</td>
                        <td style={{ padding: '12px 16px' }}>
                          {d.rating ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span style={{ color: '#f59e0b', fontSize: 12, letterSpacing: 1 }}>
                                {'★'.repeat(Math.round(d.rating.avg))}{'☆'.repeat(5 - Math.round(d.rating.avg))}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                                {d.rating.avg.toFixed(1)} ({d.rating.count})
                              </span>
                            </div>
                          ) : (
                            <span style={{ fontSize: 11, color: 'var(--neutral-300)' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 16px', width: 120 }}>
                          <div style={{ height: 6, background: 'var(--neutral-100)', borderRadius: 4, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(d.consultations / maxConsult) * 100}%`, background: 'var(--primary-500)', borderRadius: 4 }} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ padding: 32, textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>Aucune consultation enregistrée</div>
              )}
            </Card>
          </Section>

          <Section title="Statut des factures" sub="Vue globale">
            <Card padding={20}>
              {loading ? <Skel h={200} /> : data ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {[
                    { id: 'paid',      label: 'Payées',      color: '#16a34a' },
                    { id: 'sent',      label: 'Envoyées',    color: '#2563eb' },
                    { id: 'draft',     label: 'Brouillons',  color: '#d97706' },
                    { id: 'cancelled', label: 'Annulées',    color: '#dc2626' },
                  ].map(s => {
                    const found = data.invoiceStatuses.find(x => x._id === s.id);
                    const count = found?.count ?? 0;
                    const total = data.invoiceStatuses.reduce((a, x) => a + x.count, 0) || 1;
                    return (
                      <div key={s.id}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                          <span style={{ fontSize: 13, color: 'var(--neutral-700)', fontWeight: 500 }}>{s.label}</span>
                          <span style={{ fontSize: 13, fontWeight: 700, color: s.color }}>{count}</span>
                        </div>
                        <div style={{ height: 6, background: 'var(--neutral-100)', borderRadius: 4 }}>
                          <div style={{ height: '100%', width: `${(count / total) * 100}%`, background: s.color, borderRadius: 4, opacity: 0.7 }} />
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 12, marginTop: 4 }}>
                    <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginBottom: 4 }}>Factures en attente</div>
                    <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--warning-600)' }}>{data.totals.pendingInvoices}</div>
                  </div>
                </div>
              ) : null}
            </Card>
          </Section>
        </div>

        {/* ── Revenue bar chart (monthly) ── */}
        <Section title="Distribution mensuelle du CA" sub="Comparaison mois par mois">
          <Card padding={24}>
            {loading ? <Skel h={180} /> : data ? (
              <BarChart
                data={data.revenueByMonth.map((m, i) => ({
                  label: m.month,
                  value: m.amount,
                  color: i === data.revenueByMonth.length - 1 ? 'var(--primary-600)' : 'var(--primary-300)',
                }))}
                height={180}
                formatY={v => fmtAmount(v)}
              />
            ) : null}
          </Card>
        </Section>

      </div>
    </div>
  );
};

export default Analytique;
