/* === Screen B: Dashboard admin médical === */

const Sidebar = ({ active, onNavigate }) => {
  const items = [
    { id: 'dashboard', label: 'Tableau de bord', icon: 'home' },
    { id: 'agenda', label: 'Agenda & RDV', icon: 'calendar', badge: 12 },
    { id: 'patients', label: 'Patients', icon: 'users' },
    { id: 'consultations', label: 'Consultations', icon: 'stethoscope' },
    { id: 'teleconsult', label: 'Téléconsultation', icon: 'video' },
    { id: 'pharmacy', label: 'Pharmacie & stock', icon: 'pill' },
    { id: 'billing', label: 'Facturation', icon: 'wallet' },
    { id: 'staff', label: 'Personnel', icon: 'user' },
    { id: 'analytics', label: 'Analytique', icon: 'chart-bar' },
  ];
  const lower = [
    { id: 'settings', label: 'Paramètres', icon: 'settings' },
    { id: 'help', label: 'Aide', icon: 'info' },
  ];

  return (
    <aside style={{
      width: 248, background: 'white', borderRight: '1px solid var(--neutral-100)',
      display: 'flex', flexDirection: 'column', padding: '20px 14px',
      flexShrink: 0,
    }}>
      <div style={{ padding: '4px 10px 24px' }}>
        <Logo size={30}/>
      </div>

      {/* Établissement */}
      <div style={{
        margin: '0 0 20px', padding: '12px 12px', borderRadius: 10,
        background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: 8, background: 'var(--primary-700)',
          color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}><Icon name="building" size={18}/></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Clinique Pasteur</div>
          <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Dakar · Plateau</div>
        </div>
        <Icon name="chevron-down" size={14} color="var(--neutral-400)"/>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {items.map(it => (
          <button key={it.id} onClick={() => onNavigate?.(it.id)} style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '10px 12px', borderRadius: 10,
            background: active === it.id ? 'var(--primary-50)' : 'transparent',
            color: active === it.id ? 'var(--primary-700)' : 'var(--neutral-700)',
            fontWeight: active === it.id ? 600 : 500, fontSize: 13.5,
            position: 'relative', textAlign: 'left',
          }}>
            <Icon name={it.icon} size={18} strokeWidth={active === it.id ? 2 : 1.75}/>
            <span style={{ flex: 1 }}>{it.label}</span>
            {it.badge && (
              <span style={{ background: 'var(--accent)', color: 'white', fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 10, minWidth: 20, textAlign: 'center' }}>{it.badge}</span>
            )}
          </button>
        ))}
      </nav>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {lower.map(it => (
          <button key={it.id} style={{
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '10px 12px', borderRadius: 10,
            color: 'var(--neutral-600)', fontSize: 13.5, textAlign: 'left',
          }}>
            <Icon name={it.icon} size={18}/>
            {it.label}
          </button>
        ))}
        <div style={{ marginTop: 16, padding: '12px', background: 'var(--neutral-50)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Avatar name="Dr. Aïssatou Diallo" size={34} status="online"/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Dr. A. Diallo</div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Cardiologue</div>
          </div>
          <button style={{ color: 'var(--neutral-400)' }}><Icon name="logout" size={16}/></button>
        </div>
      </div>
    </aside>
  );
};

const Topbar = ({ title, subtitle, onNavigate, compact = false }) => (
  <header style={{
    height: 68, padding: '0 32px', background: 'white',
    borderBottom: '1px solid var(--neutral-100)', display: 'flex',
    alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 16,
  }}>
    <div style={{ minWidth: 0, flex: '0 1 auto' }}>
      <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2, whiteSpace: 'nowrap' }}>{subtitle || 'Aujourd\'hui · Mardi 5 mai 2026'}</div>
      <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
      {!compact && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 14px', width: 280,
        }}>
          <Icon name="search" size={16} color="var(--neutral-500)"/>
          <input placeholder="Rechercher patient, RDV…" style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, flex: 1, minWidth: 0 }}/>
          <kbd style={{ fontSize: 10, color: 'var(--neutral-500)', background: 'white', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--neutral-200)', fontFamily: 'var(--font-mono)' }}>⌘K</kbd>
        </div>
      )}
      {compact && (
        <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="search" size={18} color="var(--neutral-700)"/>
        </button>
      )}
      <Button variant="secondary" size="sm" icon="plus">Nouveau RDV</Button>
      <button style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <Icon name="bell" size={18} color="var(--neutral-700)"/>
        <span style={{ position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: '50%', background: 'var(--danger-500)', border: '2px solid var(--neutral-50)' }}/>
      </button>
      <Avatar name="Aïssatou Diallo" size={40} status="online"/>
    </div>
  </header>
);

