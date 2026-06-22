import React, { useState, useEffect, useMemo } from 'react';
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
  fetchAlertCounts, fetchRecentActivity,
  calcAge, calcDelta, formatRevenue,
  type TodayStats, type DashboardAppointment, type WeeklyStat,
  type AlertCounts, type RecentConsultation, type RecentPatient,
} from '../services/dashboard';

// ── Helpers visuels ────────────────────────────────────────────────────────────

const alertBg:  Record<string, string> = {
  danger:  'var(--danger-50)',
  warning: 'var(--warning-50)',
  info:    'var(--sky-100)',
  success: 'var(--success-50)',
};
const alertBdr: Record<string, string> = {
  danger:  'var(--danger-100)',
  warning: 'var(--warning-100)',
  info:    'var(--primary-100)',
  success: 'var(--success-100)',
};
const alertFg:  Record<string, string> = {
  danger:  'var(--danger-600)',
  warning: 'var(--warning-600)',
  info:    'var(--primary-600)',
  success: 'var(--success-600)',
};
const alertBtn: Record<string, string> = {
  danger:  'var(--danger-700)',
  warning: 'var(--warning-700)',
  info:    'var(--primary-700)',
  success: 'var(--success-700)',
};

const TYPE_TONE: Record<string, 'primary' | 'teal' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  consultation:     'primary',
  'follow-up':      'teal',
  exam:             'neutral',
  teleconsultation: 'info',
  emergency:        'danger',
};
const TYPE_LABEL: Record<string, string> = {
  consultation:     'Consultation',
  'follow-up':      'Suivi',
  exam:             'Examen',
  teleconsultation: 'Téléconsult.',
  emergency:        'Urgence',
};

type QuickAction = { icon: string; label: string; route: string; bg: string; fg: string };

const ROLE_ACTIONS: Record<string, QuickAction[]> = {
  admin: [
    { icon: 'users',      label: 'Nouveau patient',  route: '/patients',    bg: 'var(--primary-50)',  fg: 'var(--primary-700)' },
    { icon: 'file',       label: 'Nouvelle facture', route: '/billing',     bg: 'var(--success-50)',  fg: 'var(--success-700)' },
    { icon: 'alert',      label: 'Urgences',         route: '/urgences',    bg: 'var(--danger-50)',   fg: 'var(--danger-700)'  },
    { icon: 'chart-bar',  label: 'Analytique',       route: '/analytics',   bg: '#EDE9FE',            fg: '#6D28D9'            },
    { icon: 'flask',      label: 'Laboratoire',      route: '/laboratoire', bg: 'var(--sky-100)',     fg: 'var(--sky-700)'     },
    { icon: 'pill',       label: 'Pharmacie',        route: '/pharmacy',    bg: 'var(--teal-50)',     fg: 'var(--teal-700)'    },
  ],
  doctor: [
    { icon: 'stethoscope', label: 'Consultations', route: '/consultations', bg: 'var(--primary-50)',  fg: 'var(--primary-700)' },
    { icon: 'calendar',    label: 'Mon agenda',    route: '/agenda',        bg: 'var(--success-50)',  fg: 'var(--success-700)' },
    { icon: 'users',       label: 'Mes patients',  route: '/patients',      bg: 'var(--teal-50)',     fg: 'var(--teal-700)'    },
    { icon: 'video',       label: 'Téléconsult',   route: '/teleconsult',   bg: 'var(--sky-100)',     fg: 'var(--sky-700)'     },
  ],
};
const DEFAULT_QUICK_ACTIONS: QuickAction[] = [
  { icon: 'alert',    label: 'Urgences',    route: '/urgences',    bg: 'var(--danger-50)',  fg: 'var(--danger-700)'  },
  { icon: 'users',    label: 'Patients',    route: '/patients',    bg: 'var(--primary-50)', fg: 'var(--primary-700)' },
  { icon: 'flask',    label: 'Laboratoire', route: '/laboratoire', bg: 'var(--sky-100)',    fg: 'var(--sky-700)'     },
  { icon: 'pill',     label: 'Pharmacie',   route: '/pharmacy',    bg: 'var(--teal-50)',    fg: 'var(--teal-700)'    },
  { icon: 'file',     label: 'Facturation', route: '/billing',     bg: 'var(--success-50)', fg: 'var(--success-700)' },
];

