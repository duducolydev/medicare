import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useDateFormatter } from '../context/SettingsContext';
import {
  fetchWeekAppointments, sendTeleconsultEmail, fetchJitsiToken, fetchPatientJitsiUrl,
  type AgendaAppointment,
} from '../services/agenda';
import ConsultationModal from './ConsultationModal';

// ── Helpers ───────────────────────────────────────────────────────────────────

const JITSI_DOMAIN  = (import.meta.env.VITE_JITSI_DOMAIN  as string | undefined) ?? '8x8.vc';
const JAAS_APP_ID   = (import.meta.env.VITE_JAAS_APP_ID   as string | undefined) ?? '';

// JaaS : room = "{appId}/{suffix}"  |  meet.jit.si : room = "{suffix}"
const jitsiRoomSuffix = (id: string) => `MediCare360-${id.slice(-8).toUpperCase()}`;
const jitsiRoom = (id: string) =>
  JAAS_APP_ID ? `${JAAS_APP_ID}/${jitsiRoomSuffix(id)}` : jitsiRoomSuffix(id);

// JaaS : external_api.js est sous https://8x8.vc/{appId}/external_api.js
const jaasApiUrl = JAAS_APP_ID
  ? `https://${JITSI_DOMAIN}/${JAAS_APP_ID}/external_api.js`
  : `https://${JITSI_DOMAIN}/external_api.js`;

const jitsiUrl = (id: string) => `https://${JITSI_DOMAIN}/${jitsiRoom(id)}`;

function calcAge(dob?: string): number {
  if (!dob) return 0;
  return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
}

