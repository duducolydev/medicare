import { useState, useEffect } from 'react';
import { Badge } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';
import { fetchMyAppointments, type MyAppointment } from '../../../services/portal';
import { STATUS_LABEL, STATUS_TONE, openPatientJitsiRoom } from '../shared';

export default function TeleconsultSection() {
  const { fmtDate } = useDateFormatter();
  const { profile } = usePatientAuth();
  const [appointments, setAppointments] = useState<MyAppointment[]>([]);
  const [loading,      setLoading]      = useState(true);

  useEffect(() => {
    if (!profile?._id) return;
    fetchMyAppointments(profile._id)
      .then(all => setAppointments(all.filter(a => a.type === 'teleconsultation')))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const upcoming = appointments.filter(a => ['pending', 'confirmed'].includes(a.status));
  const past     = appointments.filter(a => ['completed', 'cancelled', 'no-show'].includes(a.status));

  const handleJoin = (appt: MyAppointment) => {
    openPatientJitsiRoom(appt._id);
  };

  return (
    <div style={{ padding: '28px 32px 40px', maxWidth: 760 }}>

      {/* En-tête */}
      <div style={{ marginBottom: 28, padding: '20px 24px', background: 'linear-gradient(135deg, #0D9488, #0891B2)', borderRadius: 16, color: 'white', display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 52, height: 52, borderRadius: 14, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="video" size={24} color="white"/>
        </div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, marginBottom: 4 }}>Téléconsultations</div>
          <div style={{ fontSize: 13, opacity: 0.85 }}>
            Rejoignez votre consultation vidéo · Caméra et microphone requis
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[1,2].map(i => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 14 }}/>)}
        </div>
      ) : appointments.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
          <Icon name="video" size={40} color="var(--neutral-200)"/>
          <div style={{ marginTop: 14, fontSize: 14, fontWeight: 600 }}>Aucune téléconsultation</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Vos RDV vidéo apparaîtront ici.</div>
        </div>
      ) : (
        <>
          {/* À venir */}
          {upcoming.length > 0 && (
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 12 }}>
                À VENIR — {upcoming.length}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {upcoming.map(a => {
                  const drName  = `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
                  const dateStr = fmtDate(a.date);
                  return (
                    <div key={a._id} style={{ background: 'white', borderRadius: 14, border: '1.5px solid var(--teal-200)', overflow: 'hidden', boxShadow: '0 2px 12px rgba(13,148,136,0.08)' }}>
                      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ width: 46, height: 46, borderRadius: 12, background: 'var(--teal-50)', color: 'var(--teal-600)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Icon name="video" size={20}/>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 2 }}>{drName}</div>
                          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                            {a.doctor.specialty} · {a.motif}
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--neutral-600)' }}>
                              <Icon name="calendar" size={11} color="var(--teal-600)"/>{dateStr}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--neutral-600)' }}>
                              <Icon name="clock" size={11} color="var(--teal-600)"/>{a.startTime}
                            </div>
                            <Badge tone="warning" size="xs" dot>{STATUS_LABEL[a.status]}</Badge>
                          </div>
                        </div>
                        <button onClick={() => handleJoin(a)} style={{
                          display: 'flex', alignItems: 'center', gap: 8, padding: '11px 18px',
                          borderRadius: 11, background: 'linear-gradient(135deg, #0D9488, #0891B2)',
                          color: 'white', border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 700, flexShrink: 0,
                        }}>
                          <Icon name="video" size={15} color="white"/>
                          Rejoindre
                        </button>
                      </div>
                      <div style={{ padding: '10px 18px', background: 'var(--teal-50)', borderTop: '1px solid var(--teal-100)', fontSize: 12, color: 'var(--teal-700)', display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Icon name="info" size={12} color="var(--teal-600)"/>
                        Autorisez l'accès à votre caméra et microphone lors du premier lancement.
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Passées */}
          {past.length > 0 && (
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 12 }}>
                HISTORIQUE
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {past.map(a => {
                  const drName  = `Dr. ${a.doctor.user.firstName} ${a.doctor.user.lastName}`;
                  const dateStr = fmtDate(a.date);
                  return (
                    <div key={a._id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)' }}>
                      <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', color: 'var(--neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon name="video" size={18}/>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>{drName}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{dateStr} · {a.startTime} · {a.motif}</div>
                      </div>
                      <Badge tone={STATUS_TONE[a.status] as never} size="sm">{STATUS_LABEL[a.status]}</Badge>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Mes analyses ─────────────────────────────────────────────────────────────
