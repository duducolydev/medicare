import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Button, Badge, Card, Avatar, AvatarGroup, Logo } from '../components/ui';
import { useSettings } from '../context/SettingsContext';

const TEAM_PHOTOS = [
  'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&q=80',
  'https://images.unsplash.com/photo-1612531386530-97286d97c2d2?w=400&q=80',
  'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=400&q=80',
  'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=400&q=80',
];
const HERO_PHOTO = 'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?w=900&q=85';

const DEPARTMENTS = [
  { id: 'cardio',   name: 'Cardiologie',        count: '12 médecins', icon: 'department-cardio'    },
  { id: 'pediatric',name: 'Pédiatrie',           count: '8 médecins',  icon: 'department-pediatric' },
  { id: 'gyno',     name: 'Gynécologie',         count: '6 médecins',  icon: 'department-gyno'      },
  { id: 'general',  name: 'Médecine générale',   count: '24 médecins', icon: 'department-general'   },
  { id: 'neuro',    name: 'Neurologie',           count: '5 médecins',  icon: 'department-neuro'     },
  { id: 'ortho',    name: 'Orthopédie',          count: '7 médecins',  icon: 'department-ortho'     },
];

const DOCTORS = [
  { name: 'Dr. Aïssatou Diallo', spec: 'Cardiologue',        exp: '15 ans', rating: 4.9, photo: TEAM_PHOTOS[0] },
  { name: 'Dr. Moussa Sow',      spec: 'Pédiatre',           exp: '12 ans', rating: 4.8, photo: TEAM_PHOTOS[1] },
  { name: 'Dr. Fatou Ndiaye',    spec: 'Gynécologue',        exp: '18 ans', rating: 5.0, photo: TEAM_PHOTOS[2] },
  { name: 'Dr. Ibrahim Touré',   spec: 'Médecine générale',  exp: '9 ans',  rating: 4.7, photo: TEAM_PHOTOS[3] },
];

