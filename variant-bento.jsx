/* === Variant: Bento Dashboard (Style 3 — Soft pastel) === */

const BentoDashboard = ({ onNavigate }) => {
  return (
    <div style={{
      flex: 1, overflow: 'auto',
      background: 'linear-gradient(180deg, #FBF6EC 0%, #F5EFE3 100%)',
      fontFamily: "'Plus Jakarta Sans', sans-serif",
    }}>
      {/* Top bar */}
      <header style={{
        padding: '24px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <div>
          <div style={{ fontSize: 12, color: '#9C8E73', fontWeight: 600 }}>Mardi 5 mai · 14h22</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#1F2937', letterSpacing: '-0.02em', marginTop: 2, fontFamily: "'Bricolage Grotesque', sans-serif" }}>Hello, Aïssatou ✨</div>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button style={{
            padding: '12px 20px', borderRadius: 999,
            background: 'white', border: 'none',
            boxShadow: '0 4px 12px rgba(0,0,0,0.06)', display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
          }}>
            <Icon name="search" size={15}/> Rechercher
          </button>
          <button style={{
            width: 44, height: 44, borderRadius: 999, background: 'white',
            boxShadow: '0 4px 12px rgba(0,0,0,0.06)', position: 'relative',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon name="bell" size={18}/>
            <span style={{ position: 'absolute', top: 10, right: 11, width: 8, height: 8, borderRadius: '50%', background: '#E07856' }}/>
          </button>
          <Avatar name="Aïssatou Diallo" size={44}/>
        </div>
      </header>

      {/* Bento grid */}
      <div style={{ padding: '8px 32px 32px', display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gridAutoRows: '110px', gap: 14 }}>
        {/* HERO greeting tile (4x2) */}
        <div style={{
          gridColumn: 'span 5', gridRow: 'span 2',
          background: 'linear-gradient(135deg, #FFD89B 0%, #FFA88C 100%)',
          borderRadius: 32, padding: 28, position: 'relative', overflow: 'hidden',
          color: '#3D1F0A',
        }}>
          <div style={{ position: 'absolute', top: -30, right: -30, width: 200, height: 200, borderRadius: '50%', background: 'rgba(255,255,255,0.25)' }}/>
          <div style={{ position: 'absolute', bottom: -40, right: 40, width: 120, height: 120, borderRadius: '50%', background: 'rgba(255,255,255,0.18)' }}/>
          <Badge tone="neutral" size="sm" style={{ background: 'rgba(255,255,255,0.4)' }}>📅 Aujourd'hui</Badge>
          <div style={{ marginTop: 16, fontSize: 56, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, fontFamily: "'Bricolage Grotesque', sans-serif" }}>47</div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>rendez-vous prévus</div>
          <div style={{ position: 'absolute', bottom: 24, left: 28, right: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 12, opacity: 0.8 }}>↑ 12% vs semaine dernière</div>
            <div style={{ width: 36, height: 36, borderRadius: 999, background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="arrow-up-right" size={16}/>
            </div>
          </div>
        </div>

        {/* Patients vus */}
        <div style={{
          gridColumn: 'span 3', gridRow: 'span 1',
          background: '#E8F0E5', borderRadius: 24, padding: 18,
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#5C7A4F', fontWeight: 700, letterSpacing: '0.04em' }}>PATIENTS VUS</div>
            <div style={{ width: 28, height: 28, borderRadius: 999, background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="users" size={14} color="#5C7A4F"/></div>
          </div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em', color: '#3D5132', fontFamily: "'Bricolage Grotesque', sans-serif" }}>32</div>
            <div style={{ fontSize: 11, color: '#5C7A4F' }}>+8 vs hier</div>
          </div>
        </div>

        {/* Revenus */}
        <div style={{
          gridColumn: 'span 4', gridRow: 'span 1',
          background: '#FFF', borderRadius: 24, padding: 18,
          display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: 11, color: '#9C8E73', fontWeight: 700, letterSpacing: '0.04em' }}>REVENUS DU JOUR</div>
            <Badge tone="success" size="xs">+24%</Badge>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', fontFamily: "'Bricolage Grotesque', sans-serif" }}>1.85<span style={{ color: '#9C8E73', fontSize: 18 }}>M FCFA</span></div>
            <div style={{ height: 24, marginTop: 4 }}>
              <Sparkline data={[800, 920, 1100, 1300, 1500, 1700, 1850]} color="#0D9488"/>
            </div>
          </div>
        </div>

        {/* Occupation donut */}
        <div style={{
          gridColumn: 'span 3', gridRow: 'span 1',
          background: '#E5DFFF', borderRadius: 24, padding: 18,
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <Donut size={70} thickness={10} centerValue="78%" centerLabel="" data={[{ value: 78, color: '#7C3AED' }, { value: 22, color: 'rgba(255,255,255,0.6)' }]}/>
          <div>
            <div style={{ fontSize: 11, color: '#5B3FB4', fontWeight: 700 }}>OCCUPATION</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#3D2877', marginTop: 4 }}>11 / 14<br/>médecins actifs</div>
          </div>
        </div>

        {/* Chart card 7x2 */}
        <div style={{
          gridColumn: 'span 7', gridRow: 'span 2',
          background: 'white', borderRadius: 28, padding: 24,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', fontFamily: "'Bricolage Grotesque', sans-serif" }}>Fréquentation 7 jours</div>
              <div style={{ fontSize: 12, color: '#9C8E73' }}>262 honorés sur 283 prévus</div>
            </div>
            <div style={{ display: 'flex', gap: 4, padding: 4, background: '#F5EFE3', borderRadius: 999 }}>
              {['7j', '30j', '90j'].map((p, i) => (
                <button key={p} style={{
                  padding: '6px 12px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, fontFamily: 'inherit',
                  background: i === 0 ? 'white' : 'transparent',
                  color: i === 0 ? '#1F2937' : '#9C8E73',
                  boxShadow: i === 0 ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}>{p}</button>
              ))}
            </div>
          </div>
          <LineChart
            data={[[28, 35, 42, 38, 47, 25, 47]]}
            labels={['Mer', 'Jeu', 'Ven', 'Sam', 'Dim', 'Lun', 'Mar']}
            height={180}
            color="#0D9488"
          />
        </div>

        {/* Alert tile */}
        <div style={{
          gridColumn: 'span 5', gridRow: 'span 1',
          background: '#FCE7DB', borderRadius: 24, padding: 18,
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{ width: 44, height: 44, borderRadius: 999, background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="alert" size={20} color="#C2410C"/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#7C2D12' }}>3 médicaments en rupture</div>
            <div style={{ fontSize: 11, color: '#9A4A2D' }}>Paracétamol, Insuline, Amoxicilline</div>
          </div>
          <button style={{ padding: '8px 14px', background: 'white', borderRadius: 999, fontSize: 12, fontWeight: 700, color: '#7C2D12', fontFamily: 'inherit' }}>Commander</button>
        </div>

        {/* RDV list */}
        <div style={{
          gridColumn: 'span 8', gridRow: 'span 3',
          background: 'white', borderRadius: 28, padding: 24, overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', fontFamily: "'Bricolage Grotesque', sans-serif" }}>Prochains rendez-vous</div>
            <button style={{ fontSize: 12, fontWeight: 700, color: '#0D9488', fontFamily: 'inherit' }}>Voir tout →</button>
          </div>
          {[
            { time: '14:30', name: 'Awa Sarr', motif: 'Consultation cardio', dr: 'Dr. Diallo', tone: '#FFE0CC' },
            { time: '14:45', name: 'Cheikh Ndiaye', motif: 'Suivi diabète', dr: 'Dr. Touré', tone: '#E8F0E5' },
            { time: '15:00', name: 'Bineta Fall', motif: 'Échographie', dr: 'Dr. Ndiaye', tone: '#E5DFFF' },
            { time: '15:15', name: 'Modou Diop', motif: 'Vaccination', dr: 'Dr. Sow', tone: '#DBEAFE' },
          ].map((r, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 14,
              padding: '12px 14px', marginBottom: 8, borderRadius: 16,
              background: r.tone,
            }}>
              <div style={{ fontFamily: 'JetBrains Mono', fontSize: 14, fontWeight: 700, color: '#1F2937', minWidth: 50 }}>{r.time}</div>
              <Avatar name={r.name} size={36}/>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1F2937' }}>{r.name}</div>
                <div style={{ fontSize: 11, color: '#6B7280' }}>{r.motif} · {r.dr}</div>
              </div>
              <button style={{ width: 36, height: 36, borderRadius: 999, background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="arrow-right" size={14}/>
              </button>
            </div>
          ))}
        </div>

        {/* Team mini */}
        <div style={{
          gridColumn: 'span 4', gridRow: 'span 3',
          background: 'linear-gradient(160deg, #1E40AF 0%, #2563EB 100%)',
          borderRadius: 28, padding: 24, color: 'white', position: 'relative', overflow: 'hidden',
        }}>
          <div style={{ position: 'absolute', top: -50, right: -50, width: 180, height: 180, borderRadius: '50%', background: 'rgba(255,255,255,0.08)' }}/>
          <Badge tone="neutral" size="sm" style={{ background: 'rgba(255,255,255,0.18)', color: 'white' }}>👥 Équipe</Badge>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 16, fontFamily: "'Bricolage Grotesque', sans-serif" }}>Top consultants</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 18 }}>du jour</div>
          {[
            { name: 'Dr. A. Diallo', spec: 'Cardio', count: 12 },
            { name: 'Dr. M. Sow', spec: 'Pédiatre', count: 9 },
            { name: 'Dr. F. Ndiaye', spec: 'Gynéco', count: 7 },
          ].map((d, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Avatar name={d.name} size={32}/>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{d.name}</div>
                <div style={{ fontSize: 10.5, opacity: 0.7 }}>{d.spec}</div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.18)', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, fontFamily: 'JetBrains Mono' }}>{d.count}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

window.BentoDashboard = BentoDashboard;