function fmtTimer(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function isoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

const STATUS_LABEL: Record<string, string> = {
  pending:   'En attente', confirmed: 'Confirmé',
  completed: 'Terminée',   cancelled: 'Annulée', 'no-show': 'Absent',
};
const STATUS_TONE: Record<string, string> = {
  pending:   'warning', confirmed: 'success',
  completed: 'neutral', cancelled: 'danger', 'no-show': 'danger',
};

// ── Carte RDV téléconsultation ────────────────────────────────────────────────

function TeleconsultCard({
  appt, onStart, onSendLink, showDate = false,
}: {
  appt:       AgendaAppointment;
  onStart:    () => void;
  onSendLink: () => void;
  showDate?:  boolean;
}) {
  const { fmtDate } = useDateFormatter();
  const pat     = appt.patient;
  const doc     = appt.doctor;
  const patName = `${pat.user.firstName} ${pat.user.lastName}`;
  const drName  = `Dr. ${doc.user.firstName} ${doc.user.lastName}`;
  const age     = calcAge(pat.dateOfBirth);
  const apptTime = appt.startTime;
  const apptDateLabel = showDate ? fmtDate(appt.date) : null;
  const isActive  = ['pending', 'confirmed'].includes(appt.status);
  const isDone    = ['completed', 'cancelled', 'no-show'].includes(appt.status);

  const [copied,   setCopied]   = useState(false);
  const [sending,  setSending]  = useState(false);
  const [sendOk,   setSendOk]   = useState(false);

  const handleCopy = () => {
    fetchPatientJitsiUrl(appt._id)
      .then(({ url }) => navigator.clipboard.writeText(url))
      .catch(() => navigator.clipboard.writeText(jitsiUrl(appt._id)))
      .finally(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const handleSend = async () => {
    setSending(true);
    try {
      await onSendLink();
      setSendOk(true);
      setTimeout(() => setSendOk(false), 3000);
    } finally { setSending(false); }
  };

  return (
    <div style={{
      background: 'white', borderRadius: 16,
      border: `1.5px solid ${isActive ? 'var(--teal-200)' : 'var(--neutral-100)'}`,
      boxShadow: isActive ? '0 2px 16px rgba(13,148,136,0.08)' : '0 1px 4px rgba(0,0,0,0.04)',
      overflow: 'hidden',
    }}>
      {/* Bandeau heure */}
      <div style={{
        padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 12,
        background: isActive ? 'var(--teal-50)' : 'var(--neutral-50)',
        borderBottom: '1px solid var(--neutral-100)',
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em',
            color: isActive ? 'var(--teal-700)' : 'var(--neutral-400)',
          }}>
            {apptTime}
          </span>
          {apptDateLabel && (
            <span style={{ fontSize: 12.5, fontWeight: 600, color: isActive ? 'var(--teal-600)' : 'var(--neutral-400)' }}>
              {apptDateLabel}
            </span>
          )}
        </div>
        <div style={{ height: 24, width: 1, background: 'var(--neutral-200)' }}/>
        <Badge tone={STATUS_TONE[appt.status] as never} size="sm" dot>
          {STATUS_LABEL[appt.status]}
        </Badge>
        {isActive && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--teal-600)', fontWeight: 600 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--teal-500)', display: 'inline-block' }}/>
            Salle prête
          </div>
        )}
      </div>

      {/* Corps */}
      <div style={{ padding: '16px 20px', display: 'flex', gap: 16, alignItems: 'center' }}>
        {/* Patient */}
        <Avatar name={patName} size={48}/>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{patName}</span>
            {age > 0 && <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{age} ans</span>}
            {pat.bloodGroup && (
              <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 7px', borderRadius: 99, background: 'var(--danger-50)', color: 'var(--danger-600)' }}>
                {pat.bloodGroup}
              </span>
            )}
            {pat.isVip && <Badge tone="primary" size="xs">VIP</Badge>}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginBottom: 4 }}>
            {drName} · {doc.specialty}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic' }}>
            {appt.motif}
          </div>
          {pat.allergies && pat.allergies.length > 0 && (
            <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginTop: 5 }}>
              <Icon name="alert" size={11} color="var(--danger-500)"/>
              <span style={{ fontSize: 11, color: 'var(--danger-600)', fontWeight: 600 }}>
                Allergie : {pat.allergies.join(', ')}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end', flexShrink: 0 }}>
          {/* Lien */}
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={handleCopy} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9,
              background: copied ? 'var(--success-50)' : 'var(--neutral-50)',
              border: `1px solid ${copied ? 'var(--success-200)' : 'var(--neutral-200)'}`,
              color: copied ? 'var(--success-700)' : 'var(--neutral-600)',
              fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
            }}>
              <Icon name={copied ? 'check' : 'copy'} size={13}/>
              {copied ? 'Copié !' : 'Copier lien'}
            </button>

            <button onClick={handleSend} disabled={sending} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 9,
              background: sendOk ? 'var(--success-50)' : 'var(--neutral-50)',
              border: `1px solid ${sendOk ? 'var(--success-200)' : 'var(--neutral-200)'}`,
              color: sendOk ? 'var(--success-700)' : 'var(--neutral-600)',
              fontSize: 12.5, fontWeight: 600, cursor: sending ? 'wait' : 'pointer', opacity: sending ? 0.6 : 1,
            }}>
              <Icon name={sendOk ? 'check' : 'mail'} size={13}/>
              {sendOk ? 'Envoyé !' : sending ? 'Envoi…' : 'Email'}
            </button>
          </div>

          {/* Démarrer / terminée */}
          {isActive && (
            <Button variant="accent" size="sm" icon="video" onClick={onStart}>
              Démarrer la consultation
            </Button>
          )}
          {isDone && appt.status === 'completed' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--success-600)', fontWeight: 600 }}>
              <Icon name="check-circle" size={14} color="var(--success-500)"/>
              Consultation terminée
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Vue en appel ──────────────────────────────────────────────────────────────

