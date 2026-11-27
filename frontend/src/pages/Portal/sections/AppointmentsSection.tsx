import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';
import { fetchMyAppointments, type MyAppointment } from '../../../services/portal';
import { STATUS_LABEL, STATUS_TONE } from '../shared';

type StatusToast = { id: number; message: string; tone: string };

const STEPPER_STEPS = [
  { key: 'pending',   label: 'En attente' },
  { key: 'confirmed', label: 'Confirmé'   },
  { key: 'completed', label: 'Terminé'    },
];

function StatusStepper({ status }: { status: string }) {
  if (status === 'cancelled' || status === 'no-show') {
    const isCancelled = status === 'cancelled';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', background: isCancelled ? 'var(--danger-50)' : 'var(--neutral-100)', color: isCancelled ? 'var(--danger-600)' : 'var(--neutral-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="x" size={14}/>
        </div>
        <span style={{ fontSize: 12, fontWeight: 600, color: isCancelled ? 'var(--danger-600)' : 'var(--neutral-500)' }}>
          {isCancelled ? 'Annulé' : 'Absent'}
        </span>
      </div>
    );
  }

  const reachedIdx = STEPPER_STEPS.findIndex(s => s.key === status);

  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      {STEPPER_STEPS.map((step, i) => {
        const reached = i <= reachedIdx;
        const active  = i === reachedIdx;
        return (
          <React.Fragment key={step.key}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{
                width: active ? 28 : 22, height: active ? 28 : 22, borderRadius: '50%', flexShrink: 0,
                background: reached ? (active ? 'var(--primary-700)' : 'var(--primary-100)') : 'white',
                border: `2px solid ${reached ? 'var(--primary-700)' : 'var(--neutral-200)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.3s',
              }}>
                {reached && <Icon name="check" size={active ? 13 : 10} color={active ? 'white' : 'var(--primary-700)'}/>}
              </div>
              <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: reached ? 'var(--primary-700)' : 'var(--neutral-400)', whiteSpace: 'nowrap' }}>
                {step.label}
              </span>
            </div>
            {i < STEPPER_STEPS.length - 1 && (
              <div style={{ height: 2, width: 44, margin: '0 4px', marginBottom: 14, background: i < reachedIdx ? 'var(--primary-700)' : 'var(--neutral-200)', transition: 'background 0.3s', flexShrink: 0 }}/>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default function AppointmentsSection({ onBook }: { onBook: () => void }) {
  const { fmtDate } = useDateFormatter();
  const { profile } = usePatientAuth();
  const [appointments, setAppointments] = useState<MyAppointment[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [filter,       setFilter]       = useState<'all' | 'upcoming' | 'past'>('upcoming');
  const [toasts,       setToasts]       = useState<StatusToast[]>([]);
  const esRef       = useRef<EventSource | null>(null);
  const reconnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastCount  = useRef(0);

  useEffect(() => {
    if (!profile) return;

    setLoading(true);
    fetchMyAppointments(profile._id)
      .then(setAppointments).catch(() => {})
      .finally(() => setLoading(false));

    // ── SSE ──
    // Authentification par cookie (même origine) — le backend restreint le flux au patient connecté
    const url   = `/api/v1/appointments/events?patientId=${encodeURIComponent(profile._id)}`;

    const connect = () => {
      esRef.current?.close();
      const es = new EventSource(url);
      esRef.current = es;

      es.addEventListener('appointment_status', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data) as { appointmentId: string; status: string };
          setAppointments(prev =>
            prev.map(a => a._id === data.appointmentId ? { ...a, status: data.status as MyAppointment['status'] } : a)
          );
          const id      = ++toastCount.current;
          const message = `Rendez-vous : ${STATUS_LABEL[data.status] ?? data.status}`;
          const tone    = STATUS_TONE[data.status] ?? 'neutral';
          setToasts(t => [...t, { id, message, tone }]);
          setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4500);
        } catch { /* ignore */ }
      });

      es.onerror = () => {
        es.close();
        reconnTimer.current = setTimeout(connect, 5000);
      };
    };

    connect();

    // Fallback polling toutes les 30s
    const poll = setInterval(() => {
      fetchMyAppointments(profile._id).then(setAppointments).catch(() => {});
    }, 30_000);

    return () => {
      esRef.current?.close();
      if (reconnTimer.current) clearTimeout(reconnTimer.current);
      clearInterval(poll);
    };
  }, [profile?._id]);

  const filtered = appointments.filter(a => {
    if (filter === 'upcoming') return ['pending', 'confirmed'].includes(a.status);
    if (filter === 'past')     return ['completed', 'cancelled', 'no-show'].includes(a.status);
    return true;
  });

  const toneColor = (tone: string) =>
    tone === 'success' ? 'var(--success-500)' : tone === 'warning' ? 'var(--warning-500)' : tone === 'danger' ? 'var(--danger-500)' : 'var(--primary-500)';

  return (
    <div style={{ padding: '28px 32px 40px', position: 'relative' }}>

      {/* Toasts statut */}
      <div style={{ position: 'fixed', bottom: 24, right: 24, display: 'flex', flexDirection: 'column', gap: 8, zIndex: 9999, pointerEvents: 'none' }}>
        {toasts.map(t => (
          <div key={t.id} style={{
            padding: '12px 18px', borderRadius: 12, background: 'white',
            boxShadow: '0 4px 24px rgba(0,0,0,0.13)', fontSize: 13.5, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 10, minWidth: 240,
            borderLeft: `4px solid ${toneColor(t.tone)}`,
          }}>
            <Icon name="bell" size={15} color={toneColor(t.tone)}/>
            <span>{t.message}</span>
          </div>
        ))}
      </div>

      {/* Filtres + bouton */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div style={{ display: 'flex', gap: 6, background: 'var(--neutral-100)', padding: 4, borderRadius: 10 }}>
          {([['all','Tous'],['upcoming','À venir'],['past','Passés']] as const).map(([val, lbl]) => (
            <button key={val} onClick={() => setFilter(val)}
              style={{ padding: '7px 16px', borderRadius: 7, fontSize: 13, fontWeight: 600, background: filter === val ? 'white' : 'transparent', color: filter === val ? 'var(--primary-700)' : 'var(--neutral-600)', boxShadow: filter === val ? 'var(--shadow-xs)' : 'none' }}>
              {lbl}
            </button>
          ))}
        </div>
        <Button variant="primary" size="sm" icon="plus" onClick={onBook}>Prendre un RDV</Button>
      </div>

      {loading
        ? <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 14 }}/>)}
          </div>
        : filtered.length === 0
          ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="calendar" size={40} color="var(--neutral-200)"/>
              <div style={{ marginTop: 14, fontSize: 14, fontWeight: 600 }}>Aucun rendez-vous</div>
              <div style={{ fontSize: 13, marginTop: 4, marginBottom: 20 }}>Prenez votre premier rendez-vous en ligne.</div>
              <Button variant="primary" size="sm" icon="plus" onClick={onBook}>Prendre un RDV</Button>
            </div>
          )
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filtered.map(a => {
                const drName  = `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
                const dateStr = fmtDate(a.date);
                const isTele  = a.type === 'teleconsultation';
                const isLive  = ['pending', 'confirmed'].includes(a.status);
                return (
                  <div key={a._id} style={{ background: 'white', borderRadius: 16, border: `1px solid ${isLive ? 'var(--primary-100)' : 'var(--neutral-100)'}`, overflow: 'hidden', boxShadow: isLive ? '0 2px 12px rgba(30,64,175,0.06)' : '0 1px 4px rgba(0,0,0,0.04)' }}>
                    {/* Ligne info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px 14px' }}>
                      <div style={{ width: 44, height: 44, borderRadius: 12, background: isTele ? 'var(--teal-50)' : 'var(--primary-50)', color: isTele ? 'var(--accent)' : 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon name={isTele ? 'video' : 'stethoscope'} size={20}/>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 2 }}>{drName}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{a.doctor.specialty} · {a.motif}</div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>{dateStr}</div>
                        <div style={{ fontSize: 12.5, fontFamily: 'var(--font-mono)', color: 'var(--neutral-500)' }}>{a.startTime}–{a.endTime}</div>
                      </div>
                    </div>

                    {/* Ligne stepper */}
                    <div style={{ padding: '10px 20px 14px', borderTop: '1px solid var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <StatusStepper status={a.status}/>
                      {isLive && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 99, background: 'var(--primary-50)', fontSize: 11.5, fontWeight: 600, color: 'var(--primary-700)', flexShrink: 0 }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--primary-500)', display: 'inline-block' }}/>
                          Suivi en direct
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
      }
    </div>
  );
}

// ── Section Profil ────────────────────────────────────────────────────────────
