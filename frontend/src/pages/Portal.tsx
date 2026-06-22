import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useSettings } from '../context/SettingsContext';
import { PatientAuthProvider, usePatientAuth } from '../context/PatientAuthContext';
import { useAuth } from '../context/AuthContext';
import { calcAge } from '../services/dashboard';
import {
  fetchPortalDepartments, fetchPortalDoctors,
  generateSlots, getNextAvailableLabel, getNextWorkdays,
  formatDateLabel, formatDateShort, createPatientAppointment,
  fetchMyAppointments,
  type PortalDepartment, type PortalDoctor,
  type BookingPayload, type MyAppointment,
} from '../services/portal';
import { getPatientDocuments, downloadDocumentFile } from '../services/patients';
import { getConsultations, type Consultation } from '../services/consultations';
import { getPatientLabHistory, type LabRequest as LabReqPortal } from '../services/laboratory';
import { getPatientDispensings, type Dispensing as DispensingPortal } from '../services/pharmacy';
import { getPatientImagingHistory, type ImagingRequest as ImagingReqPortal } from '../services/imaging';
import { getPatientInvoices, downloadInvoicePdf, type Invoice as InvoicePortal } from '../services/billing';
import { api } from '../services/api';
import type { PatientDocument } from '../types';

type Section = 'home' | 'booking' | 'appointments' | 'profile' | 'teleconsult' | 'documents' | 'consultations' | 'analyses' | 'imagerie' | 'traitements' | 'factures';

const HERO_PHOTO = 'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=900&q=85';
const DAY_MAP: Record<number, string> = { 0:'sunday',1:'monday',2:'tuesday',3:'wednesday',4:'thursday',5:'friday',6:'saturday' };

const STATUS_LABEL: Record<string, string> = { pending:'En attente', confirmed:'Confirmé', completed:'Terminé', cancelled:'Annulé', 'no-show':'Absent' };
const STATUS_TONE:  Record<string, string> = { pending:'warning',    confirmed:'success',  completed:'neutral',  cancelled:'danger',  'no-show':'danger' };

const JITSI_DOMAIN = (import.meta.env.VITE_JITSI_DOMAIN as string | undefined) ?? 'meet.jit.si';
const jitsiUrl = (apptId: string) => `https://${JITSI_DOMAIN}/MediCare360-${apptId.slice(-8).toUpperCase()}`;

async function openPatientJitsiRoom(apptId: string): Promise<void> {
  try {
    const r = await api.get(`/appointments/${apptId}/patient-jitsi-token`);
    window.open(r.data.url as string, '_blank', 'noopener,noreferrer');
  } catch {
    window.open(jitsiUrl(apptId), '_blank', 'noopener,noreferrer');
  }
}

function daysUntilLabel(dateStr: string): string {
  const diff = new Date(new Date(dateStr).setHours(0,0,0,0)).getTime()
             - new Date(new Date().setHours(0,0,0,0)).getTime();
  const d = Math.round(diff / 86_400_000);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return 'Demain';
  if (d < 0)   return `Il y a ${Math.abs(d)}j`;
  return `Dans ${d} jours`;
}

const DOC_ICON: Record<string, string> = {
  ordonnance: 'pill', analyse: 'flask', 'compte-rendu': 'file',
  prescription: 'clipboard', imagerie: 'file', certificat: 'award',
  rapport: 'file', autre: 'file',
};

// ── Page de connexion ─────────────────────────────────────────────────────────

// ── Sidebar patient ───────────────────────────────────────────────────────────

const NAV: { id: Section; label: string; icon: string }[] = [
  { id: 'home',          label: 'Accueil',             icon: 'home'        },
  { id: 'appointments',  label: 'Mes rendez-vous',     icon: 'calendar'    },
  { id: 'consultations', label: 'Mes consultations',   icon: 'stethoscope' },
  { id: 'analyses',      label: 'Mes analyses',        icon: 'flask'       },
  { id: 'imagerie',      label: 'Mon imagerie',        icon: 'camera'      },
  { id: 'traitements',   label: 'Mes traitements',     icon: 'package'     },
  { id: 'factures',      label: 'Mes factures',        icon: 'file-text'   },
  { id: 'documents',     label: 'Mes documents',       icon: 'file'        },
  { id: 'booking',       label: 'Prendre un RDV',      icon: 'plus'        },
  { id: 'teleconsult',   label: 'Téléconsultation',    icon: 'video'       },
  { id: 'profile',       label: 'Mon profil',           icon: 'user'        },
];

