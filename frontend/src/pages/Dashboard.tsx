import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCurrencySymbol } from '../context/SettingsContext';
import { Badge, RdvStatus, Avatar, Card, Tabs } from '../components/ui';
import { KpiCard, LineChart, Donut } from '../components/ui/charts';
import Topbar from '../components/layout/Topbar';
import Icon from '../components/ui/Icon';
import { formatTopbarDate } from '../utils/date';
import {
  fetchTodayStats, fetchTodayAppointments, fetchWeeklyStats,
  calcAge, calcDelta, formatRevenue,
  type TodayStats, type DashboardAppointment, type WeeklyStat,
} from '../services/dashboard';

// ── Helpers visuels ────────────────────────────────────────────────────────────

const alertBg:  Record<string, string> = { danger: 'var(--danger-50)',   warning: 'var(--warning-50)',  info: 'var(--sky-100)' };
const alertBdr: Record<string, string> = { danger: 'var(--danger-100)',  warning: 'var(--warning-100)', info: 'var(--primary-100)' };
const alertFg:  Record<string, string> = { danger: 'var(--danger-600)',  warning: 'var(--warning-600)', info: 'var(--primary-600)' };
const alertBtn: Record<string, string> = { danger: 'var(--danger-700)',  warning: 'var(--warning-700)', info: 'var(--primary-700)' };

// Skeleton bar pour l'état de chargement
const Skel = ({ w = '100%', h = 16, r = 6 }: { w?: number | string; h?: number; r?: number }) => (
  <div className="skeleton" style={{ width: w, height: h, borderRadius: r }} />
);

// ── Hook de données ────────────────────────────────────────────────────────────

interface DashboardData {
  stats:        TodayStats;
  prevStats:    TodayStats;
  appointments: DashboardAppointment[];
  weekly:       WeeklyStat[];
}

function useDashboard() {
  const [data,    setData]    = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  useEffect(() => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().split('T')[0];
    Promise.all([
      fetchTodayStats(),
      fetchTodayStats(yesterday),
      fetchTodayAppointments(),
      fetchWeeklyStats(),
    ])
      .then(([stats, prevStats, appointments, weekly]) =>
        setData({ stats, prevStats, appointments, weekly })
      )
      .catch(() => setError('Impossible de charger les données du tableau de bord.'))
      .finally(() => setLoading(false));
  }, []);

  return { data, loading, error };
}