const Skel = ({ w = '100%', h = 16, r = 6 }: { w?: number | string; h?: number; r?: number }) => (
  <div className="skeleton" style={{ width: w, height: h, borderRadius: r }} />
);

// ── Hooks de données ───────────────────────────────────────────────────────────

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
      fetchWeeklyStats('7d'),
    ])
      .then(([stats, prevStats, appointments, weekly]) =>
        setData({ stats, prevStats, appointments, weekly })
      )
      .catch(() => setError('Impossible de charger les données du tableau de bord.'))
      .finally(() => setLoading(false));
  }, []);

  return { data, loading, error };
}

interface DashboardExtra {
  alertCounts:   AlertCounts | null;
  consultations: RecentConsultation[];
  patients:      RecentPatient[];
}

function useDashboardExtra() {
  const [extra, setExtra] = useState<DashboardExtra>({ alertCounts: null, consultations: [], patients: [] });

  useEffect(() => {
    fetchAlertCounts()
      .then(alertCounts => setExtra(prev => ({ ...prev, alertCounts })))
      .catch(() => {});
    fetchRecentActivity()
      .then(({ consultations, patients }) => setExtra(prev => ({ ...prev, consultations, patients })))
      .catch(() => {});
  }, []);

  return extra;
}

// ── Composant principal ────────────────────────────────────────────────────────