const Dashboard = ({ onNavigate }) => {
  const kpis = [
    { label: 'RDV aujourd\'hui', value: '47', delta: '+12%', icon: 'calendar', color: 'primary', spark: [12, 18, 15, 22, 28, 25, 47] },
    { label: 'Patients vus', value: '32', delta: '+8%', icon: 'users', color: 'teal', spark: [22, 18, 25, 28, 24, 30, 32] },
    { label: 'Revenus du jour', value: '1.85M', delta: '+24%', icon: 'wallet', color: 'success', spark: [800, 920, 1100, 1300, 1500, 1700, 1850] },
    { label: 'Taux occupation', value: '78%', delta: '-3%', deltaType: 'down', icon: 'activity', color: 'warning', spark: [82, 84, 79, 81, 76, 80, 78] },
  ];

  const upcomingRdv = [
    { time: '14:30', patient: 'Awa Sarr', age: 34, motif: 'Consultation cardio', dr: 'Dr. Diallo', status: 'confirmed', type: 'Présentiel' },
    { time: '14:45', patient: 'Cheikh Ndiaye', age: 52, motif: 'Suivi diabète', dr: 'Dr. Touré', status: 'confirmed', type: 'Téléconsult.' },
    { time: '15:00', patient: 'Bineta Fall', age: 28, motif: 'Échographie', dr: 'Dr. Ndiaye', status: 'pending', type: 'Présentiel' },
    { time: '15:15', patient: 'Modou Diop', age: 8, motif: 'Vaccination', dr: 'Dr. Sow', status: 'confirmed', type: 'Présentiel' },
    { time: '15:30', patient: 'Khady Bâ', age: 45, motif: 'Bilan annuel', dr: 'Dr. Diallo', status: 'pending', type: 'Présentiel' },
  ];

  const alerts = [
    { tone: 'danger', icon: 'alert', t: '3 médicaments en rupture', d: 'Paracétamol 500mg, Insuline rapide, Amoxicilline', action: 'Commander' },
    { tone: 'warning', icon: 'wallet', t: '8 factures en retard', d: 'Total : 2.4M FCFA — assurance NSIA principalement', action: 'Relancer' },
    { tone: 'info', icon: 'flask', t: '12 résultats labo en attente', d: 'À transmettre aux médecins prescripteurs', action: 'Voir' },
  ];

  return (
    <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)' }}>
      <Topbar title="Bienvenue, Dr. Diallo 👋" subtitle="MARDI 5 MAI 2026 · 14H22"/>

      <div style={{ padding: '24px 32px 40px' }}>
        {/* KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {kpis.map(k => <KpiCard key={k.label} {...k} sparkData={k.spark}/>)}
        </div>

        {/* Main grid: Chart + Alerts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, marginBottom: 24 }}>
          <Card padding={24}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Fréquentation hebdomadaire</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>RDV honorés vs prévus · 7 derniers jours</div>
              </div>
              <Tabs variant="pills" tabs={[{ value: 'w', label: '7j' }, { value: 'm', label: '30j' }, { value: 'q', label: '90j' }]} value="w" onChange={() => {}}/>
            </div>
            <LineChart
              data={[[28, 35, 42, 38, 47, 25, 47], [30, 38, 45, 42, 50, 28, 50]]}
              labels={['Mer', 'Jeu', 'Ven', 'Sam', 'Dim', 'Lun', 'Mar']}
              height={220}
            />
            <div style={{ display: 'flex', gap: 24, marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--neutral-100)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--primary-500)' }}/>
                <span style={{ color: 'var(--neutral-600)' }}>Honorés</span>
                <span style={{ fontWeight: 700, color: 'var(--neutral-900)' }}>262</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: 'var(--accent)' }}/>
                <span style={{ color: 'var(--neutral-600)' }}>Prévus</span>
                <span style={{ fontWeight: 700, color: 'var(--neutral-900)' }}>283</span>
              </div>
              <div style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--neutral-500)' }}>
                Taux d'honoration : <strong style={{ color: 'var(--success-600)' }}>92.6%</strong>
              </div>
            </div>
          </Card>

          {/* Alertes */}
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Alertes & actions</h3>
              <Badge tone="danger" size="sm">3 urgents</Badge>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {alerts.map((a, i) => (
                <div key={i} style={{
                  padding: 14, borderRadius: 10,
                  background: `var(--${a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warning' : 'sky'}-50)`,
                  border: `1px solid var(--${a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warning' : 'primary'}-100)`,
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                    <Icon name={a.icon} size={18} color={`var(--${a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warning' : 'primary'}-600)`}/>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 2 }}>{a.t}</div>
                      <div style={{ fontSize: 12, color: 'var(--neutral-600)', lineHeight: 1.4 }}>{a.d}</div>
                    </div>
                  </div>
                  <button style={{
                    marginTop: 10, width: '100%', textAlign: 'center', padding: '6px 0',
                    background: 'white', borderRadius: 8, fontSize: 12, fontWeight: 600,
                    color: `var(--${a.tone === 'danger' ? 'danger' : a.tone === 'warning' ? 'warning' : 'primary'}-700)`,
                    border: '1px solid var(--neutral-200)',
                  }}>{a.action} →</button>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Bottom: RDV upcoming + performance */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16 }}>
          <Card padding={0}>
            <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--neutral-100)' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Prochains RDV imminents</h3>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>Dans les 90 prochaines minutes</div>
              </div>
              <button onClick={() => onNavigate?.('agenda')} style={{ fontSize: 12.5, color: 'var(--primary-700)', fontWeight: 600 }}>Voir l'agenda complet →</button>
            </div>
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '60px 1.5fr 2fr 1.2fr 110px 36px', padding: '10px 24px', fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase', borderBottom: '1px solid var(--neutral-100)' }}>
                <div>Heure</div>
                <div>Patient</div>
                <div>Motif & médecin</div>
                <div>Type</div>
                <div>Statut</div>
                <div></div>
              </div>
              {upcomingRdv.map((r, i) => (
                <div key={i} style={{
                  display: 'grid', gridTemplateColumns: '60px 1.5fr 2fr 1.2fr 110px 36px',
                  padding: '14px 24px', alignItems: 'center', fontSize: 13,
                  borderBottom: i < upcomingRdv.length - 1 ? '1px solid var(--neutral-100)' : 'none',
                }}>
                  <div style={{ fontWeight: 700, color: 'var(--primary-700)', fontFamily: 'var(--font-mono)' }}>{r.time}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Avatar name={r.patient} size={32}/>
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{r.patient}</div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{r.age} ans</div>
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--neutral-800)' }}>{r.motif}</div>
                    <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>{r.dr}</div>
                  </div>
                  <div>
                    <Badge tone={r.type.startsWith('Tél') ? 'teal' : 'primary'} size="sm" icon={r.type.startsWith('Tél') ? 'video' : 'building'}>{r.type}</Badge>
                  </div>
                  <div><RdvStatus status={r.status}/></div>
                  <button style={{ color: 'var(--neutral-400)' }}><Icon name="more-h" size={16}/></button>
                </div>
              ))}
            </div>
          </Card>

          {/* Performance médecins */}
          <Card padding={20}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Performance équipe</h3>
              <button style={{ fontSize: 12, color: 'var(--neutral-500)' }}><Icon name="more-h" size={16}/></button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginBottom: 20 }}>
              <Donut
                size={120}
                thickness={14}
                centerValue="78%"
                centerLabel="Occupation"
                data={[
                  { value: 78, color: 'var(--primary-700)' },
                  { value: 22, color: 'var(--neutral-100)' },
                ]}
              />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>OCCUPÉ</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>11 méd.</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>DISPONIBLE</div>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>3 méd.</div>
                </div>
              </div>
            </div>
            <div style={{ borderTop: '1px solid var(--neutral-100)', paddingTop: 16 }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 12, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Top consultants</div>
              {[
                { name: 'Dr. A. Diallo', spec: 'Cardio', count: 12, max: 15 },
                { name: 'Dr. M. Sow', spec: 'Pédiatre', count: 9, max: 15 },
                { name: 'Dr. F. Ndiaye', spec: 'Gynéco', count: 7, max: 15 },
              ].map((d, i) => (
                <div key={i} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Avatar name={d.name} size={22}/>
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>{d.name}</span>
                      <span style={{ fontSize: 11, color: 'var(--neutral-500)' }}>· {d.spec}</span>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>{d.count}<span style={{ color: 'var(--neutral-400)', fontWeight: 500 }}>/{d.max}</span></span>
                  </div>
                  <div style={{ height: 5, background: 'var(--neutral-100)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${(d.count / d.max) * 100}%`, background: 'var(--accent)', borderRadius: 3 }}/>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

window.Sidebar = Sidebar;
window.Topbar = Topbar;
window.Dashboard = Dashboard;