function CallView({
  appt, onEnd, onSaved,
}: {
  appt:    AgendaAppointment;
  onEnd:   () => void;
  onSaved: (updated: AgendaAppointment) => void;
}) {
  const pat          = appt.patient;
  const age          = calcAge(pat.dateOfBirth);
  const patName      = `${pat.user.firstName} ${pat.user.lastName}`;
  const [elapsed, setElapsed]       = useState(0);
  const [jitsiError, setJitsiError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef       = useRef<any>(null);
  // Valeurs résolues par le serveur (évite toute dépendance sur les env vars Vite)
  const callDomainRef = useRef(JITSI_DOMAIN);
  const callRoomRef   = useRef(jitsiRoom(appt._id));

  // Chronomètre
  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Jitsi External API avec JWT JaaS — embarqué pour rester visible pendant la saisie
  useEffect(() => {
    let unmounted = false;

    const initApi = (domain: string, roomName: string, jwtToken?: string) => {
      if (unmounted || !containerRef.current || !(window as any).JitsiMeetExternalAPI) return;
      const options: Record<string, any> = {
        roomName,
        parentNode: containerRef.current,
        configOverwrite: {
          prejoinPageEnabled:  false,
          startWithAudioMuted: false,
          startWithVideoMuted: false,
          disableDeepLinking:  true,
          enableWelcomePage:   false,
          lobbyModeEnabled:    false,
        },
        interfaceConfigOverwrite: {
          SHOW_JITSI_WATERMARK:      false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          TOOLBAR_BUTTONS: ['microphone','camera','desktop','fullscreen','fodeviceselection','chat','tileview','hangup'],
        },
      };
      if (jwtToken) options.jwt = jwtToken;
      apiRef.current = new (window as any).JitsiMeetExternalAPI(domain, options);
      apiRef.current.addEventListener('readyToClose', onEnd);
    };

    const loadScript = (src: string, onLoad: () => void) => {
      const SCRIPT_ID = 'jitsi-external-api';
      const existing  = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (existing && existing.src === src && (window as any).JitsiMeetExternalAPI) {
        onLoad(); return;
      }
      if (existing) { existing.remove(); delete (window as any).JitsiMeetExternalAPI; }
      const script    = document.createElement('script');
      script.id       = SCRIPT_ID;
      script.src      = src;
      script.async    = true;
      script.onload   = onLoad;
      script.onerror  = () => console.error('[Jitsi] Échec chargement SDK :', src);
      document.head.appendChild(script);
    };

    // Utilise room + domain renvoyés par le serveur — indépendant de VITE_JAAS_APP_ID
    fetchJitsiToken(appt._id)
      .then(({ token, room, domain }) => {
        callDomainRef.current = domain;
        callRoomRef.current   = room;
        const appId     = room.split('/')[0] ?? '';
        const scriptSrc = appId
          ? `https://${domain}/${appId}/external_api.js`
          : `https://${domain}/external_api.js`;
        loadScript(scriptSrc, () => initApi(domain, room, token));
      })
      .catch(err => {
        console.warn('[Jitsi] JWT introuvable :', err);
        if (unmounted) return;
        if (JAAS_APP_ID) {
          // JaaS configuré mais JWT non disponible — tenter sans auth (mode dégradé)
          loadScript(jaasApiUrl, () => initApi(JITSI_DOMAIN, jitsiRoom(appt._id)));
        } else if (JITSI_DOMAIN !== '8x8.vc') {
          // Domaine Jitsi auto-hébergé configuré — tenter sans JWT
          loadScript(`https://${JITSI_DOMAIN}/external_api.js`, () => initApi(JITSI_DOMAIN, jitsiRoomSuffix(appt._id)));
        } else {
          // Aucune configuration Jitsi valide — afficher un message clair
          setJitsiError('La téléconsultation vidéo n\'est pas configurée. Configurez VITE_JAAS_APP_ID ou VITE_JITSI_DOMAIN dans votre fichier .env et redémarrez le serveur.');
        }
      });

    return () => {
      unmounted = true;
      apiRef.current?.dispose();
      apiRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ display: 'flex', height: '100%', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Topbar appel */}
      <div style={{ height: 52, background: '#0B1742', display: 'flex', alignItems: 'center', gap: 16, padding: '0 24px', flexShrink: 0 }}>
        <button onClick={onEnd} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 9, background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.7)', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
          <Icon name="arrow-left" size={14} color="rgba(255,255,255,0.7)"/>
          Terminer sans compte-rendu
        </button>
        <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.15)' }}/>
        <div style={{ color: 'white', fontWeight: 700, fontSize: 14 }}>{patName}</div>
        <Badge tone="teal" size="sm" dot>En consultation</Badge>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => window.open(`https://${callDomainRef.current}/${callRoomRef.current}`, '_blank')}
            title="Ouvrir la vidéo en plein écran dans un nouvel onglet"
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.12)', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}
          >
            <Icon name="maximize" size={13} color="rgba(255,255,255,0.7)"/>
            Plein écran
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.08)', padding: '5px 14px', borderRadius: 99 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }}/>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'white', fontWeight: 700 }}>{fmtTimer(elapsed)}</span>
          </div>
        </div>
      </div>

      {/* Corps — vidéo Jitsi + formulaire */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

        {/* Container Jitsi External API */}
        {jitsiError ? (
          <div style={{ flex: 1, background: '#0d0d0d', minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 48px' }}>
            <div style={{ textAlign: 'center', maxWidth: 480 }}>
              <div style={{ width: 64, height: 64, borderRadius: 16, background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                <Icon name="video-off" size={28} color="#f87171"/>
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 700, color: 'white' }}>Vidéo non disponible</h3>
              <p style={{ margin: '0 0 20px', fontSize: 13, color: 'rgba(255,255,255,0.55)', lineHeight: 1.65 }}>{jitsiError}</p>
              <button
                onClick={() => window.open(`https://${callDomainRef.current}/${callRoomRef.current}`, '_blank')}
                style={{ padding: '8px 18px', borderRadius: 8, background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.8)', border: '1px solid rgba(255,255,255,0.15)', cursor: 'pointer', fontSize: 13 }}
              >
                Ouvrir dans un nouvel onglet
              </button>
            </div>
          </div>
        ) : (
          <div ref={containerRef} style={{ flex: 1, background: '#0d0d0d', minWidth: 0 }} />
        )}

        {/* Panneau droit — résumé patient + formulaire inline */}
        <div style={{ width: 400, borderLeft: '1px solid var(--neutral-100)', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0, background: 'white' }}>

          {/* Résumé patient compact */}
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)', flexShrink: 0 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: pat.allergies?.length || pat.chronicConditions?.length ? 8 : 0 }}>
              <Avatar name={patName} size={36}/>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{patName}</div>
                <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>
                  {age > 0 ? `${age} ans` : '—'}
                  {pat.gender === 'M' ? ' · Homme' : pat.gender === 'F' ? ' · Femme' : ''}
                  {pat.bloodGroup ? ` · ` : ''}
                  {pat.bloodGroup && <span style={{ fontWeight: 700, color: 'var(--danger-600)' }}>{pat.bloodGroup}</span>}
                </div>
              </div>
            </div>
            {pat.allergies && pat.allergies.length > 0 && (
              <div style={{ display: 'flex', gap: 5, alignItems: 'center', fontSize: 11, color: 'var(--danger-700)', fontWeight: 600 }}>
                <Icon name="alert" size={11} color="var(--danger-600)"/>
                Allergie : {pat.allergies.join(', ')}
              </div>
            )}
            {pat.chronicConditions && pat.chronicConditions.length > 0 && (
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                {pat.chronicConditions.map(c => (
                  <span key={c} style={{ fontSize: 10.5, padding: '1px 7px', borderRadius: 99, background: 'var(--warning-100)', color: 'var(--warning-800)', fontWeight: 600 }}>{c}</span>
                ))}
              </div>
            )}
          </div>

          {/* Formulaire de consultation inline — scrollable */}
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <ConsultationModal
              variant="inline"
              appt={appt}
              onClose={onEnd}
              onSaved={onSaved}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

type PageMode = 'list' | 'call';
type StatusFilter = 'all' | 'upcoming' | 'done';

export default function Teleconsult() {
  const { fmtDate } = useDateFormatter();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const autoApptId     = searchParams.get('appt');
  const autoStartedRef = useRef(false);

  const [mode,         setMode]         = useState<PageMode>('list');
  const [appointments, setAppointments] = useState<AgendaAppointment[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [activeAppt,   setActiveAppt]   = useState<AgendaAppointment | null>(null);
  const [filter,       setFilter]       = useState<StatusFilter>('upcoming');
  const [dayOffset,    setDayOffset]    = useState(0);

  const targetDate = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + dayOffset); return d;
  }, [dayOffset]);

  const load = useCallback(() => {
    setLoading(true);
    const isDoctor = user?.role === 'doctor';
    let dateFrom: string;
    let dateTo:   string;
    if (filter === 'upcoming') {
      // Toutes les téléconsultations à venir sur les 30 prochains jours
      const from = new Date();
      const to   = new Date(); to.setDate(to.getDate() + 30);
      dateFrom = isoDate(from);
      dateTo   = isoDate(to);
    } else {
      dateFrom = dateTo = isoDate(targetDate);
    }
    fetchWeekAppointments(dateFrom, dateTo, isDoctor)
      .then(all => setAppointments(all.filter(a => a.type === 'teleconsultation')))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [targetDate, filter, user?.role]);

  useEffect(() => { load(); }, [load]);

  // Auto-démarrage si arrivé depuis l'Agenda (?appt=xxx)
  useEffect(() => {
    if (!loading && autoApptId && !autoStartedRef.current && appointments.length > 0) {
      const target = appointments.find(a => a._id === autoApptId);
      if (target && ['pending', 'confirmed'].includes(target.status)) {
        autoStartedRef.current = true;
        setActiveAppt(target);
        setMode('call');
      }
    }
  }, [loading, appointments, autoApptId]);

  const filtered = useMemo(() => appointments.filter(a => {
    if (filter === 'upcoming') return ['pending', 'confirmed'].includes(a.status);
    if (filter === 'done')     return ['completed', 'cancelled', 'no-show'].includes(a.status);
    return true;
  }), [appointments, filter]);

  const stats = useMemo(() => ({
    total:     appointments.length,
    upcoming:  appointments.filter(a => ['pending', 'confirmed'].includes(a.status)).length,
    done:      appointments.filter(a => a.status === 'completed').length,
    cancelled: appointments.filter(a => ['cancelled', 'no-show'].includes(a.status)).length,
  }), [appointments]);

  const handleStart = (appt: AgendaAppointment) => {
    setActiveAppt(appt);
    setMode('call');
  };

  // Quitte l'appel (sans sauvegarder)
  const handleEndCall = () => {
    setMode('list');
    setActiveAppt(null);
  };

  // Formulaire sauvegardé (dans le panneau inline) — met à jour la liste
  // L'appel se ferme quand le médecin clique "Fermer" sur l'écran de succès → onClose = handleEndCall
  const handleSaved = (updated: AgendaAppointment) => {
    setAppointments(prev => prev.map(a => a._id === updated._id ? updated : a));
  };

  const handleSendLink = async (appt: AgendaAppointment) => {
    await sendTeleconsultEmail(appt._id);
  };

  const dayLabel = dayOffset === 0 ? "Aujourd'hui" : dayOffset === 1 ? 'Demain' : dayOffset === -1 ? 'Hier' : fmtDate(targetDate);

  // ── Mode appel ──
  if (mode === 'call' && activeAppt) {
    return (
      <div style={{ height: '100%', overflow: 'hidden' }}>
        <CallView
          appt={activeAppt}
          onEnd={handleEndCall}
          onSaved={handleSaved}
        />
      </div>
    );
  }

  // ── Mode liste ──
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* Stats bar */}
      <div style={{ padding: '24px 32px 0', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, flexShrink: 0 }}>
        {[
          { icon: 'video',        label: 'Total',           value: stats.total,     bg: 'var(--teal-50)',     color: 'var(--teal-700)'     },
          { icon: 'clock',        label: 'En attente',      value: stats.upcoming,  bg: 'var(--warning-50)', color: 'var(--warning-700)'  },
          { icon: 'check-circle', label: 'Terminées',       value: stats.done,      bg: 'var(--success-50)', color: 'var(--success-700)'  },
          { icon: 'x-circle',     label: 'Annulées/Absent', value: stats.cancelled, bg: 'var(--danger-50)',  color: 'var(--danger-700)'   },
        ].map(s => (
          <Card key={s.label} padding={16} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 40, height: 40, borderRadius: 11, background: s.bg, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={s.icon} size={18}/>
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{loading ? '—' : s.value}</div>
              <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 1 }}>{s.label}</div>
            </div>
          </Card>
        ))}
      </div>

      {/* Navigation date + filtres */}
      <div style={{ padding: '16px 32px', display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>

        {/* Navigation jour — masquée en mode "à venir" (plage 30j) */}
        <div style={{ display: filter === 'upcoming' ? 'none' : 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 11, padding: '6px 10px' }}>
          <button onClick={() => setDayOffset(d => d - 1)} style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--neutral-50)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-left" size={14}/>
          </button>
          <div style={{ minWidth: 180, textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: dayOffset === 0 ? 'var(--primary-700)' : 'var(--neutral-900)' }}>
              {dayLabel}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
              {fmtDate(targetDate)}
            </div>
          </div>
          <button onClick={() => setDayOffset(d => d + 1)} style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--neutral-50)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-right" size={14}/>
          </button>
          {dayOffset !== 0 && (
            <button onClick={() => setDayOffset(0)} style={{ marginLeft: 4, padding: '4px 10px', borderRadius: 7, background: 'var(--primary-50)', border: 'none', cursor: 'pointer', fontSize: 11.5, fontWeight: 600, color: 'var(--primary-700)' }}>
              Aujourd'hui
            </button>
          )}
        </div>

        {/* Filtre statut */}
        <div style={{ display: 'flex', background: 'var(--neutral-100)', borderRadius: 10, padding: 3, gap: 2 }}>
          {([['all','Tous'], ['upcoming','En attente'], ['done','Terminées']] as const).map(([val, lbl]) => (
            <button key={val} onClick={() => setFilter(val)}
              style={{ padding: '6px 16px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', background: filter === val ? 'white' : 'transparent', color: filter === val ? 'var(--primary-700)' : 'var(--neutral-600)', boxShadow: filter === val ? 'var(--shadow-xs)' : 'none' }}>
              {lbl}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: 'auto', fontSize: 12.5, color: 'var(--neutral-400)' }}>
          {!loading && `${filtered.length} téléconsultation${filtered.length !== 1 ? 's' : ''}`}
        </div>
      </div>

      {/* Liste */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 32px 32px' }}>
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 16 }}/>)}
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--neutral-400)' }}>
            <Icon name="video" size={44} color="var(--neutral-200)"/>
            <div style={{ marginTop: 16, fontSize: 15, fontWeight: 600 }}>Aucune téléconsultation</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>
              {filter === 'upcoming' ? 'Aucun RDV en attente pour cette journée.' : 'Aucun résultat pour ce filtre.'}
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filtered.map(a => (
              <TeleconsultCard
                key={a._id}
                appt={a}
                onStart={() => handleStart(a)}
                onSendLink={() => handleSendLink(a)}
                showDate={filter === 'upcoming'}
              />
            ))}
          </div>
        )}
      </div>

    </div>
  );
}