export default function Dashboard() {
  const { user }   = useAuth();
  const navigate   = useNavigate();
  const currency   = useCurrencySymbol();
  const [chartPeriod,  setChartPeriod]  = useState<'7d'|'30d'|'90d'>('7d');
  const [chartStats,   setChartStats]   = useState<WeeklyStat[]>([]);
  const [chartLoading, setChartLoading] = useState(false);

  const { data, loading, error } = useDashboard();
  const extra = useDashboardExtra();

  // Refetch chart data chaque fois que la période change
  useEffect(() => {
    setChartLoading(true);
    fetchWeeklyStats(chartPeriod)
      .then(setChartStats)
      .catch(() => {})
      .finally(() => setChartLoading(false));
  }, [chartPeriod]);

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

  // ── Performance équipe ──────────────────────────────────────────────────────

  const teamPerf = (() => {
    if (!data) return null;
    const appts = data.appointments;
    const byDoctor = new Map<string, { name: string; spec: string; count: number }>();
    for (const a of appts) {
      if (a.status === 'cancelled') continue;
      const id   = a.doctor._id;
      const name = `Dr. ${a.doctor.user.lastName}`;
      const spec = a.doctor.specialty;
      const prev = byDoctor.get(id);
      byDoctor.set(id, { name, spec, count: (prev?.count ?? 0) + 1 });
    }
    const topDoctors = [...byDoctor.values()].sort((a, b) => b.count - a.count).slice(0, 3);
    const maxCount    = topDoctors[0]?.count || 1;
    const totalUnique = byDoctor.size;
    const busyCount   = [...byDoctor.values()].filter(d => d.count > 0).length;
    const occupPct    = totalUnique > 0 ? Math.round((busyCount / totalUnique) * 100) : 0;
    return { topDoctors, maxCount, busyCount, freeCount: Math.max(0, totalUnique - busyCount), occupPct };
  })();

  // ── Données graphique ────────────────────────────────────────────────────────

  const chartData = (() => {
    const src = chartStats.length ? chartStats : (data?.weekly ?? []);
    if (!src.length) return null;
    const labels       = src.map(s => {
      // 30d : "18/06–24/06" → "18/06" ; 90d : "juin" → "Juin" ; 7d : "lun" → "Lu"
      if (s.label.includes('–')) return s.label.split('–')[0];
      return s.label.charAt(0).toUpperCase() + s.label.slice(1, 4);
    });
    const honored      = src.map(s => s.honored);
    const total        = src.map(s => s.total);
    const totalHonored = honored.reduce((a, b) => a + b, 0);
    const totalAll     = total.reduce((a, b) => a + b, 0);
    const rate         = totalAll > 0 ? ((totalHonored / totalAll) * 100).toFixed(1) : '—';
    return { labels, honored, total, totalHonored, totalAll, rate };
  })();

  // ── Alertes dynamiques (données réelles) ────────────────────────────────────

  const dynamicAlerts = useMemo(() => {
    type AlertTone = 'danger' | 'warning' | 'info' | 'success';
    const alerts: Array<{ tone: AlertTone; icon: string; t: string; d: string; action: string | null; route: string | null }> = [];

    if ((extra.alertCounts?.activeEmergencies ?? 0) > 0) {
      const n = extra.alertCounts!.activeEmergencies;
      alerts.push({
        tone: 'danger', icon: 'siren',
        t: `${n} urgence${n > 1 ? 's' : ''} active${n > 1 ? 's' : ''}`,
        d: `Patient${n > 1 ? 's' : ''} en attente ou en cours de prise en charge`,
        action: 'Voir les urgences', route: '/urgences',
      });
    }

    if ((data?.stats.cancelled ?? 0) > 0) {
      const n = data!.stats.cancelled;
      alerts.push({
        tone: 'warning', icon: 'x-circle',
        t: `${n} RDV annulé${n > 1 ? 's' : ''} aujourd'hui`,
        d: 'Créneaux libérés — envisager de recontacter les patients',
        action: "Voir l'agenda", route: '/agenda',
      });
    }

    if ((extra.alertCounts?.stockCritical ?? 0) > 0) {
      const n = extra.alertCounts!.stockCritical;
      alerts.push({
        tone: 'warning', icon: 'pill',
        t: `${n} médicament${n > 1 ? 's' : ''} en stock critique`,
        d: 'Stock bas ou péremption proche — approvisionnement requis',
        action: 'Voir la pharmacie', route: '/pharmacy',
      });
    }

    if ((extra.alertCounts?.pendingInvoices ?? 0) > 0) {
      const n = extra.alertCounts!.pendingInvoices;
      alerts.push({
        tone: 'info', icon: 'file',
        t: `${n} facture${n > 1 ? 's' : ''} en attente`,
        d: 'Brouillons à finaliser ou factures envoyées non réglées',
        action: 'Voir la facturation', route: '/billing',
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        tone: 'success', icon: 'check-circle',
        t: 'Tout est sous contrôle',
        d: 'Aucune alerte active · Bonne journée !',
        action: null, route: null,
      });
    }

    return alerts;
  }, [data, extra]);

  const quickActions = ROLE_ACTIONS[user?.role ?? ''] ?? DEFAULT_QUICK_ACTIONS;

  // ── Rendu ─────────────────────────────────────────────────────────────────────

  return (
    <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)' }}>
      <Topbar title={`Bienvenue, ${user?.firstName ?? ''} 👋`} subtitle={formatTopbarDate()} />

      <div style={{ padding: '24px 32px 40px' }}>

        {error && (
          <div style={{ marginBottom: 20, padding: '14px 18px', borderRadius: 12, background: 'var(--danger-50)', border: '1px solid var(--danger-100)', color: 'var(--danger-700)', fontSize: 13.5, display: 'flex', gap: 10, alignItems: 'center' }}>
            <Icon name="alert" size={16} color="currentColor" />
            {error}
          </div>
        )}

        {/* Accès rapides */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Accès rapides</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {quickActions.map(a => (
              <button
                key={a.route}
                onClick={() => navigate(a.route)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 10, background: a.bg, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: a.fg }}
              >
                <Icon name={a.icon} size={15} color={a.fg} />
                {a.label}
              </button>
            ))}
          </div>
        </div>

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
                <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Fréquentation</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>
                  RDV honorés vs prévus · {chartPeriod === '7d' ? '7 derniers jours' : chartPeriod === '30d' ? '30 derniers jours (par semaine)' : '3 derniers mois'}
                </div>
              </div>
              <Tabs variant="pills" tabs={[{ value: '7d', label: '7j' }, { value: '30d', label: '30j' }, { value: '90d', label: '90j' }]} value={chartPeriod} onChange={(v) => setChartPeriod(v as '7d'|'30d'|'90d')}/>
            </div>
            {loading || chartLoading || !chartData
              ? <Skel h={220} r={8} />
              : (
                <>
                  <LineChart data={[chartData.honored, chartData.total]} labels={chartData.labels} height={220} />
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
              {(extra.alertCounts?.activeEmergencies ?? 0) > 0 && (
                <Badge tone="danger" size="sm">{extra.alertCounts!.activeEmergencies} urgence{extra.alertCounts!.activeEmergencies > 1 ? 's' : ''}</Badge>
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
                  {a.action && (
                    <button
                      onClick={() => a.route && navigate(a.route)}
                      style={{ marginTop: 10, width: '100%', textAlign: 'center', padding: '6px 0', background: 'white', borderRadius: 8, fontSize: 12, fontWeight: 600, color: alertBtn[a.tone], border: '1px solid var(--neutral-200)', cursor: 'pointer' }}
                    >
                      {a.action} →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Table RDV + Performance équipe */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, marginBottom: 24 }}>

          <Card padding={0}>
            <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--neutral-100)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>RDV d'aujourd'hui</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                  {loading ? '—' : `${data?.appointments.length ?? 0} rendez-vous`}
                </div>
              </div>
              <button onClick={() => navigate('/agenda')} style={{ fontSize: 12.5, color: 'var(--primary-700)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>
                Voir l'agenda complet →
              </button>
            </div>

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
                        <button style={{ color: 'var(--neutral-400)', background: 'none', border: 'none', cursor: 'pointer' }}>
                          <Icon name="more-h" size={16} />
                        </button>
                      </div>
                    );
                  })
            }
          </Card>

          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Performance équipe</h3>
              <button style={{ color: 'var(--neutral-400)', background: 'none', border: 'none', cursor: 'pointer' }}>
                <Icon name="more-h" size={16} />
              </button>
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
                        { value: teamPerf.occupPct,       color: 'var(--primary-700)' },
                        { value: 100 - teamPerf.occupPct, color: 'var(--neutral-100)' },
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

        {/* Activité récente */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          <Card padding={0}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Dernières consultations</h3>
              <button onClick={() => navigate('/consultations')} style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>Voir tout →</button>
            </div>
            {extra.consultations.length === 0
              ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>
                  <Icon name="stethoscope" size={28} color="var(--neutral-300)" />
                  <div style={{ marginTop: 8 }}>Aucune consultation récente</div>
                </div>
              )
              : extra.consultations.map((c, i) => {
                  const patName = `${c.patient.user.firstName} ${c.patient.user.lastName}`;
                  const drName  = `Dr. ${c.doctor.user.lastName}`;
                  const label   = new Date(c.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
                  return (
                    <div key={c._id} style={{ padding: '12px 20px', borderBottom: i < extra.consultations.length - 1 ? '1px solid var(--neutral-100)' : 'none', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <Avatar name={patName} size={32} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{patName}</div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{drName} · {c.doctor.specialty}</div>
                        {c.diagnosis && (
                          <div style={{ fontSize: 11, color: 'var(--neutral-600)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.diagnosis}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                        <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{label}</span>
                        <Badge tone={TYPE_TONE[c.type] ?? 'neutral'} size="sm">{TYPE_LABEL[c.type] ?? c.type}</Badge>
                      </div>
                    </div>
                  );
                })
            }
          </Card>

          <Card padding={0}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Nouveaux patients</h3>
              <button onClick={() => navigate('/patients')} style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>Voir tout →</button>
            </div>
            {extra.patients.length === 0
              ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>
                  <Icon name="users" size={28} color="var(--neutral-300)" />
                  <div style={{ marginTop: 8 }}>Aucun nouveau patient récent</div>
                </div>
              )
              : extra.patients.map((p, i) => {
                  const name  = `${p.user.firstName} ${p.user.lastName}`;
                  const since = new Date(p.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
                  return (
                    <div key={p._id} style={{ padding: '12px 20px', borderBottom: i < extra.patients.length - 1 ? '1px solid var(--neutral-100)' : 'none', display: 'flex', gap: 12, alignItems: 'center' }}>
                      <Avatar name={name} size={32} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--neutral-900)' }}>{name}</div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Inscrit le {since}</div>
                      </div>
                      <Badge tone={p.gender === 'female' ? 'teal' : p.gender === 'male' ? 'primary' : 'neutral'} size="sm">
                        {p.gender === 'female' ? 'Femme' : p.gender === 'male' ? 'Homme' : '—'}
                      </Badge>
                    </div>
                  );
                })
            }
          </Card>

        </div>
      </div>
    </div>
  );
}
