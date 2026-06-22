import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Button, Badge, Card, Avatar, AvatarGroup, Logo } from '../components/ui';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import {
  fetchLandingData, DEFAULT_STATS,
  LandingData, LandingDepartment, LandingDoctor, LandingTestimonial, LandingBlogPost,
} from '../services/landing';

const HERO_PHOTO = 'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=900&q=85';

const NAV_LINKS: { label: string; anchor: string }[] = [
  { label: 'Accueil',      anchor: 'accueil'      },
  { label: 'Services',     anchor: 'services'     },
  { label: 'Médecins',     anchor: 'medecins'     },
  { label: 'Départements', anchor: 'departements' },
  { label: 'À propos',     anchor: 'apropos'      },
  { label: 'Blog',         anchor: 'blog'         },
];

const BLOG_CATEGORY_COLORS: Record<string, string> = {
  'Cardiologie': 'var(--error-600)',
  'Pédiatrie':   'var(--success-600)',
  'Prévention':  'var(--accent)',
  'Urgences':    'var(--warning-600)',
};

const FL: React.CSSProperties = { fontSize: 13, color: 'rgba(255,255,255,0.6)', textDecoration: 'none', display: 'block' };

function scrollTo(anchor: string) {
  document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function Home() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { isAuthenticated } = useAuth();
  const pageRef = useRef<HTMLDivElement>(null);

  const [landing, setLanding]         = useState<LandingData | null>(null);
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);
  const [showTop, setShowTop]         = useState(false);

  useEffect(() => {
    fetchLandingData().then(setLanding).catch(() => {});
  }, []);

  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    const onScroll = () => setShowTop(el.scrollTop > 400);
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // ── Derived values ─────────────────────────────────────────────────────────
  const s = landing?.settings ?? settings as any;

  const structureName  = s?.structureName  ?? 'MediCare';
  const slogan         = s?.slogan         ?? '';
  const logoSrc        = s?.logo           ?? '';
  const phone1         = s?.phones?.[0]    ?? '+221 33 822 14 00';
  const phone2         = s?.phones?.[1]    ?? phone1;
  const addressStr     = [s?.address?.street, s?.address?.city].filter(Boolean).join(', ') || 'Avenue Léopold Sédar Senghor, Dakar';
  const contactCity    = s?.address?.city  ?? 'Dakar';
  const contactEmail   = s?.email          ?? 'contact@medicare.sn';
  const hasTeleconsult = s?.modules?.teleconsultation !== false;
  const hasPortal      = s?.modules?.portailPatient   !== false;
  const hasUrgences    = s?.modules?.urgences         !== false;

  const heroDesc    = landing?.settings?.landing?.heroDescription ?? 'Prenez rendez-vous en ligne avec plus de 60 médecins spécialistes, consultez en téléconsultation et gérez votre dossier médical où que vous soyez.';
  const heroStats   = landing?.settings?.landing?.heroStats?.length ? landing.settings.landing.heroStats : DEFAULT_STATS;
  const aboutTitle  = landing?.settings?.landing?.aboutTitle   ?? 'Notre engagement, votre santé.';
  const aboutText   = landing?.settings?.landing?.aboutText    ?? "Depuis notre création, nous mettons la santé de nos patients au cœur de chaque décision. Notre équipe pluridisciplinaire œuvre chaque jour pour offrir des soins de qualité, accessibles à tous, dans un environnement moderne et humain.";
  const ctaSubtitle   = landing?.settings?.landing?.ctaSubtitle  ?? 'Premier RDV ? Bénéficiez de 20% sur votre consultation.';
  const footerTagline = landing?.settings?.landing?.footerTagline ?? "Plateforme de santé connectée pour les cliniques et hôpitaux d'Afrique de l'Ouest.";

  const departments:  LandingDepartment[]  = landing?.departments  ?? [];
  const doctors:      LandingDoctor[]      = landing?.doctors      ?? [];
  const testimonials: LandingTestimonial[] = landing?.testimonials ?? [];
  const blogPosts:    LandingBlogPost[]    = landing?.blogPosts    ?? [];

  const mainTestimonial: LandingTestimonial | null = testimonials[0] ?? null;

  const doctorStats         = landing?.doctorStats;
  const availableNowCount   = doctorStats?.availableNowCount ?? 0;
  const availableNowAvatars = (doctorStats?.availableNowDoctors ?? []).slice(0, 4).map(d => ({ name: d.name, src: d.photo ?? '' }));
  const avgRating           = doctorStats?.avgRating ?? 0;
  const totalRatingCount    = doctorStats?.totalRatingCount ?? 0;

  const STRUCTURE_TYPE_LABELS: Record<string, string> = {
    cabinet: 'Cabinet médical', clinique: 'Clinique', hopital: 'Hôpital',
    'centre-sante': 'Centre de santé', dispensaire: 'Dispensaire',
    polyclinique: 'Polyclinique', laboratoire: 'Laboratoire médical', pharmacie: 'Pharmacie',
  };
  const structureTypeLabel = STRUCTURE_TYPE_LABELS[s?.structureType ?? ''] ?? 'Établissement de santé';

  const loginPath = isAuthenticated ? '/dashboard' : '/login';

  return (
    <div ref={pageRef} style={{ background: 'white', minHeight: '100vh', overflowY: 'auto', scrollBehavior: 'smooth' }}>

      {/* ── Top bar ── */}
      <div style={{ background: 'var(--primary-900)', color: 'white', padding: '8px 0', fontSize: 12.5, fontWeight: 500 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="phone" size={12}/> {phone1}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="map-pin" size={12}/> {addressStr}</span>
          </div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
            {hasUrgences && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--teal-200)' }}>
                <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--teal-300)', animation: 'pulse-soft 2s infinite' }}/>
                Urgences ouvertes 24/7
              </span>
            )}
            <span style={{ opacity: 0.3 }}>|</span>
            <button
              onClick={() => navigate(loginPath)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.75)', fontSize: 12.5, fontWeight: 500, transition: 'color 0.15s', background: 'none', border: 'none', cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'white')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
            >
              <Icon name="user" size={12}/> {isAuthenticated ? 'Mon tableau de bord' : 'Mon espace personnel'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Nav ── */}
      <nav style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 0', position: 'sticky', top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo src={logoSrc} name={structureName} />
          <div style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
            {NAV_LINKS.map((l, i) => (
              <a key={l.anchor}
                href={`#${l.anchor}`}
                onClick={e => { e.preventDefault(); scrollTo(l.anchor); }}
                style={{ fontSize: 14, fontWeight: 500, color: i === 0 ? 'var(--primary-700)' : 'var(--neutral-700)', textDecoration: 'none', transition: 'color 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--primary-700)')}
                onMouseLeave={e => (e.currentTarget.style.color = i === 0 ? 'var(--primary-700)' : 'var(--neutral-700)')}
              >{l.label}</a>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {hasPortal && (
              <Button variant="ghost" size="sm" icon="user" onClick={() => navigate('/portal')}>Espace patient</Button>
            )}
            {hasPortal && <div style={{ width: 1, height: 20, background: 'var(--neutral-200)' }}/>}
            <Button variant="secondary" size="sm" icon="stethoscope" onClick={() => navigate(loginPath)}>
              {isAuthenticated ? 'Tableau de bord' : 'Connexion équipe'}
            </Button>
            {hasPortal && (
              <Button variant="primary" size="sm" iconRight="arrow-right" onClick={() => navigate('/portal')}>Prendre RDV</Button>
            )}
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section id="accueil" style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, var(--primary-900) 0%, var(--primary-700) 60%, var(--primary-800) 100%)', color: 'white' }}>
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.07 }}>
          <defs><pattern id="hex" width="40" height="46" patternUnits="userSpaceOnUse"><polygon points="20,2 38,12 38,34 20,44 2,34 2,12" fill="none" stroke="white" strokeWidth="1"/></pattern></defs>
          <rect width="100%" height="100%" fill="url(#hex)"/>
        </svg>
        <div style={{ position: 'absolute', top: -100, right: -100, width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)', opacity: 0.3 }}/>

        <div style={{ position: 'relative', maxWidth: 1280, margin: '0 auto', padding: '60px 32px 100px', display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 60, alignItems: 'center' }}>
          <div>
            <Badge tone="teal" size="md" icon="heart">{structureTypeLabel} certifié — {contactCity}</Badge>
            <h1 className="h-display" style={{ margin: '20px 0 16px', color: 'white', fontSize: 68 }}>
              Une santé moderne,<br/>
              <span style={{ color: 'var(--accent)', fontStyle: 'italic', fontWeight: 700 }}>
                {slogan || 'proche de vous.'}
              </span>
            </h1>
            <p className="body-lg" style={{ color: 'rgba(255,255,255,0.78)', maxWidth: 520, marginBottom: 32 }}>
              {heroDesc}
            </p>

            <div style={{ display: 'flex', gap: 12, marginBottom: 40 }}>
              {hasPortal && (
                <Button variant="accent" size="lg" iconRight="arrow-right" onClick={() => navigate('/portal')}>
                  Prendre rendez-vous
                </Button>
              )}
              <a href={`tel:${phone1}`} style={{ textDecoration: 'none' }}>
                <Button variant="ghost" size="lg" icon="phone" style={{ color: 'white', borderColor: 'rgba(255,255,255,0.3)' }}>
                  Nous appeler
                </Button>
              </a>
            </div>

            <div style={{ display: 'flex', gap: 32 }}>
              {heroStats.map(stat => (
                <div key={stat.label}>
                  <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{stat.value}</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Hero image + floating cards */}
          <div style={{ position: 'relative', height: 540 }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 380, height: 460, background: `url(${HERO_PHOTO}) center/cover`, borderRadius: 200, border: '8px solid rgba(255,255,255,0.1)', boxShadow: 'var(--shadow-xl)' }}/>

            {/* RDV confirmé */}
            <Card padding={16} style={{ position: 'absolute', top: 40, left: 0, width: 240, boxShadow: 'var(--shadow-xl)', borderRadius: 14 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--success-50)', color: 'var(--success-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check-circle" size={20}/>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)' }}>RDV confirmé</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Dr. Diallo · Mardi 9h00</div>
                </div>
              </div>
            </Card>

            {/* En ligne maintenant */}
            <Card padding={14} style={{ position: 'absolute', bottom: 80, left: 30, width: 220, boxShadow: 'var(--shadow-xl)', borderRadius: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>EN LIGNE MAINTENANT</div>
              <AvatarGroup
                people={availableNowAvatars.length > 0 ? availableNowAvatars : doctors.slice(0, 4).map(d => ({ name: `${d.user.firstName} ${d.user.lastName}`, src: d.photo ?? '' }))}
                max={4}
                size={32}
              />
              <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 8 }}>
                <strong style={{ color: 'var(--accent)' }}>{availableNowCount > 0 ? availableNowCount : (doctors.length || 12)} médecins</strong> disponibles
              </div>
            </Card>

            {/* Note globale */}
            <Card padding={14} style={{ position: 'absolute', bottom: 0, right: 30, boxShadow: 'var(--shadow-xl)', borderRadius: 14, width: 200 }}>
              <div style={{ display: 'flex', gap: 1, marginBottom: 4 }}>
                {[1,2,3,4,5].map(i => (
                  <Icon key={i} name="star" size={14} color={avgRating > 0 && i > Math.round(avgRating) ? 'var(--neutral-200)' : 'var(--warning-500)'}/>
                ))}
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
                {avgRating > 0 ? `${avgRating.toFixed(1)} / 5` : '4.9 / 5'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>
                basé sur {totalRatingCount > 0 ? totalRatingCount.toLocaleString('fr-FR') : '2 840'} avis patients
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* ── Départements ── */}
      <section id="departements" style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 40 }}>
          <div>
            <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>NOS DÉPARTEMENTS</div>
            <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>Une expertise médicale<br/>complète sous un seul toit.</h2>
          </div>
          <Button variant="ghost" iconRight="arrow-right" onClick={() => scrollTo('departements')}>Voir tous les services</Button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          {departments.map(d => (
            <div key={d._id}
              onMouseEnter={() => setHoveredDept(d._id)}
              onMouseLeave={() => setHoveredDept(null)}
            >
              <Card hoverable padding={28}
                style={{ borderColor: hoveredDept === d._id ? 'var(--primary-300)' : 'var(--neutral-200)', background: hoveredDept === d._id ? 'var(--primary-50)' : 'white', height: '100%' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
                  <div style={{ width: 56, height: 56, borderRadius: 14, background: hoveredDept === d._id ? 'var(--primary-700)' : 'var(--sky-100)', color: hoveredDept === d._id ? 'white' : 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                    <Icon name={d.icon || 'stethoscope'} size={28} strokeWidth={1.5}/>
                  </div>
                  <Icon name="arrow-up-right" size={20} color={hoveredDept === d._id ? 'var(--primary-700)' : 'var(--neutral-300)'}/>
                </div>
                <h3 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 700, color: 'var(--neutral-900)' }}>{d.name}</h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-500)' }}>
                  {d.doctorCount > 0 ? `${d.doctorCount} médecin${d.doctorCount > 1 ? 's' : ''} disponible${d.doctorCount > 1 ? 's' : ''}` : (d.description ?? 'Spécialistes disponibles')}
                </p>
              </Card>
            </div>
          ))}
        </div>
      </section>

      {/* ── Médecins ── */}
      <section id="medecins" style={{ background: 'var(--neutral-50)', padding: '80px 0' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>NOTRE ÉQUIPE</div>
            <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>Des spécialistes à votre écoute</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
            {doctors.map(d => (
              <Card key={d._id} hoverable padding={0} style={{ overflow: 'hidden' }}>
                {d.photo ? (
                  <div style={{ height: 240, background: `url(${d.photo}) center/cover`, position: 'relative' }}>
                    {d.isAvailableNow && (
                      <div style={{ position: 'absolute', top: 12, right: 12 }}>
                        <Badge tone="success" dot>Disponible</Badge>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ height: 240, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                    <Avatar name={`${d.user.firstName} ${d.user.lastName}`} size={88}/>
                    {d.isAvailableNow && (
                      <div style={{ position: 'absolute', top: 12, right: 12 }}>
                        <Badge tone="success" dot>Disponible</Badge>
                      </div>
                    )}
                  </div>
                )}
                <div style={{ padding: 20 }}>
                  <h4 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Dr. {d.user.firstName} {d.user.lastName}</h4>
                  <div style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600, marginBottom: 12 }}>{d.specialty}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--neutral-100)', paddingTop: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.experience} an{d.experience > 1 ? 's' : ''} exp.</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600 }}>
                      <Icon name="star" size={12} color="var(--warning-500)"/> {d.rating.toFixed(1)}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── À propos ── */}
      <section id="apropos" style={{ background: 'var(--primary-900)', color: 'white', padding: '80px 0', overflow: 'hidden', position: 'relative' }}>
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.05 }}>
          <defs><pattern id="hex2" width="40" height="46" patternUnits="userSpaceOnUse"><polygon points="20,2 38,12 38,34 20,44 2,34 2,12" fill="none" stroke="white" strokeWidth="1"/></pattern></defs>
          <rect width="100%" height="100%" fill="url(#hex2)"/>
        </svg>
        <div style={{ position: 'absolute', bottom: -80, left: -80, width: 300, height: 300, borderRadius: '50%', background: 'var(--accent)', opacity: 0.12 }}/>

        <div style={{ position: 'relative', maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 80, alignItems: 'center' }}>
          {/* Gauche : carte features + stats */}
          <div>
            <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 24, border: '1px solid rgba(255,255,255,0.12)', padding: 36 }}>
              <div style={{ display: 'flex', gap: 12, marginBottom: 28 }}>
                {['Certifié OMS', 'ISO 9001', 'Ministère Santé SN'].map(badge => (
                  <span key={badge} style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 20, background: 'rgba(255,255,255,0.1)', color: 'var(--teal-200)', border: '1px solid rgba(255,255,255,0.15)' }}>
                    {badge}
                  </span>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                {[
                  { i: 'heart',  t: 'Soins de qualité',   d: 'Équipements de dernière génération' },
                  { i: 'shield', t: 'Sécurité garantie',  d: 'Données médicales protégées' },
                  { i: 'clock',  t: 'Disponibilité 24/7', d: 'Urgences et téléconsultation' },
                  { i: 'users',  t: 'Équipe dédiée',      d: 'Médecins spécialistes certifiés' },
                ].map(f => (
                  <div key={f.t} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,0.1)', color: 'var(--teal-300)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name={f.i} size={18}/>
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'white', marginBottom: 2 }}>{f.t}</div>
                      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)', lineHeight: 1.4 }}>{f.d}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', marginTop: 28, borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 24 }}>
                {heroStats.slice(0, 4).map((stat, i) => (
                  <div key={stat.label} style={{ flex: 1, textAlign: 'center', borderRight: i < 3 ? '1px solid rgba(255,255,255,0.1)' : 'none' }}>
                    <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--accent)' }}>{stat.value}</div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Droite : texte + témoignage */}
          <div>
            <div className="label-tiny" style={{ color: 'var(--teal-300)', marginBottom: 12 }}>À PROPOS DE NOUS</div>
            <h2 style={{ margin: '0 0 20px', fontSize: 42, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.15, color: 'white' }}>
              {aboutTitle}
            </h2>
            <p style={{ fontSize: 16, lineHeight: 1.7, color: 'rgba(255,255,255,0.75)', marginBottom: 32 }}>
              {aboutText}
            </p>

            <div style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 16, padding: 24 }}>
              <div style={{ display: 'flex', gap: 3, marginBottom: 12 }}>
                {[1,2,3,4,5].map(i => (
                  <Icon key={i} name="star" size={13} color={i <= (mainTestimonial?.rating ?? 5) ? 'var(--warning-400)' : 'rgba(255,255,255,0.2)'}/>
                ))}
              </div>
              <p style={{ fontSize: 15, lineHeight: 1.55, color: 'rgba(255,255,255,0.85)', fontStyle: 'italic', margin: '0 0 16px' }}>
                «&nbsp;{mainTestimonial?.content ?? "J'ai pu consulter mon cardiologue depuis Saint-Louis sans me déplacer. L'équipe est attentive, et l'application m'envoie tous mes résultats directement."}&nbsp;»
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={mainTestimonial?.name ?? 'Mariama Bâ'} size={36}/>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'white' }}>
                    {mainTestimonial
                      ? `${mainTestimonial.name}${mainTestimonial.age ? `, ${mainTestimonial.age} ans` : ''}`
                      : 'Mariama Bâ, 34 ans'}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.5)' }}>
                    {mainTestimonial?.since ? `Patiente depuis ${mainTestimonial.since}` : 'Patiente depuis 2023'}
                    {mainTestimonial?.location && ` · ${mainTestimonial.location}`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Services ── */}
      <section id="services" style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 32px' }}>
        <div style={{ textAlign: 'center', marginBottom: 48 }}>
          <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>NOS SERVICES</div>
          <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>La santé qui vous suit, pas l'inverse.</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
          {[
            hasTeleconsult && { i: 'video',  t: 'Téléconsultation HD',        d: 'Consultez votre médecin en vidéo, où que vous soyez au Sénégal, sans vous déplacer.' },
                             { i: 'file',   t: 'Dossier médical sécurisé',   d: 'Tous vos documents médicaux, ordonnances et résultats au même endroit, accessibles 24h/24.' },
                             { i: 'shield', t: 'Assurance & paiement mobile', d: 'Compatible IPM, Orange Money, Wave. Remboursements traités en moins de 48h.' },
          ].filter(Boolean).map(f => (
            <div key={(f as any).t} style={{ background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 20, padding: 32 }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--primary-50)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                <Icon name={(f as any).i} size={24}/>
              </div>
              <h3 style={{ margin: '0 0 10px', fontSize: 18, fontWeight: 700, color: 'var(--neutral-900)' }}>{(f as any).t}</h3>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--neutral-600)', lineHeight: 1.6 }}>{(f as any).d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Blog ── */}
      {blogPosts.length > 0 && (
        <section id="blog" style={{ background: 'var(--neutral-50)', padding: '80px 0' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 40 }}>
              <div>
                <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>BLOG SANTÉ</div>
                <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>Actualités & conseils médicaux</h2>
              </div>
              <Button variant="ghost" iconRight="arrow-right" onClick={() => navigate('/blog')}>Voir tous les articles</Button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
              {blogPosts.map(post => (
                <Card key={post._id} hoverable padding={0} style={{ overflow: 'hidden' }}>
                  {post.coverImage ? (
                    <div style={{ height: 180, background: `url(${post.coverImage}) center/cover` }}/>
                  ) : (
                    <div style={{ height: 180, background: 'linear-gradient(135deg, var(--primary-700), var(--primary-900))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="file-text" size={48} color="rgba(255,255,255,0.3)"/>
                    </div>
                  )}
                  <div style={{ padding: 24 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: BLOG_CATEGORY_COLORS[post.category] ?? 'var(--accent)', background: 'var(--neutral-100)', padding: '3px 10px', borderRadius: 20 }}>
                        {post.category}
                      </span>
                      {post.readTime && <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{post.readTime} min</span>}
                    </div>
                    <h4 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700, color: 'var(--neutral-900)', lineHeight: 1.35 }}>{post.title}</h4>
                    <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--neutral-600)', lineHeight: 1.55 }}>{post.excerpt}</p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--neutral-400)', borderTop: '1px solid var(--neutral-100)', paddingTop: 12 }}>
                      <span>{post.author}</span>
                      {post.publishedAt && <span>{new Date(post.publishedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── CTA ── */}
      <section style={{ background: 'linear-gradient(135deg, var(--primary-900), var(--primary-700))', color: 'white', padding: '60px 0', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'var(--accent)', opacity: 0.2 }}/>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 32, fontWeight: 800, letterSpacing: '-0.025em' }}>Prêt à prendre rendez-vous ?</h3>
            <p style={{ margin: 0, fontSize: 15, opacity: 0.8 }}>{ctaSubtitle}</p>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <a href={`tel:${phone1}`} style={{ textDecoration: 'none' }}>
              <Button variant="secondary" size="lg" icon="phone">Nous appeler</Button>
            </a>
            {hasPortal && (
              <Button variant="accent" size="lg" iconRight="arrow-right" onClick={() => navigate('/portal')}>Prendre RDV maintenant</Button>
            )}
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer style={{ background: 'var(--neutral-900)', color: 'rgba(255,255,255,0.7)', padding: '60px 0 24px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr', gap: 40, marginBottom: 48 }}>

            <div>
              <Logo src={logoSrc} name={structureName} color="white" accent="var(--accent)"/>
              <p style={{ fontSize: 13, lineHeight: 1.6, marginTop: 16, maxWidth: 280 }}>{footerTagline}</p>
            </div>

            <div>
              <div style={{ fontWeight: 700, color: 'white', marginBottom: 16, fontSize: 14 }}>Patients</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {hasPortal && <a href="/portal" style={FL}>Prendre rendez-vous</a>}
                {hasTeleconsult && <a href="/portal" style={FL}>Téléconsultation</a>}
                {hasPortal && <a href="/portal" style={FL}>Mon dossier médical</a>}
                {hasUrgences && <a href="#" onClick={e => { e.preventDefault(); scrollTo('services'); }} style={FL}>Urgences 24/7</a>}
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, color: 'white', marginBottom: 16, fontSize: 14 }}>Établissement</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <a href="#" onClick={e => { e.preventDefault(); scrollTo('departements'); }} style={FL}>Départements</a>
                <a href="#" onClick={e => { e.preventDefault(); scrollTo('medecins'); }} style={FL}>Notre équipe</a>
                <a href="#" onClick={e => { e.preventDefault(); scrollTo('apropos'); }} style={FL}>À propos</a>
                <a href="/blog" style={FL}>Blog santé</a>
              </div>
            </div>

            <div>
              <div style={{ fontWeight: 700, color: 'white', marginBottom: 16, fontSize: 14 }}>Contact</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <a href={`tel:${phone1}`} style={FL}>{phone1}</a>
                {phone2 && phone2 !== phone1 && <a href={`tel:${phone2}`} style={FL}>{phone2}</a>}
                <a href={`mailto:${contactEmail}`} style={FL}>{contactEmail}</a>
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>{addressStr}</span>
              </div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 24, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <div>© {new Date().getFullYear()} {structureName}. Agréé Ministère de la Santé du Sénégal.</div>
            <div style={{ display: 'flex', gap: 20 }}>
              <a href="#" style={{ color: 'rgba(255,255,255,0.5)' }}>Confidentialité</a>
              <a href="#" style={{ color: 'rgba(255,255,255,0.5)' }}>Conditions</a>
              <a href="#" style={{ color: 'rgba(255,255,255,0.5)' }}>RGPD</a>
            </div>
          </div>
        </div>
      </footer>

      {/* ── Retour en haut ── */}
      {showTop && (
        <button
          onClick={() => pageRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Retour en haut"
          style={{
            position: 'fixed', bottom: 32, right: 32, zIndex: 100,
            width: 48, height: 48, borderRadius: '50%',
            background: 'var(--primary-700)', color: 'white',
            border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: 'var(--shadow-lg)', transition: 'background 0.2s',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--primary-900)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'var(--primary-700)')}
        >
          <Icon name="chevron-up" size={22}/>
        </button>
      )}

    </div>
  );
}
