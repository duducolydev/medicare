/* === Screen D: Portail patient mobile === */

const PatientPortal = () => {
  const [view, setView] = React.useState('home'); // home | booking | teleconsult
  const [bookingStep, setBookingStep] = React.useState(0);
  const [selectedSpec, setSelectedSpec] = React.useState(null);
  const [selectedDoc, setSelectedDoc] = React.useState(null);
  const [selectedSlot, setSelectedSlot] = React.useState(null);

  const PhoneFrame = ({ children }) => (
    <div style={{
      width: 390, height: 780,
      background: '#0B1742', borderRadius: 48, padding: 12,
      boxShadow: '0 40px 80px -20px rgba(11,23,66,0.4), 0 0 0 1px rgba(255,255,255,0.1)',
      position: 'relative',
    }}>
      <div style={{ width: '100%', height: '100%', borderRadius: 38, background: 'white', overflow: 'hidden', position: 'relative' }}>
        {/* Status bar */}
        <div style={{ height: 44, padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)', flexShrink: 0 }}>
          <span style={{ fontFamily: 'var(--font-mono)' }}>9:41</span>
          <div style={{ width: 100, height: 28, background: '#0B1742', borderRadius: 18, position: 'absolute', left: '50%', transform: 'translateX(-50%)', top: 8 }}/>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <Icon name="globe" size={13}/>
            <Icon name="activity" size={13}/>
            <span style={{ fontSize: 11 }}>87%</span>
          </div>
        </div>
        {children}
      </div>
    </div>
  );

  // === HOME ===
  const HomeView = () => (
    <div style={{ height: 'calc(100% - 44px)', overflow: 'auto', background: 'var(--neutral-50)' }}>
      {/* Header */}
      <div style={{
        background: 'linear-gradient(155deg, var(--primary-800) 0%, var(--primary-700) 100%)',
        color: 'white', padding: '20px 24px 80px', position: 'relative', overflow: 'hidden',
      }}>
        <svg style={{ position: 'absolute', top: 0, right: -40, opacity: 0.08 }} width="200" height="200" viewBox="0 0 200 200">
          <defs><pattern id="hexp" width="30" height="34" patternUnits="userSpaceOnUse"><polygon points="15,2 28,9 28,25 15,32 2,25 2,9" fill="none" stroke="white"/></pattern></defs>
          <rect width="200" height="200" fill="url(#hexp)"/>
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13, opacity: 0.7 }}>Bonjour 👋</div>
            <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>Awa Sarr</div>
          </div>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="bell" size={18}/>
            </div>
            <span style={{ position: 'absolute', top: 8, right: 9, width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', border: '2px solid var(--primary-700)' }}/>
          </div>
        </div>

        {/* Search */}
        <div style={{ background: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(10px)', borderRadius: 14, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
          <Icon name="search" size={16} color="rgba(255,255,255,0.6)"/>
          <input placeholder="Médecin, spécialité, symptôme…" style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: 'white', fontSize: 13, fontFamily: 'inherit' }}/>
        </div>
      </div>

      {/* Floating: next RDV */}
      <div style={{ padding: '0 20px', marginTop: -60, marginBottom: 20 }}>
        <div style={{
          background: 'white', borderRadius: 16, padding: 16,
          boxShadow: 'var(--shadow-lg)', border: '1px solid var(--neutral-100)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <Badge tone="success" dot>Confirmé</Badge>
            <span style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>DANS 2H 18MIN</span>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
            <Avatar name="Aïssatou Diallo" size={48}/>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Dr. A. Diallo</div>
              <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Cardiologue · Bilan annuel</div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
            <div style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="calendar" size={14} color="var(--primary-700)"/>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Mardi 5 mai</span>
            </div>
            <div style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Icon name="clock" size={14} color="var(--primary-700)"/>
              <span style={{ fontSize: 12, fontWeight: 600, fontFamily: 'var(--font-mono)' }}>14:30</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="soft" size="sm" fullWidth>Reporter</Button>
            <Button variant="primary" size="sm" fullWidth icon="map-pin">Itinéraire</Button>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div style={{ padding: '0 20px', marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
          {[
            { i: 'plus', l: 'RDV', tone: 'primary', action: () => { setView('booking'); setBookingStep(0); } },
            { i: 'video', l: 'Téléconsult', tone: 'teal', action: () => setView('teleconsult') },
            { i: 'pill', l: 'Mes RX', tone: 'warning' },
            { i: 'file', l: 'Documents', tone: 'info' },
          ].map(a => {
            const c = a.tone === 'primary' ? '#1E40AF' : a.tone === 'teal' ? '#0D9488' : a.tone === 'warning' ? '#D97706' : '#3B82F6';
            return (
              <button key={a.l} onClick={a.action} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: 16,
                  background: `${c}12`, color: c,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Icon name={a.i} size={22} strokeWidth={1.75}/>
                </div>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-700)' }}>{a.l}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Health summary */}
      <div style={{ padding: '0 20px', marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Mes constantes</h3>
          <span style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Dernière màj 12 avr.</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {[
            { l: 'Tension', v: '128/82', u: 'mmHg', spark: [120, 124, 122, 130, 128], color: 'var(--warning-500)' },
            { l: 'Poids', v: '64', u: 'kg', spark: [66, 65, 65, 64, 64], color: 'var(--success-500)' },
          ].map(v => (
            <div key={v.l} style={{ background: 'white', padding: 12, borderRadius: 12, border: '1px solid var(--neutral-100)' }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>{v.l.toUpperCase()}</div>
              <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', marginTop: 2 }}>
                {v.v}<span style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 500, marginLeft: 4, fontFamily: 'var(--font-mono)' }}>{v.u}</span>
              </div>
              <div style={{ height: 24, marginTop: 4 }}>
                <Sparkline data={v.spark} color={v.color}/>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Documents recent */}
      <div style={{ padding: '0 20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Documents récents</h3>
          <button style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600 }}>Tout voir</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            { i: 'flask', t: 'Bilan sanguin', d: '12 avr. · Dr. Diallo', s: 'Nouveau' },
            { i: 'pill', t: 'Ordonnance Amlodipine', d: '12 avr. · 3 mois', s: null },
          ].map((d, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 12, background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)' }}>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--primary-50)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={d.i} size={18}/>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{d.t}</div>
                <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{d.d}</div>
              </div>
              {d.s && <Badge tone="teal" size="xs">{d.s}</Badge>}
              <Icon name="chevron-right" size={14} color="var(--neutral-400)"/>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  // === BOOKING ===
  const specialties = [
    { id: 'cardio', name: 'Cardiologie', icon: 'department-cardio', count: 12 },
    { id: 'gen', name: 'Médecine générale', icon: 'department-general', count: 24 },
    { id: 'gyno', name: 'Gynécologie', icon: 'department-gyno', count: 6 },
    { id: 'ped', name: 'Pédiatrie', icon: 'department-pediatric', count: 8 },
    { id: 'neuro', name: 'Neurologie', icon: 'department-neuro', count: 5 },
    { id: 'ortho', name: 'Orthopédie', icon: 'department-ortho', count: 7 },
  ];
  const docs = [
    { name: 'Dr. Aïssatou Diallo', exp: '15 ans', rating: 4.9, next: 'Aujourd\'hui 14h30' },
    { name: 'Dr. Mariama Sow', exp: '11 ans', rating: 4.8, next: 'Demain 09h00' },
    { name: 'Dr. Ousmane Kane', exp: '8 ans', rating: 4.7, next: 'Jeu. 15h45' },
  ];
  const slots = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '14:00', '14:30', '15:00', '15:30', '16:00'];

  const BookingView = () => (
    <div style={{ height: 'calc(100% - 44px)', display: 'flex', flexDirection: 'column', background: 'white' }}>
      <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={() => bookingStep === 0 ? setView('home') : setBookingStep(bookingStep - 1)} style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrow-left" size={16}/>
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>ÉTAPE {bookingStep + 1} / 3</div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>
            {bookingStep === 0 ? 'Choisir une spécialité' : bookingStep === 1 ? 'Choisir un médecin' : 'Choisir un créneau'}
          </div>
        </div>
      </div>

      {/* Stepper */}
      <div style={{ padding: '12px 20px', display: 'flex', gap: 6 }}>
        {[0, 1, 2].map(s => (
          <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: s <= bookingStep ? 'var(--accent)' : 'var(--neutral-200)' }}/>
        ))}
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '8px 20px 20px' }}>
        {bookingStep === 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {specialties.map(s => (
              <button key={s.id} onClick={() => { setSelectedSpec(s); setBookingStep(1); }} style={{
                padding: 16, borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)',
                textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 12,
              }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--sky-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={s.icon} size={22} strokeWidth={1.5}/>
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{s.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{s.count} médecins</div>
                </div>
              </button>
            ))}
          </div>
        )}
        {bookingStep === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 4 }}>{selectedSpec?.name} — {docs.length} médecins disponibles</div>
            {docs.map((d, i) => (
              <button key={i} onClick={() => { setSelectedDoc(d); setBookingStep(2); }} style={{
                padding: 14, borderRadius: 14, background: 'white', border: '1.5px solid var(--neutral-200)',
                textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12,
              }}>
                <Avatar name={d.name} size={48}/>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{d.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginBottom: 4 }}>{d.exp} · ⭐ {d.rating}</div>
                  <Badge tone="teal" size="xs" icon="clock">{d.next}</Badge>
                </div>
                <Icon name="chevron-right" size={16} color="var(--neutral-400)"/>
              </button>
            ))}
          </div>
        )}
        {bookingStep === 2 && (
          <div>
            <Card padding={14} style={{ marginBottom: 16, background: 'var(--neutral-50)', border: 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={selectedDoc?.name || 'A B'} size={36}/>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{selectedDoc?.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{selectedSpec?.name}</div>
                </div>
              </div>
            </Card>
            <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 8 }}>JEUDI 7 MAI 2026</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
              {slots.map(s => (
                <button key={s} onClick={() => setSelectedSlot(s)} style={{
                  padding: '10px 0', borderRadius: 10, fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600,
                  background: selectedSlot === s ? 'var(--primary-700)' : 'white',
                  color: selectedSlot === s ? 'white' : 'var(--neutral-800)',
                  border: `1.5px solid ${selectedSlot === s ? 'var(--primary-700)' : 'var(--neutral-200)'}`,
                }}>{s}</button>
              ))}
            </div>
            <Button variant="accent" size="lg" fullWidth disabled={!selectedSlot} icon="check" onClick={() => { setView('home'); setBookingStep(0); setSelectedSlot(null); }}>
              Confirmer le RDV
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  // === TELECONSULT ===
  const TeleconsultView = () => (
    <div style={{ height: 'calc(100% - 44px)', background: '#0B1742', position: 'relative', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', inset: 0,
        background: `linear-gradient(135deg, rgba(11,23,66,0.3), rgba(30,64,175,0.5)), url(${'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=600&q=80'}) center/cover`,
      }}/>
      {/* Top bar */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 5 }}>
        <button onClick={() => setView('home')} style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(10px)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevron-left" size={18}/>
        </button>
        <div style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(10px)', padding: '8px 14px', borderRadius: 999, color: 'white', fontSize: 12, fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--danger-500)', animation: 'pulse-soft 1.5s infinite' }}/>
          12:34
        </div>
        <button style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(10px)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="message" size={18}/>
        </button>
      </div>

      {/* Doctor name overlay */}
      <div style={{ position: 'absolute', bottom: 180, left: 16, color: 'white', zIndex: 5 }}>
        <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 2 }}>Dr. A. Diallo</div>
        <Badge tone="success" dot size="sm">Connecté · HD</Badge>
      </div>

      {/* PiP self view */}
      <div style={{
        position: 'absolute', top: 80, right: 16, width: 100, height: 140,
        background: `linear-gradient(135deg, var(--neutral-700), var(--neutral-900))`,
        borderRadius: 14, border: '2px solid white',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 8,
        boxShadow: '0 8px 24px rgba(0,0,0,0.3)', zIndex: 5,
      }}>
        <div style={{ color: 'white', fontSize: 10, fontWeight: 600, opacity: 0.7 }}>Vous</div>
      </div>

      {/* Bottom controls */}
      <div style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        background: 'linear-gradient(180deg, transparent, rgba(0,0,0,0.7))',
        padding: '60px 20px 30px', display: 'flex', justifyContent: 'center', gap: 14, zIndex: 5,
      }}>
        {[
          { i: 'mic', bg: 'rgba(255,255,255,0.15)' },
          { i: 'video', bg: 'rgba(255,255,255,0.15)' },
          { i: 'phone', bg: 'var(--danger-500)', size: 64 },
          { i: 'message', bg: 'rgba(255,255,255,0.15)' },
          { i: 'more-h', bg: 'rgba(255,255,255,0.15)' },
        ].map((b, i) => (
          <button key={i} style={{
            width: b.size || 52, height: b.size || 52, borderRadius: '50%',
            background: b.bg, color: 'white', backdropFilter: 'blur(10px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon name={b.i} size={b.size ? 26 : 20}/>
          </button>
        ))}
      </div>
    </div>
  );

  // Bottom nav
  const BottomNav = () => (
    <div style={{
      position: 'absolute', bottom: 0, left: 0, right: 0,
      background: 'white', borderTop: '1px solid var(--neutral-100)',
      padding: '8px 16px 20px', display: 'flex', justifyContent: 'space-around',
    }}>
      {[
        { i: 'home', l: 'Accueil', active: true },
        { i: 'calendar', l: 'Mes RDV' },
        { i: 'message', l: 'Messages' },
        { i: 'user', l: 'Profil' },
      ].map(n => (
        <button key={n.l} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '6px 16px' }}>
          <Icon name={n.i} size={20} color={n.active ? 'var(--primary-700)' : 'var(--neutral-400)'} strokeWidth={n.active ? 2 : 1.75}/>
          <span style={{ fontSize: 10, fontWeight: 600, color: n.active ? 'var(--primary-700)' : 'var(--neutral-400)' }}>{n.l}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div style={{
      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(ellipse at center, var(--sky-100) 0%, var(--neutral-50) 80%)',
      overflow: 'auto', padding: 40,
    }}>
      <div style={{ display: 'flex', gap: 40, alignItems: 'center' }}>
        {/* Side info */}
        <div style={{ maxWidth: 360 }}>
          <Badge tone="teal" size="md">Mobile-first · Portail patient</Badge>
          <h2 className="h2" style={{ margin: '16px 0 12px', color: 'var(--primary-900)' }}>
            Pensé pour le mobile en premier.
          </h2>
          <p style={{ color: 'var(--neutral-600)', lineHeight: 1.6, marginBottom: 20 }}>
            Au Sénégal, 84% des consultations en ligne se font depuis un téléphone.
            Hit targets ≥ 44px, transitions douces, fonctionne en 3G.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant={view === 'home' ? 'primary' : 'secondary'} size="sm" onClick={() => setView('home')}>Accueil</Button>
            <Button variant={view === 'booking' ? 'primary' : 'secondary'} size="sm" onClick={() => { setView('booking'); setBookingStep(0); }}>Prise de RDV</Button>
            <Button variant={view === 'teleconsult' ? 'primary' : 'secondary'} size="sm" onClick={() => setView('teleconsult')}>Téléconsultation</Button>
          </div>

          <div style={{ marginTop: 32, padding: 16, background: 'white', borderRadius: 12, border: '1px solid var(--neutral-200)', fontSize: 12, color: 'var(--neutral-600)', lineHeight: 1.6 }}>
            <strong style={{ color: 'var(--neutral-900)', display: 'block', marginBottom: 6 }}>💡 États couverts</strong>
            • Connexion lente : skeleton loaders<br/>
            • Hors-ligne : doc accessibles en cache<br/>
            • Multilingue : FR / EN / Wolof<br/>
            • Paiement : Orange Money, Wave, IPM
          </div>
        </div>

        {/* Phone */}
        <PhoneFrame>
          {view === 'home' && <><HomeView/><BottomNav/></>}
          {view === 'booking' && <BookingView/>}
          {view === 'teleconsult' && <TeleconsultView/>}
        </PhoneFrame>
      </div>
    </div>
  );
};

window.PatientPortal = PatientPortal;