function PatientSidebar({ active, onNavigate }: { active: Section; onNavigate: (s: Section) => void }) {
  const { settings }                   = useSettings();
  const { user, profile, logout }      = usePatientAuth();
  const name = user ? `${user.firstName} ${user.lastName}` : '';

  return (
    <aside style={{ width: 232, background: 'white', borderRight: '1px solid var(--neutral-100)', display: 'flex', flexDirection: 'column', padding: '20px 14px', flexShrink: 0 }}>
      {/* Logo */}
      <div style={{ padding: '4px 10px 24px', cursor: 'pointer' }} onClick={() => onNavigate('home')}>
        {settings?.logo
          ? <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <img src={settings.logo} alt="" style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: 6 }}/>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--primary-700)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{settings.structureName}</div>
            </div>
          : <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <svg width={32} height={32} viewBox="0 0 40 40" fill="none">
                <circle cx="20" cy="20" r="18" stroke="var(--primary-700)" strokeWidth="2.5" fill="white"/>
                <path d="M16 10h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="var(--primary-700)"/>
                <circle cx="30" cy="10" r="3.5" fill="var(--accent)"/>
              </svg>
              <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--primary-700)', letterSpacing: '-0.02em' }}>{settings?.structureName ?? 'MediCare'}</div>
            </div>
        }
      </div>

      {/* Badge espace patient */}
      <div style={{ margin: '0 0 20px', padding: '8px 12px', borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name="user" size={16} color="var(--primary-700)"/>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--primary-700)' }}>Espace Patient</div>
          <div style={{ fontSize: 10.5, color: 'var(--primary-500)' }}>{settings?.address?.city ?? 'Dakar'}</div>
        </div>
      </div>

      {/* Navigation */}
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {NAV.map(it => {
          const isActive = active === it.id;
          return (
            <button key={it.id} onClick={() => onNavigate(it.id)} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10,
              background: isActive ? 'var(--primary-50)' : 'transparent',
              color: isActive ? 'var(--primary-700)' : 'var(--neutral-700)',
              fontWeight: isActive ? 600 : 500, fontSize: 13.5, textAlign: 'left',
            }}>
              <Icon name={it.icon} size={18} strokeWidth={isActive ? 2 : 1.75} color="currentColor"/>
              <span style={{ flex: 1 }}>{it.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lien accueil */}
      <a href="/" style={{
        display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10,
        color: 'var(--neutral-600)', fontSize: 13.5, textDecoration: 'none',
        marginBottom: 4, borderTop: '1px solid var(--neutral-100)', paddingTop: 10,
      }}>
        <Icon name="globe" size={18}/>
        <span>Retour à l'accueil</span>
      </a>

      {/* Carte utilisateur */}
      {user && (
        <div style={{ marginTop: 4, padding: '12px', background: 'var(--neutral-50)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name={name} size={34} status="online"/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.firstName} {user.lastName.charAt(0)}.</div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{profile?.patientId ?? 'Patient'}</div>
          </div>
          <button onClick={logout} style={{ color: 'var(--neutral-400)', padding: 4 }}>
            <Icon name="logout" size={15}/>
          </button>
        </div>
      )}
    </aside>
  );
}

// ── Topbar patient ────────────────────────────────────────────────────────────

const SECTION_LABELS: Record<Section, string> = {
  home:          'Tableau de bord',
  booking:       'Prendre un rendez-vous',
  appointments:  'Mes rendez-vous',
  consultations: 'Mes consultations',
  analyses:      'Mes analyses',
  documents:     'Mes documents',
  profile:       'Mon profil',
  teleconsult:   'Téléconsultation',
  traitements:   'Mes traitements',
  factures:      'Mes factures',
};

function PatientTopbar({ section }: { section: Section }) {
  const { user, profile } = usePatientAuth();
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  const age  = calcAge(profile?.dateOfBirth);

  return (
    <header style={{ height: 68, padding: '0 32px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 16 }}>
      <div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2 }}>
          Portail patient
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--neutral-900)' }}>
          {SECTION_LABELS[section]}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 14px', width: 260 }}>
          <Icon name="search" size={15} color="var(--neutral-400)"/>
          <input placeholder="Rechercher médecin, spécialité…" style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, flex: 1 }}/>
        </div>
        <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <Icon name="bell" size={18} color="var(--neutral-700)"/>
          <span style={{ position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: '50%', background: 'var(--danger-500)', border: '2px solid var(--neutral-50)' }}/>
        </button>
        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
            <Avatar name={name} size={32} status="online"/>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.2 }}>{name}</div>
              {age > 0 && <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{age} ans{profile?.bloodGroup ? ` · ${profile.bloodGroup}` : ''}</div>}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

// ── Section Accueil ───────────────────────────────────────────────────────────