// ── Composant principal ────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user }   = useAuth();
  const navigate   = useNavigate();
  const currency   = useCurrencySymbol();
  const [chartPeriod, setChartPeriod] = useState('w');

  const { data, loading, error } = useDashboard();

  // ── KPIs dérivés ────────────────────────────────────────────────────────────

  const kpis = (() => {
    if (!data) return null;
    const { stats, prevStats } = data;
    const occupationNow  = stats.total > 0 ? Math.round(((stats.confirmed + stats.completed) / stats.total) * 100) : 0;
    const occupationPrev = prevStats.total > 0 ? Math.round(((prevStats.confirmed + prevStats.completed) / prevStats.total) * 100) : 0;
    const totalDelta     = calcDelta(stats.total, prevStats.total);
    const completedDelta = calcDelta(stats.completed, prevStats.completed);
    const revenueDelta   = calcDelta(stats.revenue, prevStats.revenue);
    const occupDelta     = calcDelta(occupationNow, occupationPrev);
    return [
      {
        label: "RDV aujourd'hui", icon: 'calendar', color: 'primary' as const,
        value: String(stats.total),
        delta: totalDelta.label, deltaType: totalDelta.type === 'down' ? 'down' as const : undefined,
        spark: [prevStats.total, stats.confirmed, stats.completed, stats.total],
      },
      {
        label: 'Patients vus', icon: 'users', color: 'teal' as const,
        value: String(stats.completed),
        delta: completedDelta.label, deltaType: completedDelta.type === 'down' ? 'down' as const : undefined,
        spark: [prevStats.completed, stats.completed],
      },
      {
        label: 'Revenus du jour', icon: 'wallet', color: 'success' as const,
        value: `${formatRevenue(stats.revenue)} ${currency}`,
        delta: revenueDelta.label, deltaType: revenueDelta.type === 'down' ? 'down' as const : undefined,
        spark: [prevStats.revenue / 1000, stats.revenue / 1000],
      },
      {
        label: 'Taux occupation', icon: 'activity', color: 'warning' as const,
        value: `${occupationNow}%`,
        delta: occupDelta.label, deltaType: occupDelta.type === 'down' ? 'down' as const : undefined,
        spark: [occupationPrev, occupationNow],
      },
    ];
  })();

  // ── Performance équipe (dérivée des RDV) ────────────────────────────────────

  const teamPerf = (() => {
    if (!data) return null;
    const appts = data.appointments;

    // Compte par médecin
    const byDoctor = new Map<string, { name: string; spec: string; count: number }>();
    for (const a of appts) {
      if (a.status === 'cancelled') continue;
      const id   = a.doctor._id;
      const name = `Dr. ${a.doctor.user.lastName}`;
      const spec = a.doctor.specialty;
      const prev = byDoctor.get(id);
      byDoctor.set(id, { name, spec, count: (prev?.count ?? 0) + 1 });
    }
    const topDoctors = [...byDoctor.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const maxCount     = topDoctors[0]?.count || 1;
    const totalUnique  = byDoctor.size;
    const busyCount    = [...byDoctor.values()].filter(d => d.count > 0).length;
    const occupPct     = totalUnique > 0 ? Math.round((busyCount / totalUnique) * 100) : 0;

    return { topDoctors, maxCount, busyCount, freeCount: Math.max(0, totalUnique - busyCount), occupPct };
  })();

  // ── Données graphique ────────────────────────────────────────────────────────

  const chartData = (() => {
    if (!data?.weekly.length) return null;
    const labels  = data.weekly.map(s => s.label.charAt(0).toUpperCase() + s.label.slice(1, 3));
    const honored = data.weekly.map(s => s.honored);
    const total   = data.weekly.map(s => s.total);
    const totalHonored = honored.reduce((a, b) => a + b, 0);
    const totalAll     = total.reduce((a, b) => a + b, 0);
    const rate = totalAll > 0 ? ((totalHonored / totalAll) * 100).toFixed(1) : '—';
    return { labels, honored, total, totalHonored, totalAll, rate };
  })();

  // ── Alertes statiques (modules non encore connectés) ─────────────────────────
  // Ces alertes seront remplacées par de vraies données quand les modules
  // pharmacie, facturation et laboratoire seront connectés à l'API.

  const ALERTS = [
    { tone: 'danger'  as const, icon: 'alert',  t: 'Stock pharmacie à surveiller',     d: 'Données disponibles après activation du module Pharmacie', action: 'Activer' },
    { tone: 'warning' as const, icon: 'wallet', t: `Factures en attente`,               d: `Disponible après activation du module Facturation`,        action: 'Activer' },
    { tone: 'info'    as const, icon: 'flask',  t: 'Résultats labo',                    d: 'Disponible après activation du module Laboratoire',        action: 'Activer' },
  ];

  // Remplace les alertes statiques par une alerte de RDV annulés si pertinent
  const dynamicAlerts = (() => {
    if (!data) return ALERTS;
    const cancelled = data.stats.cancelled;
    if (cancelled === 0) return ALERTS.slice(1);
    return [
      { tone: 'danger' as const, icon: 'x-circle', t: `${cancelled} RDV annulé${cancelled > 1 ? 's' : ''} aujourd'hui`, d: 'Vérifier les créneaux libérés et recontacter les patients', action: 'Voir' },
      ...ALERTS.slice(1),
    ];
  })();

  // ── Rendu ─────────────────────────────────────────────────────────────────────

  return (
    <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)' }}>
      <Topbar title={`Bienvenue, ${user?.firstName ?? ''} 👋`} subtitle={formatTopbarDate()} />

      <div style={{ padding: '24px 32px 40px' }}>

        {/* Erreur globale */}
        {error && (
          <div style={{ marginBottom: 20, padding: '14px 18px', borderRadius: 12, background: 'var(--danger-50)', border: '1px solid var(--danger-100)', color: 'var(--danger-700)', fontSize: 13.5, display: 'flex', gap: 10, alignItems: 'center' }}>
            <Icon name="alert" size={16} color="currentColor" />
            {error}
          </div>
        )}

        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} padding={20}><Skel h={12} w="60%" /><Skel h={32} w="40%" /><Skel h={8} /></Card>
              ))
            : kpis?.map(k => <KpiCard key={k.label} {...k} sparkData={k.spark} />)
          }
        </div>

        {/* Graphique + Alertes */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, marginBottom: 24 }}>
          <Card padding={24}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Fréquentation hebdomadaire</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>RDV honorés vs prévus · 7 derniers jours</div>
              </div>
              <Tabs variant="pills" tabs={[{ value: 'w', label: '7j' }, { value: 'm', label: '30j' }, { value: 'q', label: '90j' }]} value={chartPeriod} onChange={setChartPeriod}/>
            </div>

            {loading || !chartData
              ? <Skel h={220} r={8} />
              : (
                <>
                  <LineChart
                    data={[chartData.honored, chartData.total]}
                    labels={chartData.labels}
                    height={220}
                  />
                  <div style={{ display: 'flex', gap: 24, marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--neutral-100)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--primary-500)' }}/>
                      <span style={{ color: 'var(--neutral-600)' }}>Honorés</span>
                      <span style={{ fontWeight: 700 }}>{chartData.totalHonored}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--accent)' }}/>
                      <span style={{ color: 'var(--neutral-600)' }}>Prévus</span>
                      <span style={{ fontWeight: 700 }}>{chartData.totalAll}</span>
                    </div>
                    <div style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--neutral-500)' }}>
                      Taux d'honoration : <strong style={{ color: 'var(--success-600)' }}>{chartData.rate}%</strong>
                    </div>
                  </div>
                </>
              )
            }
          </Card>

          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Alertes & actions</h3>
              {!loading && data && data.stats.cancelled > 0 && (
                <Badge tone="danger" size="sm">{data.stats.cancelled} annulé{data.stats.cancelled > 1 ? 's' : ''}</Badge>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {dynamicAlerts.map((a, i) => (
                <div key={i} style={{ padding: 14, borderRadius: 10, background: alertBg[a.tone], border: `1px solid ${alertBdr[a.tone]}` }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <Icon name={a.icon} size={18} color={alertFg[a.tone]} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 2 }}>{a.t}</div>
                      <div style={{ fontSize: 12, color: 'var(--neutral-600)', lineHeight: 1.4 }}>{a.d}</div>
                    </div>
                  </div>
                  <button style={{ marginTop: 10, width: '100%', textAlign: 'center', padding: '6px 0', background: 'white', borderRadius: 8, fontSize: 12, fontWeight: 600, color: alertBtn[a.tone], border: '1px solid var(--neutral-200)' }}>
                    {a.action} →
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Table RDV + Performance équipe */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16 }}>

          {/* Table RDV */}
          <Card padding={0}>
            <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--neutral-100)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>RDV d'aujourd'hui</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                  {loading ? '—' : `${data?.appointments.length ?? 0} rendez-vous`}
                </div>
              </div>
              <button onClick={() => navigate('/agenda')} style={{ fontSize: 12.5, color: 'var(--primary-700)', fontWeight: 600 }}>
                Voir l'agenda complet →
              </button>
            </div>

            {/* En-tête colonnes */}
            <div style={{ display: 'grid', gridTemplateColumns: '60px 1.5fr 2fr 1.2fr 110px 36px', padding: '10px 24px', fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', borderBottom: '1px solid var(--neutral-100)' }}>
              <div>Heure</div><div>Patient</div><div>Motif & médecin</div><div>Type</div><div>Statut</div><div/>
            </div>

            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '60px 1.5fr 2fr 1.2fr 110px 36px', padding: '14px 24px', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--neutral-100)' }}>
                    <Skel w={40} h={14} /><Skel h={14} /><Skel h={14} /><Skel w={80} h={22} r={20} /><Skel w={90} h={22} r={20} /><div/>
                  </div>
                ))
              : data?.appointments.length === 0
                ? (
                  <div style={{ padding: '40px 24px', textAlign: 'center', color: 'var(--neutral-500)', fontSize: 13 }}>
                    <Icon name="calendar" size={32} color="var(--neutral-300)" />
                    <div style={{ marginTop: 12 }}>Aucun rendez-vous aujourd'hui</div>
                  </div>
                )
                : data?.appointments.map((r, i) => {
                    const patientName = `${r.patient.user.firstName} ${r.patient.user.lastName}`;
                    const doctorName  = `Dr. ${r.doctor.user.lastName}`;
                    const age         = calcAge(r.patient.dateOfBirth);
                    const isTele      = r.type === 'teleconsultation';
                    return (
                      <div
                        key={r._id}
                        style={{ display: 'grid', gridTemplateColumns: '60px 1.5fr 2fr 1.2fr 110px 36px', padding: '14px 24px', alignItems: 'center', fontSize: 13, borderBottom: i < (data.appointments.length - 1) ? '1px solid var(--neutral-100)' : 'none' }}
                      >
                        <div style={{ fontWeight: 700, color: 'var(--primary-700)', fontFamily: 'var(--font-mono)' }}>{r.startTime}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Avatar name={patientName} size={32} />
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{patientName}</div>
                            {age > 0 && <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{age} ans</div>}
                          </div>
                        </div>
                        <div>
                          <div style={{ color: 'var(--neutral-800)' }}>{r.motif}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{doctorName}</div>
                        </div>
                        <div>
                          <Badge tone={isTele ? 'teal' : 'primary'} size="sm" icon={isTele ? 'video' : 'building'}>
                            {isTele ? 'Téléconsult.' : 'Présentiel'}
                          </Badge>
                        </div>
                        <div><RdvStatus status={r.status} /></div>
                        <button style={{ color: 'var(--neutral-400)' }}><Icon name="more-h" size={16} /></button>
                      </div>
                    );
                  })
            }
          </Card>

          {/* Performance équipe */}
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Performance équipe</h3>
              <button style={{ color: 'var(--neutral-400)' }}><Icon name="more-h" size={16} /></button>
            </div>

            {loading || !teamPerf
              ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <Skel h={120} r={60} w={120} />
                  <Skel h={12} /><Skel h={12} /><Skel h={12} />
                </div>
              )
              : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 20 }}>
                    <Donut
                      size={120}
                      thickness={14}
                      centerValue={`${teamPerf.occupPct}%`}
                      centerLabel="Occupation"
                      data={[
                        { value: teamPerf.occupPct,        color: 'var(--primary-700)' },
                        { value: 100 - teamPerf.occupPct,  color: 'var(--neutral-100)' },
                      ]}
                    />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>ACTIFS</div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{teamPerf.busyCount} méd.</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>SANS RDV</div>
                        <div style={{ fontSize: 18, fontWeight: 700 }}>{teamPerf.freeCount} méd.</div>
                      </div>
                    </div>
                  </div>

                  {teamPerf.topDoctors.length > 0 && (
                    <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 16 }}>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 12, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Top consultants</div>
                      {teamPerf.topDoctors.map((d, i) => (
                        <div key={i} style={{ marginBottom: 12 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <Avatar name={d.name} size={22} />
                              <span style={{ fontSize: 12.5, fontWeight: 600 }}>{d.name}</span>
                              <span style={{ fontSize: 11, color: 'var(--neutral-500)' }}>· {d.spec}</span>
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 700 }}>
                              {d.count}<span style={{ color: 'var(--neutral-400)', fontWeight: 500 }}>/{teamPerf.maxCount}</span>
                            </span>
                          </div>
                          <div style={{ height: 5, background: 'var(--neutral-100)', borderRadius: 3, overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${(d.count / teamPerf.maxCount) * 100}%`, background: 'var(--accent)', borderRadius: 3 }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {teamPerf.topDoctors.length === 0 && (
                    <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, paddingTop: 8 }}>
                      Aucun RDV enregistré aujourd'hui
                    </div>
                  )}
                </>
              )
            }
          </Card>
        </div>
      </div>
    </div>
  );
}
