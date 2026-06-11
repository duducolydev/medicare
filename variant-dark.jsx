/* === Variant: Dark Glass (Style 5) — Hero medical platform === */

const DarkGlassHero = ({ onNavigate }) => {
  const [activeStat, setActiveStat] = React.useState(0);
  const stats = [
    { label: 'Patients suivis', value: '124K', sub: '+18% ce mois' },
    { label: 'Médecins partenaires', value: '847', sub: '12 spécialités' },
    { label: 'Délai moyen RDV', value: '2.4j', sub: '−40% en 2025' },
    { label: 'Téléconsultations', value: '38K', sub: 'ce trimestre' },
  ];

  React.useEffect(() => {
    const i = setInterval(() => setActiveStat(s => (s + 1) % 4), 3500);
    return () => clearInterval(i);
  }, []);

  return (
    <div style={{
      flex: 1, overflow: 'auto', position: 'relative',
      background: '#06091C',
      color: '#F0F4FF',
      fontFamily: "'Plus Jakarta Sans', sans-serif",
    }}>
      {/* Aurora background */}
      <div style={{
        position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none',
      }}>
        <div style={{
          position: 'absolute', top: '-20%', left: '-10%', width: 700, height: 700,
          background: 'radial-gradient(circle, rgba(120, 100, 255, 0.35) 0%, transparent 65%)',
          filter: 'blur(60px)',
        }}/>
        <div style={{
          position: 'absolute', top: '10%', right: '-15%', width: 800, height: 800,
          background: 'radial-gradient(circle, rgba(20, 200, 200, 0.28) 0%, transparent 60%)',
          filter: 'blur(80px)',
        }}/>
        <div style={{
          position: 'absolute', bottom: '-30%', left: '20%', width: 900, height: 600,
          background: 'radial-gradient(circle, rgba(255, 100, 180, 0.18) 0%, transparent 65%)',
          filter: 'blur(80px)',
        }}/>
        {/* grid overlay */}
        <div style={{
          position: 'absolute', inset: 0, opacity: 0.4,
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}/>
      </div>

      <div style={{ position: 'relative', zIndex: 1 }}>
        {/* Nav */}
        <header style={{
          padding: '24px 48px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, #7C3AED 0%, #06B6D4 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 20px rgba(124, 58, 237, 0.5)',
            }}>
              <Icon name="heart" size={18} color="white"/>
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>MediCare 360</div>
          </div>
          <nav style={{ display: 'flex', gap: 32, fontSize: 13, fontWeight: 500 }}>
            {['Plateforme', 'Médecins', 'Patients', 'Pharmacies', 'Tarifs'].map(l => (
              <a key={l} style={{ color: 'rgba(240, 244, 255, 0.7)', cursor: 'pointer' }}>{l}</a>
            ))}
          </nav>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={{
              padding: '10px 18px', borderRadius: 999,
              background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(20px)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#F0F4FF', fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            }}>Connexion</button>
            <button style={{
              padding: '10px 20px', borderRadius: 999,
              background: 'linear-gradient(135deg, #7C3AED 0%, #06B6D4 100%)',
              color: 'white', fontSize: 13, fontWeight: 700, fontFamily: 'inherit',
              boxShadow: '0 4px 24px rgba(124, 58, 237, 0.4)',
            }}>Demander une démo</button>
          </div>
        </header>

        {/* Hero */}
        <section style={{ padding: '64px 48px 48px', maxWidth: 1280, margin: '0 auto' }}>
          {/* Pill announcement */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 10,
            padding: '6px 14px 6px 6px', borderRadius: 999,
            background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(20px)',
            border: '1px solid rgba(255,255,255,0.12)', marginBottom: 28,
            fontSize: 12, fontWeight: 600,
          }}>
            <span style={{ background: 'linear-gradient(135deg, #7C3AED, #06B6D4)', padding: '3px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 700 }}>NEW</span>
            <span style={{ color: 'rgba(240,244,255,0.85)' }}>IA de tri symptômes — disponible en 4 langues locales</span>
            <Icon name="arrow-right" size={12} color="rgba(240,244,255,0.5)"/>
          </div>

          <h1 style={{
            fontSize: 88, fontWeight: 300, lineHeight: 1.02, letterSpacing: '-0.04em',
            margin: 0, fontFamily: "'Instrument Serif', serif", maxWidth: 1100,
          }}>
            La santé connectée,<br/>
            <span style={{
              fontStyle: 'italic',
              background: 'linear-gradient(135deg, #C4B5FD 0%, #67E8F9 60%, #FBCFE8 100%)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>pensée pour l'Afrique.</span>
          </h1>
          <p style={{
            fontSize: 18, lineHeight: 1.6, color: 'rgba(240,244,255,0.65)',
            margin: '28px 0 40px', maxWidth: 580, fontWeight: 400,
          }}>
            Une plateforme unifiée qui relie patients, médecins et pharmacies — du diagnostic au suivi, en présentiel ou à distance.
          </p>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 64 }}>
            <button style={{
              padding: '16px 28px', borderRadius: 999,
              background: 'linear-gradient(135deg, #7C3AED 0%, #06B6D4 100%)',
              color: 'white', fontSize: 14, fontWeight: 700, fontFamily: 'inherit',
              boxShadow: '0 8px 32px rgba(124, 58, 237, 0.45)',
              display: 'flex', alignItems: 'center', gap: 8,
            }}>Commencer gratuitement <Icon name="arrow-right" size={14} color="white"/></button>
            <button style={{
              padding: '16px 24px', borderRadius: 999,
              background: 'rgba(255,255,255,0.06)', backdropFilter: 'blur(20px)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#F0F4FF', fontSize: 14, fontWeight: 600, fontFamily: 'inherit',
              display: 'flex', alignItems: 'center', gap: 8,
            }}>
              <div style={{ width: 24, height: 24, borderRadius: 999, background: 'rgba(255,255,255,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ width: 0, height: 0, borderLeft: '6px solid white', borderTop: '4px solid transparent', borderBottom: '4px solid transparent', marginLeft: 2 }}/>
              </div>
              Voir la démo (2:14)
            </button>
          </div>

          {/* Stats glass row */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16,
          }}>
            {stats.map((s, i) => (
              <div key={i} style={{
                padding: 24, borderRadius: 20,
                background: i === activeStat ? 'rgba(124, 58, 237, 0.12)' : 'rgba(255,255,255,0.04)',
                backdropFilter: 'blur(24px)',
                border: `1px solid ${i === activeStat ? 'rgba(167, 139, 250, 0.4)' : 'rgba(255,255,255,0.1)'}`,
                transition: 'all 0.6s ease',
                position: 'relative', overflow: 'hidden',
              }}>
                {i === activeStat && (
                  <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0, height: 1,
                    background: 'linear-gradient(90deg, transparent, #C4B5FD, transparent)',
                  }}/>
                )}
                <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.5)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 8 }}>{s.label}</div>
                <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.03em', fontFamily: "'Instrument Serif', serif", fontStyle: 'italic' }}>{s.value}</div>
                <div style={{ fontSize: 12, color: 'rgba(167, 139, 250, 0.9)', marginTop: 4 }}>{s.sub}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Floating dashboard preview */}
        <section style={{ padding: '32px 48px 64px', maxWidth: 1280, margin: '0 auto' }}>
          <div style={{
            borderRadius: 24, overflow: 'hidden',
            background: 'rgba(15, 22, 45, 0.6)', backdropFilter: 'blur(30px)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 32px 80px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.05) inset',
            padding: 24,
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 280px', gap: 16, height: 380 }}>
              {/* Sidebar */}
              <div style={{
                background: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 20,
                border: '1px solid rgba(255,255,255,0.06)',
              }}>
                <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.5)', fontWeight: 700, letterSpacing: '0.06em', marginBottom: 12 }}>NAVIGATION</div>
                {[
                  { i: 'home', l: 'Tableau de bord', active: true },
                  { i: 'calendar', l: 'Agenda' },
                  { i: 'users', l: 'Patients' },
                  { i: 'file-text', l: 'Dossiers' },
                  { i: 'pill', l: 'Pharmacie' },
                  { i: 'bar-chart', l: 'Rapports' },
                ].map((item, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 12px', borderRadius: 10, marginBottom: 4,
                    background: item.active ? 'linear-gradient(90deg, rgba(124,58,237,0.25), transparent)' : 'transparent',
                    color: item.active ? '#F0F4FF' : 'rgba(240,244,255,0.6)',
                    fontSize: 13, fontWeight: 600,
                    borderLeft: item.active ? '2px solid #A78BFA' : '2px solid transparent',
                  }}>
                    <Icon name={item.i} size={15} color={item.active ? '#A78BFA' : 'rgba(240,244,255,0.5)'}/>
                    {item.l}
                  </div>
                ))}
              </div>

              {/* Main chart */}
              <div style={{
                background: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 24,
                border: '1px solid rgba(255,255,255,0.06)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.5)', fontWeight: 700, letterSpacing: '0.06em' }}>CONSULTATIONS</div>
                    <div style={{ fontSize: 32, fontWeight: 300, fontFamily: "'Instrument Serif', serif", fontStyle: 'italic', marginTop: 4 }}>2 487</div>
                    <div style={{ fontSize: 12, color: '#67E8F9' }}>↑ 23.5% sur 30 jours</div>
                  </div>
                  <div style={{ display: 'flex', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 999, background: '#A78BFA' }}/>
                      <span style={{ fontSize: 11, color: 'rgba(240,244,255,0.7)' }}>Présentiel</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 8, height: 8, borderRadius: 999, background: '#67E8F9' }}/>
                      <span style={{ fontSize: 11, color: 'rgba(240,244,255,0.7)' }}>Téléconsult.</span>
                    </div>
                  </div>
                </div>

                {/* Mini SVG line chart with glow */}
                <svg viewBox="0 0 600 220" style={{ width: '100%', height: 220 }}>
                  <defs>
                    <linearGradient id="darkLineGrad" x1="0" x2="1">
                      <stop offset="0%" stopColor="#A78BFA"/>
                      <stop offset="100%" stopColor="#67E8F9"/>
                    </linearGradient>
                    <linearGradient id="darkAreaGrad" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.3"/>
                      <stop offset="100%" stopColor="#A78BFA" stopOpacity="0"/>
                    </linearGradient>
                    <filter id="glow"><feGaussianBlur stdDeviation="3"/></filter>
                  </defs>
                  {[40, 80, 120, 160].map(y => (
                    <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1"/>
                  ))}
                  <path d="M 0 140 L 60 120 L 120 130 L 180 100 L 240 110 L 300 80 L 360 95 L 420 60 L 480 70 L 540 40 L 600 50 L 600 220 L 0 220 Z"
                    fill="url(#darkAreaGrad)"/>
                  <path d="M 0 140 L 60 120 L 120 130 L 180 100 L 240 110 L 300 80 L 360 95 L 420 60 L 480 70 L 540 40 L 600 50"
                    fill="none" stroke="url(#darkLineGrad)" strokeWidth="2.5" filter="url(#glow)"/>
                  <path d="M 0 140 L 60 120 L 120 130 L 180 100 L 240 110 L 300 80 L 360 95 L 420 60 L 480 70 L 540 40 L 600 50"
                    fill="none" stroke="url(#darkLineGrad)" strokeWidth="2"/>
                  {/* Cyan secondary line */}
                  <path d="M 0 170 L 60 165 L 120 150 L 180 155 L 240 140 L 300 130 L 360 125 L 420 115 L 480 110 L 540 95 L 600 90"
                    fill="none" stroke="#67E8F9" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7"/>
                  <circle cx="540" cy="40" r="6" fill="#A78BFA"/>
                  <circle cx="540" cy="40" r="12" fill="#A78BFA" opacity="0.3"/>
                </svg>
              </div>

              {/* Right column: quick actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{
                  background: 'linear-gradient(135deg, rgba(124,58,237,0.2), rgba(6,182,212,0.15))',
                  borderRadius: 16, padding: 18,
                  border: '1px solid rgba(167, 139, 250, 0.3)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: 'rgba(167,139,250,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="zap" size={14} color="#C4B5FD"/>
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.7)', fontWeight: 600, letterSpacing: '0.04em' }}>IA SUGGESTION</div>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.4, color: '#F0F4FF' }}>
                    3 patients à risque de no-show demain. Activer rappels SMS ?
                  </div>
                  <button style={{
                    marginTop: 12, padding: '8px 14px', borderRadius: 999,
                    background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)',
                    color: '#F0F4FF', fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit',
                  }}>Activer →</button>
                </div>

                <div style={{
                  background: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 18,
                  border: '1px solid rgba(255,255,255,0.06)', flex: 1,
                }}>
                  <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.5)', fontWeight: 700, letterSpacing: '0.06em', marginBottom: 12 }}>EN LIGNE</div>
                  {[
                    { name: 'Dr. A. Diallo', s: 'green' },
                    { name: 'Dr. M. Sow', s: 'green' },
                    { name: 'Dr. F. Ndiaye', s: 'amber' },
                  ].map((d, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
                      <div style={{ position: 'relative' }}>
                        <Avatar name={d.name} size={28}/>
                        <div style={{
                          position: 'absolute', bottom: -1, right: -1, width: 9, height: 9, borderRadius: 999,
                          background: d.s === 'green' ? '#10B981' : '#F59E0B',
                          border: '2px solid #0F162D',
                        }}/>
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{d.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Trust bar */}
          <div style={{
            marginTop: 48, padding: '24px 0', borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 32,
          }}>
            <div style={{ fontSize: 11, color: 'rgba(240,244,255,0.4)', fontWeight: 600, letterSpacing: '0.08em' }}>UTILISÉ PAR</div>
            <div style={{ display: 'flex', gap: 48, opacity: 0.5 }}>
              {['Hôpital Principal', 'Clinique Madeleine', 'Pasteur Dakar', 'CHU Aristide Le Dantec', 'Polyclinique du Plateau'].map(n => (
                <div key={n} style={{ fontSize: 13, fontWeight: 600, color: 'rgba(240,244,255,0.7)' }}>{n}</div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

window.DarkGlassHero = DarkGlassHero;