function HomeSection({ onNavigate }: { onNavigate: (s: Section) => void }) {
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
          {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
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
                  { i: 'calendar', t: new Date(nextAppt.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) },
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
                        {new Date(doc.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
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

function BookingSection({ onBack }: { onBack: () => void }) {
  const { profile } = usePatientAuth();
  const [step, setStep] = useState(0);
  const [departments, setDepartments] = useState<PortalDepartment[]>([]);
  const [doctors,     setDoctors]     = useState<PortalDoctor[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [selectedDept, setSelectedDept] = useState<PortalDepartment | null>(null);
  const [selectedDoc,  setSelectedDoc]  = useState<PortalDoctor | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [motif,            setMotif]            = useState('');
  const [consultationType, setConsultationType] = useState<'in-person' | 'teleconsultation'>('in-person');
  const [confirmed,        setConfirmed]        = useState(false);
  const [submitting,       setSubmitting]       = useState(false);
  const [error,            setError]            = useState('');

  const workdays = useMemo(() => getNextWorkdays(7), []);

  useEffect(() => {
    fetchPortalDepartments().then(setDepartments).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedDept) return;
    setLoading(true); setDoctors([]);
    fetchPortalDoctors(selectedDept._id).then(setDoctors).catch(() => {}).finally(() => setLoading(false));
  }, [selectedDept]);

  const slots = useMemo(() => selectedDoc && selectedDate ? generateSlots(selectedDoc, selectedDate) : [], [selectedDoc, selectedDate]);

  const goBack = () => {
    if (step === 0) { onBack(); return; }
    setStep(s => s - 1); setSelectedSlot(null); setMotif(''); setConsultationType('in-person'); setError('');
    if (step === 1) { setSelectedDept(null); setDoctors([]); }
    if (step === 2) { setSelectedDoc(null); setSelectedDate(null); }
  };

  const handleConfirm = async () => {
    if (!profile || !selectedDoc || !selectedDept || !selectedDate || !selectedSlot) return;
    setSubmitting(true); setError('');
    try {
      const dayAvail = selectedDoc.availability.find(a => a.day === DAY_MAP[selectedDate.getDay()]);
      const duration = dayAvail?.slotDuration ?? 30;
      const [h, m]   = selectedSlot.split(':').map(Number);
      const endMin   = h * 60 + m + duration;
      const endTime  = `${String(Math.floor(endMin / 60)).padStart(2,'0')}:${String(endMin % 60).padStart(2,'0')}`;
      await createPatientAppointment({ patient: profile._id, doctor: selectedDoc._id, department: selectedDept._id, date: selectedDate.toISOString(), startTime: selectedSlot, endTime, motif: motif || 'Consultation', type: consultationType, fee: selectedDoc.consultationFee } as BookingPayload);
      setConfirmed(true);
    } catch { setError('Une erreur est survenue. Veuillez réessayer.'); }
    finally  { setSubmitting(false); }
  };

  const STEP_LABELS = ['Choisir une spécialité', 'Choisir un médecin', 'Choisir un créneau'];

  if (confirmed && selectedDoc && selectedDept && selectedDate && selectedSlot) {
    return (
      <div style={{ padding: '40px 32px', maxWidth: 600 }}>
        <Card padding={40} style={{ textAlign: 'center' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--success-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Icon name="check-circle" size={36} color="var(--success-600)"/>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, margin: '0 0 8px' }}>Rendez-vous confirmé !</h2>
          <p style={{ color: 'var(--neutral-500)', marginBottom: 32 }}>Votre rendez-vous a bien été enregistré dans le système.</p>
          <div style={{ background: 'var(--neutral-50)', borderRadius: 14, padding: 20, marginBottom: 28, textAlign: 'left' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
              <Avatar name={`${selectedDoc.user.firstName} ${selectedDoc.user.lastName}`} size={48}/>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>Dr. {selectedDoc.user.firstName} {selectedDoc.user.lastName}</div>
                <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>{selectedDoc.specialty}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {[{ i:'stethoscope',l:'Spécialité',v:selectedDept.name},{i:'calendar',l:'Date',v:formatDateLabel(selectedDate)},{i:'clock',l:'Heure',v:selectedSlot},{i:'video',l:'Type',v:consultationType==='teleconsultation'?'Téléconsultation':'Présentiel'},{i:'file',l:'Motif',v:motif||'Consultation'},{i:'wallet',l:'Tarif',v:`${selectedDoc.consultationFee.toLocaleString('fr-FR')} FCFA`}].map(r=>(
                <div key={r.l} style={{ display:'flex',gap:8,alignItems:'center',padding:'8px 10px',background:'white',borderRadius:8 }}>
                  <Icon name={r.i} size={13} color="var(--primary-700)"/>
                  <div><div style={{fontSize:10,color:'var(--neutral-500)',fontWeight:600}}>{r.l.toUpperCase()}</div><div style={{fontSize:12.5,fontWeight:600}}>{r.v}</div></div>
                </div>
              ))}
            </div>
          </div>
          <Badge tone="info" icon="bell" style={{ marginBottom: 24 }}>Un rappel SMS vous sera envoyé 24h avant</Badge>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Button variant="secondary" size="md" icon="calendar" onClick={() => onBack()}>Mes rendez-vous</Button>
            <Button variant="primary" size="md" icon="home" onClick={onBack}>Retour à l'accueil</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: '28px 32px', maxWidth: 960 }}>
      {/* Header étape */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button onClick={goBack} style={{ width: 38, height: 38, borderRadius: 10, background: 'white', border: '1px solid var(--neutral-200)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrow-left" size={16}/>
        </button>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', fontWeight: 600 }}>ÉTAPE {step + 1} / 3</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{STEP_LABELS[step]}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
          {[0,1,2].map(s => (
            <div key={s} style={{ height: 4, width: 60, borderRadius: 2, background: s <= step ? 'var(--accent)' : 'var(--neutral-200)', transition: 'background 0.2s' }}/>
          ))}
        </div>
      </div>

      {/* Étape 0 — Département */}
      {step === 0 && (
        loading
          ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 130, borderRadius: 14 }}/>)}
            </div>
          : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
              {departments.map(d => (
                <button key={d._id} onClick={() => { setSelectedDept(d); setStep(1); }}
                  style={{ padding: '24px 20px', borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 16, transition: 'border-color 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary-300)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--neutral-200)'}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--sky-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={d.icon} size={24} strokeWidth={1.5}/>
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{d.name}</div>
                    {d.description && <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.description}</div>}
                  </div>
                </button>
              ))}
            </div>
      )}

      {/* Étape 1 — Médecin */}
      {step === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {selectedDept && <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}><Icon name={selectedDept.icon} size={14} color="var(--primary-700)"/>{selectedDept.name}</div>}
          {loading
            ? Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 14 }}/>)
            : doctors.map(d => {
                const fullName = `${d.user.firstName} ${d.user.lastName}`;
                return (
                  <button key={d._id} onClick={() => { setSelectedDoc(d); setSelectedDate(workdays[0]); setStep(2); }}
                    style={{ padding: '18px 20px', borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16 }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary-300)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--neutral-200)'}>
                    <Avatar name={fullName} size={52}/>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 2 }}>Dr. {fullName}</div>
                      <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 6 }}>
                        {d.specialty} · {d.experience} ans d'expérience · ⭐ {d.rating.toFixed(1)}
                      </div>
                      <Badge tone="teal" size="sm" icon="clock">{getNextAvailableLabel(d)}</Badge>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary-700)' }}>{d.consultationFee.toLocaleString('fr-FR')}</div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>FCFA / consult.</div>
                    </div>
                    <Icon name="chevron-right" size={18} color="var(--neutral-300)"/>
                  </button>
                );
              })
          }
        </div>
      )}

      {/* Étape 2 — Date + Créneau */}
      {step === 2 && selectedDoc && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 24 }}>
          {/* Colonne gauche — récap + date */}
          <div>
            <Card padding={20} style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
                <Avatar name={`${selectedDoc.user.firstName} ${selectedDoc.user.lastName}`} size={48}/>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>Dr. {selectedDoc.user.firstName} {selectedDoc.user.lastName}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{selectedDoc.specialty}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-700)', marginTop: 4 }}>{selectedDoc.consultationFee.toLocaleString('fr-FR')} FCFA</div>
                </div>
              </div>
              {selectedDept && <Badge tone="primary" size="sm" icon={selectedDept.icon}>{selectedDept.name}</Badge>}
            </Card>

            <Card padding={20}>
              <div className="label-tiny" style={{ marginBottom: 14 }}>CHOISIR UNE DATE</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {workdays.map((d, i) => {
                  const { day, num } = formatDateShort(d);
                  const isSelected  = selectedDate?.getTime() === d.getTime();
                  const hasSlots    = generateSlots(selectedDoc, d).length > 0;
                  const months      = ['jan','fév','mars','avr','mai','juin','juil','août','sep','oct','nov','déc'];
                  return (
                    <button key={i} onClick={() => { setSelectedDate(d); setSelectedSlot(null); }} disabled={!hasSlots}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 10, border: `1.5px solid ${isSelected ? 'var(--primary-700)' : 'var(--neutral-200)'}`, background: isSelected ? 'var(--primary-700)' : 'white', opacity: hasSlots ? 1 : 0.4, cursor: hasSlots ? 'pointer' : 'default' }}>
                      <div style={{ width: 36, height: 36, borderRadius: 8, background: isSelected ? 'rgba(255,255,255,0.15)' : 'var(--neutral-50)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <div style={{ fontSize: 9, fontWeight: 600, color: isSelected ? 'rgba(255,255,255,0.7)' : 'var(--neutral-400)', lineHeight: 1 }}>{day.toUpperCase()}</div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: isSelected ? 'white' : 'var(--neutral-900)', lineHeight: 1 }}>{num}</div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500, color: isSelected ? 'white' : 'var(--neutral-700)' }}>
                        {day} {num} {months[d.getMonth()]}
                      </div>
                      {hasSlots && <div style={{ marginLeft: 'auto', fontSize: 11, color: isSelected ? 'rgba(255,255,255,0.7)' : 'var(--neutral-400)' }}>
                        {generateSlots(selectedDoc, d).length} créneaux
                      </div>}
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Colonne droite — créneaux + motif + confirm */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {selectedDate && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 16 }}>
                  CRÉNEAUX — {formatDateLabel(selectedDate).toUpperCase()}
                </div>
                {slots.length === 0
                  ? <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '20px 0' }}>Aucun créneau disponible ce jour</div>
                  : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {slots.map(s => (
                        <button key={s} onClick={() => setSelectedSlot(s)}
                          style={{ padding: '10px 0', borderRadius: 10, fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600, background: selectedSlot === s ? 'var(--primary-700)' : 'white', color: selectedSlot === s ? 'white' : 'var(--neutral-800)', border: `1.5px solid ${selectedSlot === s ? 'var(--primary-700)' : 'var(--neutral-200)'}`, cursor: 'pointer' }}>
                          {s}
                        </button>
                      ))}
                    </div>
                }
              </Card>
            )}

            {selectedSlot && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 12 }}>MOTIF DE CONSULTATION</div>
                <textarea value={motif} onChange={e => setMotif(e.target.value)}
                  placeholder="Décrivez brièvement votre motif de consultation…"
                  rows={3}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'none', boxSizing: 'border-box' }}
                />
              </Card>
            )}

            {selectedSlot && (
              <Card padding={24}>
                <div className="label-tiny" style={{ marginBottom: 14 }}>TYPE DE CONSULTATION</div>
                <div style={{ display: 'flex', gap: 10 }}>
                  {([
                    { value: 'in-person'       as const, icon: 'stethoscope', label: 'Présentiel',       desc: 'En cabinet médical'  },
                    { value: 'teleconsultation' as const, icon: 'video',       label: 'Téléconsultation', desc: 'Par vidéo en ligne'   },
                  ] as const).map(opt => {
                    const active = consultationType === opt.value;
                    return (
                      <button key={opt.value} onClick={() => setConsultationType(opt.value)}
                        style={{
                          flex: 1, padding: '14px 16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                          border: `2px solid ${active ? 'var(--primary-700)' : 'var(--neutral-200)'}`,
                          background: active ? 'var(--primary-50)' : 'white',
                          transition: 'border-color 0.15s, background 0.15s',
                        }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: active ? 'var(--primary-100)' : 'var(--neutral-100)' }}>
                            <Icon name={opt.icon} size={18} color={active ? 'var(--primary-700)' : 'var(--neutral-400)'}/>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: active ? 'var(--primary-700)' : 'var(--neutral-800)' }}>{opt.label}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 1 }}>{opt.desc}</div>
                          </div>
                          {active && <Icon name="check-circle" size={16} color="var(--primary-700)"/>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {error && (
              <div style={{ padding: '12px 16px', background: 'var(--danger-50)', borderRadius: 10, fontSize: 13, color: 'var(--danger-700)', display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon name="alert" size={14} color="var(--danger-600)"/>{error}
              </div>
            )}

            {selectedSlot && (
              <Button variant="accent" size="lg" fullWidth icon="check" loading={submitting} onClick={handleConfirm}>
                {submitting ? 'Réservation en cours…' : 'Confirmer le rendez-vous'}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Section Mes rendez-vous ───────────────────────────────────────────────────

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

function AppointmentsSection({ onBook }: { onBook: () => void }) {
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
    const token = localStorage.getItem('mc_token') ?? '';
    const url   = `/api/appointments/events?patientId=${encodeURIComponent(profile._id)}&token=${encodeURIComponent(token)}`;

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
                const dateStr = new Date(a.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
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

function ProfileSection() {
  const { user, profile, logout } = usePatientAuth();
  const { updateUser }            = useAuth();
  const age  = calcAge(profile?.dateOfBirth);
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  const gLbl = profile?.gender === 'M' ? 'Homme' : profile?.gender === 'F' ? 'Femme' : '—';

  // ── Tabs ──────────────────────────────────────────────────────────────────
  type PTab = 'info' | 'medical' | 'security';
  const [ptab, setPtab] = useState<PTab>('info');

  // ── Édition infos personnelles ────────────────────────────────────────────
  const [editMode, setEditMode]   = useState(false);
  const [saving,   setSaving]     = useState(false);
  const [saveErr,  setSaveErr]    = useState('');
  const [saveOk,   setSaveOk]     = useState(false);
  const [pForm, setPForm] = useState({
    firstName: user?.firstName ?? '',
    lastName:  user?.lastName  ?? '',
    phone:     user?.phone     ?? '',
    addrStreet: profile?.address?.street  ?? '',
    addrCity:   profile?.address?.city    ?? 'Dakar',
    addrRegion: profile?.address?.region  ?? '',
    emergName:  profile?.emergencyContact?.name         ?? '',
    emergPhone: profile?.emergencyContact?.phone        ?? '',
    emergRel:   profile?.emergencyContact?.relationship ?? '',
  });
  const setPF = (k: keyof typeof pForm) => (v: string) => setPForm(f => ({ ...f, [k]: v }));

  // ── Upload avatar ─────────────────────────────────────────────────────────
  const avatarRef   = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { uploadMyAvatar } = await import('../services/portal');
      const r = await uploadMyAvatar(file);
      if (user) updateUser({ ...user, avatar: r.avatar });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaveErr(''); setSaving(true); setSaveOk(false);
    try {
      const { updatePersonalInfo } = await import('../services/portal');
      await updatePersonalInfo({
        firstName: pForm.firstName, lastName: pForm.lastName, phone: pForm.phone,
        address: { street: pForm.addrStreet, city: pForm.addrCity, region: pForm.addrRegion, country: profile?.address?.country ?? 'Sénégal' },
        emergencyContact: { name: pForm.emergName, phone: pForm.emergPhone, relationship: pForm.emergRel },
      });
      if (user) updateUser({ ...user, firstName: pForm.firstName, lastName: pForm.lastName, phone: pForm.phone });
      setSaveOk(true); setEditMode(false);
      setTimeout(() => setSaveOk(false), 3000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setSaveErr(msg || 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  // ── Changement de mot de passe ────────────────────────────────────────────
  const [curPwd,  setCurPwd]  = useState('');
  const [newPwd,  setNewPwd]  = useState('');
  const [cfmPwd,  setCfmPwd]  = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdErr,    setPwdErr]    = useState('');
  const [pwdOk,     setPwdOk]     = useState(false);
  const [showCur,   setShowCur]   = useState(false);
  const [showNew2,  setShowNew2]  = useState(false);

  const handlePwdSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErr(''); setPwdSaving(true); setPwdOk(false);
    if (newPwd.length < 8) { setPwdErr('Minimum 8 caractères.'); setPwdSaving(false); return; }
    if (!/[A-Z]/.test(newPwd)) { setPwdErr('Au moins une majuscule requise.'); setPwdSaving(false); return; }
    if (!/[0-9]/.test(newPwd)) { setPwdErr('Au moins un chiffre requis.'); setPwdSaving(false); return; }
    if (newPwd !== cfmPwd) { setPwdErr('Les mots de passe ne correspondent pas.'); setPwdSaving(false); return; }
    try {
      const { changeMyPassword } = await import('../services/portal');
      const r = await changeMyPassword(newPwd, curPwd);
      localStorage.setItem('mc_token', r.token);
      updateUser(r.user);
      setCurPwd(''); setNewPwd(''); setCfmPwd('');
      setPwdOk(true);
      setTimeout(() => setPwdOk(false), 4000);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setPwdErr(msg || 'Erreur lors du changement de mot de passe.');
    } finally {
      setPwdSaving(false);
    }
  };

  const PROFILE_TABS = [
    { id: 'info',     label: 'Mes informations', icon: 'user'    },
    { id: 'medical',  label: 'Dossier médical',  icon: 'activity'},
    { id: 'security', label: 'Sécurité',         icon: 'shield'  },
  ];

  return (
    <div style={{ padding: '24px 32px 40px', maxWidth: 860 }}>
      {/* Header profil */}
      <Card padding={20} style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Avatar name={name} src={user?.avatar} size={68}/>
            <button onClick={() => avatarRef.current?.click()}
              style={{ position: 'absolute', bottom: 0, right: -2, width: 22, height: 22, borderRadius: '50%', background: 'var(--primary-600)', border: '2px solid white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {uploading ? <span style={{ fontSize: 8, color: 'white' }}>…</span> : <Icon name="plus" size={10} color="white"/>}
            </button>
            <input ref={avatarRef} type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }}/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>{name}</h2>
              {profile?.isVip && <Badge tone="primary" size="sm">VIP</Badge>}
            </div>
            <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>
              {age > 0 ? `${age} ans` : '—'} · {gLbl}
              {profile?.bloodGroup ? ` · Groupe ${profile.bloodGroup}` : ''}
              {profile?.patientId && <span style={{ fontFamily: 'var(--font-mono)', marginLeft: 10, color: 'var(--neutral-400)', fontSize: 11.5 }}>{profile.patientId}</span>}
            </div>
          </div>
          {saveOk && <Badge tone="success" size="sm" icon="check">Sauvegardé</Badge>}
          <button onClick={logout} style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)', fontWeight: 600 }}>
            Déconnexion
          </button>
        </div>
      </Card>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
        {PROFILE_TABS.map(t => (
          <button key={t.id} onClick={() => setPtab(t.id as PTab)} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '9px 16px', borderRadius: 9, border: 'none', cursor: 'pointer',
            background: ptab === t.id ? 'var(--primary-600)' : 'white',
            color: ptab === t.id ? 'white' : 'var(--neutral-600)',
            fontWeight: ptab === t.id ? 700 : 500, fontSize: 13.5,
            boxShadow: ptab === t.id ? '0 2px 8px rgba(30,64,175,0.3)' : '0 1px 2px rgba(0,0,0,0.05)',
          }}>
            <Icon name={t.icon} size={14} color={ptab === t.id ? 'white' : 'var(--neutral-500)'}/>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab : Mes informations ── */}
      {ptab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {saveErr && (
            <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, fontSize: 13, color: 'var(--danger-700)' }}>
              {saveErr}
            </div>
          )}

          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em' }}>INFORMATIONS PERSONNELLES</div>
              {!editMode
                ? <Button variant="secondary" size="xs" icon="edit" onClick={() => setEditMode(true)}>Modifier</Button>
                : <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="secondary" size="xs" onClick={() => setEditMode(false)}>Annuler</Button>
                    <Button variant="primary" size="xs" loading={saving} onClick={handleSave}>Enregistrer</Button>
                  </div>
              }
            </div>

            {!editMode
              ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
                  {[
                    { l: 'Prénom',    v: user?.firstName },
                    { l: 'Nom',      v: user?.lastName },
                    { l: 'Email',     v: user?.email },
                    { l: 'Téléphone', v: user?.phone || '—' },
                    { l: 'Ville',     v: profile?.address?.city || '—' },
                    { l: 'Adresse',   v: profile?.address?.street || '—' },
                  ].map(r => (
                    <div key={r.l} style={{ padding: '10px 0', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', paddingRight: 20 }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              )
              : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {[
                    { l: 'Prénom',    k: 'firstName' as const, ph: 'Prénom' },
                    { l: 'Nom',      k: 'lastName'  as const, ph: 'Nom' },
                    { l: 'Téléphone', k: 'phone'     as const, ph: '+221 77...' },
                    { l: 'Ville',     k: 'addrCity'  as const, ph: 'Dakar' },
                    { l: 'Adresse',   k: 'addrStreet' as const, ph: 'Rue, quartier...' },
                    { l: 'Région',    k: 'addrRegion' as const, ph: 'Région' },
                  ].map(f => (
                    <label key={f.k} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)' }}>{f.l}</span>
                      <input value={pForm[f.k]} onChange={e => setPF(f.k)(e.target.value)} placeholder={f.ph}
                        style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 9, padding: '8px 12px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit' }}
                      />
                    </label>
                  ))}
                </div>
              )
            }
          </Card>

          {/* Contact urgence */}
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em' }}>CONTACT D'URGENCE</div>
            </div>
            {!editMode
              ? (
                <div>
                  {[
                    { l: 'Nom',      v: profile?.emergencyContact?.name || '—' },
                    { l: 'Tél.',     v: profile?.emergencyContact?.phone || '—' },
                    { l: 'Relation', v: profile?.emergencyContact?.relationship || '—' },
                  ].map(r => (
                    <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--neutral-100)' }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              )
              : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                  {[
                    { l: 'Nom',      k: 'emergName'  as const },
                    { l: 'Tél.',     k: 'emergPhone' as const },
                    { l: 'Relation', k: 'emergRel'   as const },
                  ].map(f => (
                    <label key={f.k} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)' }}>{f.l}</span>
                      <input value={pForm[f.k]} onChange={e => setPF(f.k)(e.target.value)}
                        style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 9, padding: '8px 12px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit' }}
                      />
                    </label>
                  ))}
                </div>
              )
            }
          </Card>
        </div>
      )}

      {/* ── Tab : Dossier médical (lecture seule) ── */}
      {ptab === 'medical' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={20}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 16 }}>INFORMATIONS MÉDICALES</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              {profile?.bloodGroup && <Badge tone="danger" size="md" icon="activity">Groupe {profile.bloodGroup}</Badge>}
            </div>
            {profile?.allergies && profile.allergies.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>ALLERGIES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.allergies.map(a => <Badge key={a} tone="danger" size="sm" icon="alert">{a}</Badge>)}
                </div>
              </div>
            )}
            {profile?.chronicConditions && profile.chronicConditions.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>CONDITIONS CHRONIQUES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {profile.chronicConditions.map(c => <Badge key={c} tone="warning" size="sm">{c}</Badge>)}
                </div>
              </div>
            )}
            {(!profile?.allergies?.length && !profile?.chronicConditions?.length && !profile?.bloodGroup) && (
              <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucune information médicale renseignée</div>
            )}
            <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--primary-700)' }}>
              Pour modifier vos informations médicales, veuillez contacter votre médecin.
            </div>
          </Card>

          <Card padding={20}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 16 }}>ASSURANCE</div>
            {profile?.insurance?.provider
              ? (
                <>
                  {[
                    { l: 'Assureur',    v: profile.insurance.provider },
                    { l: 'N° membre',   v: profile.insurance.memberId || '—' },
                    { l: 'Couverture',  v: `${profile.insurance.coverage}%` },
                  ].map(r => (
                    <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--neutral-100)' }}>
                      <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{r.l}</span>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{r.v}</span>
                    </div>
                  ))}
                </>
              )
              : <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucune assurance renseignée</div>
            }
          </Card>
        </div>
      )}

      {/* ── Tab : Sécurité ── */}
      {ptab === 'security' && (
        <Card padding={24}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 20 }}>CHANGER LE MOT DE PASSE</div>

          {pwdOk && (
            <div style={{ padding: '10px 14px', background: 'var(--teal-50)', border: '1px solid var(--teal-200)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--teal-700)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="check" size={14} color="var(--teal-600)"/>
              Mot de passe modifié avec succès.
            </div>
          )}
          {pwdErr && (
            <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-100)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--danger-700)' }}>
              {pwdErr}
            </div>
          )}

          <form onSubmit={handlePwdSave} style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 420 }}>
            {[
              { l: 'Mot de passe actuel', v: curPwd, set: setCurPwd, show: showCur, setShow: setShowCur },
              { l: 'Nouveau mot de passe',  v: newPwd, set: setNewPwd, show: showNew2, setShow: setShowNew2 },
            ].map(f => (
              <label key={f.l} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{f.l}</span>
                <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--neutral-200)', borderRadius: 11, height: 44, padding: '0 12px', gap: 8 }}>
                  <Icon name="shield" size={15} color="var(--neutral-400)"/>
                  <input type={f.show ? 'text' : 'password'} value={f.v} onChange={e => f.set(e.target.value)} required
                    placeholder="••••••••"
                    style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                  />
                  <button type="button" onClick={() => f.setShow(s => !s)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2 }}>
                    <Icon name={f.show ? 'x' : 'check'} size={14}/>
                  </button>
                </div>
              </label>
            ))}

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Confirmer le nouveau mot de passe</span>
              <div style={{ display: 'flex', alignItems: 'center', border: `1.5px solid ${cfmPwd && cfmPwd !== newPwd ? 'var(--danger-300)' : 'var(--neutral-200)'}`, borderRadius: 11, height: 44, padding: '0 12px', gap: 8 }}>
                <Icon name="shield" size={15} color="var(--neutral-400)"/>
                <input type="password" value={cfmPwd} onChange={e => setCfmPwd(e.target.value)} required
                  placeholder="••••••••"
                  style={{ flex: 1, border: 'none', outline: 'none', fontSize: 14, background: 'transparent', fontFamily: 'inherit' }}
                />
              </div>
            </label>

            <Button type="submit" variant="primary" size="md" loading={pwdSaving} style={{ marginTop: 4, alignSelf: 'flex-start', minWidth: 200 }}>
              {pwdSaving ? 'Enregistrement…' : 'Changer le mot de passe'}
            </Button>

            <div style={{ fontSize: 12, color: 'var(--neutral-400)', lineHeight: 1.5 }}>
              8+ caractères · majuscule · chiffre · caractère spécial
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