export default function Home() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [search, setSearch] = useState('');
  const [hoveredDept, setHoveredDept] = useState<string | null>(null);

  const structureName  = settings?.structureName ?? 'MediCare';
  const phone1         = settings?.phones?.[0] ?? '+221 33 822 14 00';
  const phone2         = settings?.phones?.[1] ?? phone1;
  const addressStr     = [settings?.address?.street, settings?.address?.city].filter(Boolean).join(', ') || 'Avenue Léopold Sédar Senghor, Dakar';
  const contactCity    = settings?.address?.city ?? 'Dakar';
  const contactEmail   = settings?.email ?? 'contact@medicare.sn';
  const logoSrc        = settings?.logo ?? '';
  const slogan         = settings?.slogan ?? '';
  const hasTeleconsult = settings?.modules?.teleconsultation !== false;
  const hasPortal      = settings?.modules?.portailPatient !== false;
  const hasUrgences    = settings?.modules?.urgences !== false;

  const STRUCTURE_TYPE_LABELS: Record<string, string> = {
    cabinet: 'Cabinet médical',
    clinique: 'Clinique',
    hopital: 'Hôpital',
    'centre-sante': 'Centre de santé',
    dispensaire: 'Dispensaire',
    polyclinique: 'Polyclinique',
    laboratoire: 'Laboratoire médical',
    pharmacie: 'Pharmacie',
  };
  const structureTypeLabel = STRUCTURE_TYPE_LABELS[settings?.structureType ?? ''] ?? 'Établissement de santé';

  return (
    <div style={{ background: 'white', minHeight: '100vh', overflowY: 'auto' }}>
      {/* Top bar info */}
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
              onClick={() => navigate('/login')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.75)', fontSize: 12.5, fontWeight: 500, transition: 'color 0.15s' }}
              onMouseEnter={e => (e.currentTarget.style.color = 'white')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
            >
              <Icon name="user" size={12}/> Espace professionnel
            </button>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 0' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Logo src={logoSrc} name={structureName} />
          <div style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
            {['Accueil', 'Services', 'Médecins', 'Départements', 'À propos', 'Blog'].map((l, i) => (
              <a key={l} href="#" style={{ fontSize: 14, fontWeight: 500, color: i === 0 ? 'var(--primary-700)' : 'var(--neutral-700)', textDecoration: 'none' }}>{l}</a>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {hasPortal && (
              <Button variant="ghost" size="sm" icon="user" onClick={() => navigate('/portal')}>
                Espace patient
              </Button>
            )}
            {hasPortal && <div style={{ width: 1, height: 20, background: 'var(--neutral-200)' }}/>}
            <Button variant="secondary" size="sm" icon="stethoscope" onClick={() => navigate('/login')}>
              Connexion équipe
            </Button>
            {hasPortal && (
              <Button variant="primary" size="sm" iconRight="arrow-right" onClick={() => navigate('/portal')}>
                Prendre RDV
              </Button>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, var(--primary-900) 0%, var(--primary-700) 60%, var(--primary-800) 100%)', color: 'white' }}>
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
              Prenez rendez-vous en ligne avec plus de 60 médecins spécialistes, consultez en téléconsultation
              et gérez votre dossier médical où que vous soyez.
            </p>

            {/* Searchbar */}
            <Card padding={8} style={{ background: 'white', boxShadow: 'var(--shadow-xl)', maxWidth: 580, borderRadius: 16 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr auto', gap: 0, alignItems: 'center' }}>
                <div style={{ padding: '8px 14px', borderRight: '1px solid var(--neutral-100)' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>SPÉCIALITÉ</div>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="ex: Cardiologue"
                    style={{ border: 'none', outline: 'none', fontSize: 14, fontWeight: 500, width: '100%', color: 'var(--neutral-900)' }}/>
                </div>
                <div style={{ padding: '8px 14px', borderRight: '1px solid var(--neutral-100)' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>LIEU</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>Dakar, Plateau</div>
                </div>
                <div style={{ padding: '8px 14px' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 2 }}>QUAND</div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>Aujourd'hui</div>
                </div>
                <Button variant="primary" size="lg" icon="search" style={{ height: 56, padding: '0 22px', borderRadius: 12 }}>Chercher</Button>
              </div>
            </Card>

            <div style={{ display: 'flex', gap: 32, marginTop: 36 }}>
              {[{ v: '60+', l: 'Médecins' }, { v: '24/7', l: 'Urgences' }, { v: '15K+', l: 'Patients' }, { v: '98%', l: 'Satisfaction' }].map(s => (
                <div key={s.l}>
                  <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>{s.v}</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Hero image */}
          <div style={{ position: 'relative', height: 540 }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 380, height: 460, background: `url(${HERO_PHOTO}) center/cover`, borderRadius: 200, border: '8px solid rgba(255,255,255,0.1)', boxShadow: 'var(--shadow-xl)' }}/>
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
            <Card padding={14} style={{ position: 'absolute', bottom: 80, left: 30, width: 220, boxShadow: 'var(--shadow-xl)', borderRadius: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 8 }}>EN LIGNE MAINTENANT</div>
              <AvatarGroup people={TEAM_PHOTOS.map((src, i) => ({ name: `Dr ${i}`, src }))} max={4} size={32}/>
              <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 8 }}>
                <strong style={{ color: 'var(--accent)' }}>12 médecins</strong> disponibles en téléconsultation
              </div>
            </Card>
            <Card padding={14} style={{ position: 'absolute', bottom: 0, right: 30, boxShadow: 'var(--shadow-xl)', borderRadius: 14, width: 200 }}>
              <div style={{ display: 'flex', gap: 1, color: 'var(--warning-500)', marginBottom: 4 }}>
                {[1,2,3,4,5].map(i => <Icon key={i} name="star" size={14}/>)}
              </div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>4.9 / 5</div>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>basé sur 2,840 avis patients</div>
            </Card>
          </div>
        </div>
      </section>

      {/* Départements */}
      <section style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 40 }}>
          <div>
            <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>NOS DÉPARTEMENTS</div>
            <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>Une expertise médicale<br/>complète sous un seul toit.</h2>
          </div>
          <Button variant="ghost" iconRight="arrow-right">Voir tous les services</Button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          {DEPARTMENTS.map(d => (
            <Card key={d.id} hoverable padding={28}
              onMouseEnter={() => setHoveredDept(d.id)}
              onMouseLeave={() => setHoveredDept(null)}
              style={{ borderColor: hoveredDept === d.id ? 'var(--primary-300)' : 'var(--neutral-200)', background: hoveredDept === d.id ? 'var(--primary-50)' : 'white' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 }}>
                <div style={{ width: 56, height: 56, borderRadius: 14, background: hoveredDept === d.id ? 'var(--primary-700)' : 'var(--sky-100)', color: hoveredDept === d.id ? 'white' : 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                  <Icon name={d.icon} size={28} strokeWidth={1.5}/>
                </div>
                <Icon name="arrow-up-right" size={20} color={hoveredDept === d.id ? 'var(--primary-700)' : 'var(--neutral-300)'}/>
              </div>
              <h3 style={{ margin: '0 0 4px', fontSize: 19, fontWeight: 700, color: 'var(--neutral-900)' }}>{d.name}</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-500)' }}>{d.count} disponibles</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Médecins */}
      <section style={{ background: 'var(--neutral-50)', padding: '80px 0' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>NOTRE ÉQUIPE</div>
            <h2 className="h2" style={{ margin: 0, color: 'var(--primary-900)' }}>Des spécialistes à votre écoute</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
            {DOCTORS.map((d, i) => (
              <Card key={i} hoverable padding={0} style={{ overflow: 'hidden' }}>
                <div style={{ height: 240, background: `url(${d.photo}) center/cover`, position: 'relative' }}>
                  <div style={{ position: 'absolute', top: 12, right: 12 }}>
                    <Badge tone="success" dot>Disponible</Badge>
                  </div>
                </div>
                <div style={{ padding: 20 }}>
                  <h4 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>{d.name}</h4>
                  <div style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600, marginBottom: 12 }}>{d.spec}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--neutral-100)', paddingTop: 12 }}>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.exp} exp.</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 600 }}>
                      <Icon name="star" size={12} color="var(--warning-500)"/> {d.rating}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section style={{ maxWidth: 1280, margin: '0 auto', padding: '80px 32px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 60, alignItems: 'center' }}>
          <div style={{ position: 'relative', background: 'var(--sky-100)', borderRadius: 24, padding: 40, minHeight: 360 }}>
            <Avatar name="Mariama Bâ" size={56}/>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-900)', marginTop: 16 }}>Mariama Bâ, 34 ans</div>
            <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginBottom: 20 }}>Patiente depuis 2023</div>
            <p style={{ fontSize: 17, lineHeight: 1.5, color: 'var(--primary-900)', fontWeight: 500, margin: 0 }}>
              «&nbsp;J'ai pu consulter mon cardiologue depuis Saint-Louis sans me déplacer. L'équipe est attentive, et l'application m'envoie tous mes résultats directement.&nbsp;»
            </p>
          </div>
          <div>
            <div className="label-tiny" style={{ color: 'var(--accent)', marginBottom: 12 }}>POURQUOI MEDICARE 360</div>
            <h2 className="h2" style={{ margin: '0 0 24px', color: 'var(--primary-900)' }}>La santé qui vous suit, pas l'inverse.</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {[
                hasTeleconsult && { i: 'video',  t: 'Téléconsultation HD',       d: 'Consultez votre médecin en vidéo, où que vous soyez au Sénégal.' },
                              { i: 'file',   t: 'Dossier médical sécurisé',  d: 'Tous vos documents médicaux, vos ordonnances et résultats au même endroit.' },
                              { i: 'shield', t: 'Assurance & paiement mobile', d: 'Compatible IPM, Orange Money, Wave. Remboursements traités en moins de 48h.' },
              ].filter(Boolean).map(f => (
                <div key={f.t} style={{ display: 'flex', gap: 16 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, flexShrink: 0, background: 'var(--accent)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={f.i} size={20}/>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 4 }}>{f.t}</div>
                    <div style={{ fontSize: 13.5, color: 'var(--neutral-600)', lineHeight: 1.55 }}>{f.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ background: 'linear-gradient(135deg, var(--primary-900), var(--primary-700))', color: 'white', padding: '60px 0', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'var(--accent)', opacity: 0.2 }}/>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 32, fontWeight: 800, letterSpacing: '-0.025em' }}>Prêt à prendre rendez-vous ?</h3>
            <p style={{ margin: 0, fontSize: 15, opacity: 0.8 }}>Premier RDV ? Bénéficiez de 20% sur votre consultation.</p>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <Button variant="secondary" size="lg" icon="phone">Nous appeler</Button>
            {hasPortal && (
              <Button variant="accent" size="lg" iconRight="arrow-right" onClick={() => navigate('/portal')}>Prendre RDV maintenant</Button>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ background: 'var(--neutral-900)', color: 'rgba(255,255,255,0.7)', padding: '60px 0 24px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr 1fr', gap: 40, marginBottom: 48 }}>
            <div>
              <Logo src={logoSrc} name={structureName} color="white" accent="var(--accent)"/>
              <p style={{ fontSize: 13, lineHeight: 1.6, marginTop: 16, maxWidth: 280 }}>
                Plateforme de santé connectée pour les cliniques et hôpitaux d'Afrique de l'Ouest.
              </p>
            </div>
            {[
              { t: 'Patients',      l: ['Prendre RDV', 'Téléconsultation', 'Mon dossier', 'Urgences'] },
              { t: 'Établissement', l: ['Départements', 'Médecins', 'À propos', 'Carrières'] },
              { t: 'Ressources',    l: ['Blog santé', 'FAQ', 'Tarifs', 'Assurances'] },
              { t: 'Contact',       l: [phone1, phone2 !== phone1 ? phone2 : contactEmail, contactEmail, contactCity].filter((v, i, a) => a.indexOf(v) === i) },
            ].map(c => (
              <div key={c.t}>
                <div style={{ fontWeight: 700, color: 'white', marginBottom: 16, fontSize: 14 }}>{c.t}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {c.l.map(x => <a key={x} href="#" style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)' }}>{x}</a>)}
                </div>
              </div>
            ))}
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
    </div>
  );
}