// ── Section Mes documents ─────────────────────────────────────────────────────

const DOC_TYPE_LABELS: Record<string, string> = {
  ordonnance: 'Ordonnance', analyse: 'Analyse', prescription: 'Prescription',
  imagerie: 'Imagerie', rapport: 'Rapport', certificat: 'Certificat',
  'compte-rendu': 'Compte-rendu', autre: 'Autre',
};

const DOC_TYPE_ICON: Record<string, string> = {
  ordonnance: '💊', analyse: '🧪', prescription: '📋',
  imagerie: '🩻', rapport: '📄', certificat: '🏅',
  'compte-rendu': '📝', autre: '📎',
};

const DOC_TYPE_COLOR: Record<string, { bg: string; text: string }> = {
  ordonnance:    { bg: '#eff6ff', text: '#1d4ed8' },
  analyse:       { bg: '#f0fdf4', text: '#15803d' },
  prescription:  { bg: '#f5f3ff', text: '#6d28d9' },
  imagerie:      { bg: '#fff7ed', text: '#c2410c' },
  rapport:       { bg: '#fafafa', text: '#374151' },
  certificat:    { bg: '#fef9c3', text: '#854d0e' },
  'compte-rendu':{ bg: '#f0f9ff', text: '#0369a1' },
  autre:         { bg: '#f9fafb', text: '#6b7280' },
};

function fmtBytes(n: number) {
  if (n < 1024) return `${n} o`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} Ko`;
  return `${(n / 1048576).toFixed(1)} Mo`;
}

function DocumentsSection() {
  const { profile } = usePatientAuth();
  const [docs,    setDocs]    = useState<PatientDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState<string>('all');
  const [dlId,    setDlId]    = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    getPatientDocuments(profile._id)
      .then(r => setDocs(r.documents))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, [profile]);

  const types = ['all', ...Array.from(new Set(docs.map(d => d.type)))];
  const filtered = filter === 'all' ? docs : docs.filter(d => d.type === filter);

  const handleDownload = async (doc: PatientDocument) => {
    setDlId(doc._id);
    try { await downloadDocumentFile(doc); }
    finally { setDlId(null); }
  };

  return (
    <div style={{ padding: '28px 32px 40px', maxWidth: 960 }}>

      {/* Filtres par type */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 24 }}>
        {types.map(t => (
          <button key={t} onClick={() => setFilter(t)} style={{
            padding: '6px 14px', borderRadius: 99, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
            background: filter === t ? 'var(--primary-700)' : 'white',
            color: filter === t ? 'white' : 'var(--neutral-600)',
            border: filter === t ? 'none' : '1px solid var(--neutral-200)',
          }}>
            {t === 'all' ? `Tous (${docs.length})` : `${DOC_TYPE_LABELS[t] ?? t} (${docs.filter(d => d.type === t).length})`}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 76, borderRadius: 14 }}/>)}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 14 }}>📂</div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun document disponible</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Vos ordonnances et résultats apparaîtront ici.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(doc => {
            const colors = DOC_TYPE_COLOR[doc.type] ?? DOC_TYPE_COLOR['autre'];
            const icon   = DOC_TYPE_ICON[doc.type] ?? '📎';
            const date   = new Date(doc.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
            const byName = doc.uploadedBy ? `${doc.uploadedBy.firstName} ${doc.uploadedBy.lastName}` : '';
            return (
              <div key={doc._id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', background: 'white', borderRadius: 16, border: '1px solid #f3f4f6', boxShadow: '0 1px 6px rgba(0,0,0,0.04)' }}>
                {/* Icône type */}
                <div style={{ width: 46, height: 46, borderRadius: 14, background: colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                  {icon}
                </div>

                {/* Infos */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.title}</span>
                    <span style={{ padding: '2px 8px', borderRadius: 99, background: colors.bg, color: colors.text, fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{DOC_TYPE_LABELS[doc.type] ?? doc.type}</span>
                    {doc.isGenerated && <span style={{ padding: '2px 8px', borderRadius: 99, background: '#f0fdf4', color: '#15803d', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>Généré</span>}
                  </div>
                  <div style={{ fontSize: 12, color: '#9ca3af' }}>
                    {date}{byName ? ` · ${doc.uploadedBy.role === 'doctor' ? 'Dr. ' : ''}${byName}` : ''} · {fmtBytes(doc.size)}
                  </div>
                  {doc.description && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.description}</div>}
                </div>

                {/* Bouton télécharger */}
                <button onClick={() => handleDownload(doc)} disabled={dlId === doc._id} style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10,
                  background: 'var(--primary-50)', color: 'var(--primary-700)', border: 'none', cursor: dlId === doc._id ? 'wait' : 'pointer',
                  fontSize: 13, fontWeight: 600, flexShrink: 0, opacity: dlId === doc._id ? 0.6 : 1,
                }}>
                  <Icon name={dlId === doc._id ? 'loader' : 'download'} size={15} color="var(--primary-700)"/>
                  {dlId === doc._id ? 'Téléchargement…' : 'Télécharger'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Section Mes consultations ────────────────────────────────────────────────

const CONSULT_TYPE_LABEL: Record<string, string> = {
  consultation:     'Consultation',
  'follow-up':      'Suivi',
  exam:             'Examen',
  teleconsultation: 'Téléconsultation',
  emergency:        'Urgence',
};
const CONSULT_TYPE_COLOR: Record<string, { bg: string; text: string }> = {
  consultation:     { bg: '#eff6ff', text: '#1d4ed8' },
  'follow-up':      { bg: '#f0fdf4', text: '#15803d' },
  exam:             { bg: '#f0f9ff', text: '#0369a1' },
  teleconsultation: { bg: '#f5f3ff', text: '#6d28d9' },
  emergency:        { bg: '#fef2f2', text: '#dc2626' },
};
const CONSULT_TYPE_ICON: Record<string, string> = {
  consultation:     'stethoscope',
  'follow-up':      'refresh',
  exam:             'flask',
  teleconsultation: 'video',
  emergency:        'alert',
};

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

function ConsultationsSection() {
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
                      {new Date(c.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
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
                            {new Date(c.followUpDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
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

function TeleconsultSection() {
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
                  const dateStr = new Date(a.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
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
                  const dateStr = new Date(a.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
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

function AnalysesSection() {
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

  function fmtD(iso?: string) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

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

function FacturesSection() {
  const { profile } = usePatientAuth();
  const [invoices,     setInvoices]     = useState<InvoicePortal[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [downloading,  setDownloading]  = useState<string | null>(null);

  const handleDownload = async (inv: InvoicePortal) => {
    setDownloading(inv._id);
    try { await downloadInvoicePdf(inv._id, inv.invoiceNumber); }
    catch { /* silent */ }
    finally { setDownloading(null); }
  };

  useEffect(() => {
    if (!profile?._id) return;
    getPatientInvoices(profile._id)
      .then(r => setInvoices(r.invoices))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const STATUS_LABEL: Record<string, string> = { draft:'Brouillon', sent:'Envoyée', paid:'Payée', cancelled:'Annulée' };
  const STATUS_TONE:  Record<string, any>    = { draft:'neutral', sent:'info', paid:'success', cancelled:'danger' };
  const PAY_LABEL:    Record<string, string> = { cash:'Espèces', mobile_money:'Mobile Money', insurance:'Assurance', card:'Carte', autre:'Autre' };
  const fmtP = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
  const fmtD = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'short', year:'numeric' });

  if (loading) return <div style={{ display:'flex', flexDirection:'column', gap:10 }}>{[1,2].map(i => <div key={i} className="skeleton" style={{ height:80, borderRadius:12 }}/>)}</div>;
  if (invoices.length === 0) return (
    <div style={{ textAlign:'center', padding:'60px 20px', color:'var(--neutral-400)' }}>
      <div style={{ fontSize:32, marginBottom:12 }}>🧾</div>
      <div style={{ fontSize:15, fontWeight:600 }}>Aucune facture</div>
      <div style={{ fontSize:13, marginTop:4 }}>Vos factures de consultation apparaîtront ici.</div>
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
      {invoices.map(inv => (
        <div key={inv._id} style={{ background:'white', borderRadius:14, border:'1px solid var(--neutral-100)', padding:'16px 20px', boxShadow:'0 1px 4px rgba(0,0,0,0.05)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:12, fontWeight:800, background:'var(--neutral-100)', padding:'2px 8px', borderRadius:6 }}>{inv.invoiceNumber}</span>
                <Badge tone={STATUS_TONE[inv.status]} size="xs">{STATUS_LABEL[inv.status]}</Badge>
              </div>
              <div style={{ fontSize:12, color:'var(--neutral-400)' }}>{fmtD(inv.createdAt)}</div>
            </div>
            <div style={{ textAlign:'right', display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
              <div style={{ fontSize:18, fontWeight:800, color:'var(--neutral-900)' }}>{fmtP(inv.totalAmount)}</div>
              {inv.discount > 0 && <div style={{ fontSize:11, color:'var(--success-600)' }}>dont −{fmtP(inv.discount)} de remise</div>}
              {inv.paymentMethod && inv.paidAt && (
                <div style={{ fontSize:11, color:'var(--success-600)', display:'flex', alignItems:'center', gap:4 }}>
                  ✓ {PAY_LABEL[inv.paymentMethod]} · {fmtD(inv.paidAt)}
                </div>
              )}
              <button onClick={() => handleDownload(inv)} disabled={downloading === inv._id}
                style={{ display:'flex', alignItems:'center', gap:4, padding:'5px 10px', borderRadius:7, border:'1px solid var(--neutral-200)', background:'white', cursor:downloading===inv._id?'default':'pointer', fontSize:11, fontWeight:600, color:'var(--neutral-500)', opacity:downloading===inv._id?0.5:1, marginTop:2 }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  {downloading===inv._id ? <><path d="M21 12a9 9 0 1 1-6.219-8.56"/></> : <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>}
                </svg>
                PDF
              </button>
            </div>
          </div>
          {inv.lines.length > 0 && (
            <div style={{ borderTop:'1px solid var(--neutral-100)', paddingTop:10, display:'flex', flexDirection:'column', gap:4 }}>
              {inv.lines.slice(0, 4).map((l, i) => (
                <div key={i} style={{ display:'flex', justifyContent:'space-between', fontSize:12.5, color:'var(--neutral-700)' }}>
                  <span>{l.description}</span>
                  <span style={{ fontWeight:600, whiteSpace:'nowrap', marginLeft:12 }}>{fmtP(l.totalPrice)}</span>
                </div>
              ))}
              {inv.lines.length > 4 && <div style={{ fontSize:11, color:'var(--neutral-400)' }}>+{inv.lines.length-4} autre{inv.lines.length-4>1?'s':''} ligne{inv.lines.length-4>1?'s':''}</div>}
            </div>
          )}
          {inv.notes && <div style={{ marginTop:8, fontSize:12, color:'var(--neutral-500)', fontStyle:'italic' }}>{inv.notes}</div>}
        </div>
      ))}
    </div>
  );
}

// ── Mes traitements ──────────────────────────────────────────────────────────

function ImagingSection() {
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

  function fmtD(iso?: string) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  }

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

function TraitementsSection() {
  const { profile } = usePatientAuth();
  const [dispensings, setDispensings] = useState<DispensingPortal[]>([]);
  const [loading,     setLoading]     = useState(true);

  useEffect(() => {
    if (!profile?._id) return;
    getPatientDispensings(profile._id)
      .then(r => setDispensings(r.dispensings))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
  const fmtDate  = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });

  if (loading) return <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{Array.from({ length: 3 }).map((_,i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 14 }}/>)}</div>;

  if (!dispensings.length) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>💊</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>Aucun traitement dispensé</div>
        <div style={{ fontSize: 14 }}>Vos dispensations de médicaments apparaîtront ici.</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {dispensings.map(d => (
        <div key={d._id} style={{ background: 'white', borderRadius: 16, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          <div style={{ padding: '14px 18px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--success-100)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: 18 }}>💊</span>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{fmtDate(d.dispensedAt)}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{d.dispensingNumber}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--success-700)' }}>{fmtPrice(d.totalAmount)}</div>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{d.items.length} médicament{d.items.length > 1 ? 's' : ''}</div>
            </div>
          </div>
          <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {d.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{(item.drug as any)?.name} {(item.drug as any)?.dosage}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', textTransform: 'capitalize' }}>{(item.drug as any)?.form} · {(item.drug as any)?.brandName}</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{item.quantity} {(item.drug as any)?.unit} · {fmtPrice(item.totalPrice)}</div>
              </div>
            ))}
            {d.notes && <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic', padding: '4px 12px' }}>📝 {d.notes}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Contenu du portail (une fois connecté) ───────────────────────────────────

function PortalContent() {
  const { isAuthenticated, isLoading } = usePatientAuth();
  const [section, setSection] = useState<Section>('home');

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--neutral-50)' }}>
        <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }}/>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace/>;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      <PatientSidebar active={section} onNavigate={setSection}/>
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <PatientTopbar section={section}/>
        <main style={{ flex: 1, overflow: 'auto' }}>
          {section === 'home'          && <HomeSection          onNavigate={setSection}/>}
          {section === 'booking'       && <BookingSection      onBack={() => setSection('home')}/>}
          {section === 'appointments'  && <AppointmentsSection onBook={() => setSection('booking')}/>}
          {section === 'consultations' && <ConsultationsSection/>}
          {section === 'analyses'      && <AnalysesSection/>}
          {section === 'imagerie'      && <ImagingSection/>}
          {section === 'traitements'   && <TraitementsSection/>}
          {section === 'factures'      && <FacturesSection/>}
          {section === 'documents'     && <DocumentsSection/>}
          {section === 'teleconsult'   && <TeleconsultSection/>}
          {section === 'profile'       && <ProfileSection/>}
        </main>
      </div>
    </div>
  );
}

// ── Export ────────────────────────────────────────────────────────────────────

export default function Portal() {
  return (
    <PatientAuthProvider>
      <PortalContent/>
    </PatientAuthProvider>
  );
}
