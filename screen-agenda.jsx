/* === Screen C: Agenda + DPE split view === */

const Agenda = ({ onNavigate }) => {
  const [selectedSlot, setSelectedSlot] = React.useState({ doctor: 1, hour: 9 });
  const hours = Array.from({ length: 10 }, (_, i) => 8 + i); // 8h - 17h
  const days = ['Lun 4', 'Mar 5', 'Mer 6', 'Jeu 7', 'Ven 8'];
  const doctors = [
    { id: 0, name: 'Dr. A. Diallo', spec: 'Cardio', color: '#1E40AF' },
    { id: 1, name: 'Dr. M. Sow', spec: 'Pédiatre', color: '#0D9488' },
    { id: 2, name: 'Dr. F. Ndiaye', spec: 'Gynéco', color: '#7C3AED' },
  ];

  // Some slots
  const slots = [
    { dr: 0, day: 1, h: 8, dur: 1, patient: 'A. Sarr', motif: 'Consultation', type: 'consult', color: '#1E40AF' },
    { dr: 0, day: 1, h: 10, dur: 1, patient: 'C. Ndiaye', motif: 'Suivi diabète', type: 'follow', color: '#1E40AF' },
    { dr: 0, day: 1, h: 14, dur: 2, patient: 'M. Bâ', motif: 'Bilan cardio + écho', type: 'exam', color: '#1E40AF' },
    { dr: 1, day: 1, h: 9, dur: 1, patient: 'M. Diop, 8 ans', motif: 'Vaccination', type: 'vaccine', color: '#0D9488' },
    { dr: 1, day: 1, h: 11, dur: 1, patient: 'A. Wade, 5 ans', motif: 'Visite contrôle', type: 'follow', color: '#0D9488' },
    { dr: 1, day: 1, h: 15, dur: 1, patient: 'F. Sy, 12 ans', motif: 'Téléconsultation', type: 'tele', color: '#0D9488' },
    { dr: 2, day: 1, h: 8, dur: 2, patient: 'B. Fall', motif: 'Échographie', type: 'exam', color: '#7C3AED' },
    { dr: 2, day: 1, h: 13, dur: 1, patient: 'K. Bâ', motif: 'Suivi grossesse', type: 'follow', color: '#7C3AED' },
    { dr: 2, day: 1, h: 16, dur: 1, patient: 'N. Cissé', motif: 'Consultation', type: 'consult', color: '#7C3AED' },
  ];

  const SlotPill = ({ s }) => (
    <div style={{
      position: 'absolute', top: (s.h - 8) * 60 + 4, height: s.dur * 60 - 8,
      left: 4, right: 4,
      background: `linear-gradient(135deg, ${s.color}f5, ${s.color}cc)`,
      color: 'white', borderRadius: 8, padding: '8px 10px',
      fontSize: 11.5, cursor: 'pointer', overflow: 'hidden',
      boxShadow: `0 2px 8px ${s.color}40`,
      border: '1px solid rgba(255,255,255,0.15)',
    }}>
      <div style={{ fontWeight: 700, marginBottom: 2, fontSize: 12 }}>{s.patient}</div>
      <div style={{ opacity: 0.85, fontSize: 11 }}>{s.motif}</div>
      {s.dur > 1 && <div style={{ fontSize: 10, opacity: 0.7, marginTop: 6, fontFamily: 'var(--font-mono)' }}>{String(s.h).padStart(2, '0')}:00 — {String(s.h + s.dur).padStart(2, '0')}:00</div>}
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      {/* === LEFT: Agenda === */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRight: '1px solid var(--neutral-100)' }}>
        <Topbar title="Agenda" subtitle="SEMAINE 19 · 4 — 8 MAI 2026" compact/>

        {/* Toolbar */}
        <div style={{ padding: '16px 24px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Button variant="secondary" size="sm">Aujourd'hui</Button>
            <button style={{ width: 32, height: 32, borderRadius: 8, background: 'white', border: '1px solid var(--neutral-200)' }}><Icon name="chevron-left" size={14}/></button>
            <button style={{ width: 32, height: 32, borderRadius: 8, background: 'white', border: '1px solid var(--neutral-200)' }}><Icon name="chevron-right" size={14}/></button>
            <div style={{ marginLeft: 8, fontSize: 14, fontWeight: 600 }}>Semaine du 4 mai</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Tabs variant="pills" tabs={[{ value: 'd', label: 'Jour' }, { value: 'w', label: 'Semaine' }, { value: 'm', label: 'Mois' }]} value="w" onChange={() => {}}/>
            <Button variant="ghost" size="sm" icon="filter">Filtres</Button>
            <Button variant="primary" size="sm" icon="plus">Nouveau RDV</Button>
          </div>
        </div>

        {/* Doctors header + day picker */}
        <div style={{ background: 'white', display: 'flex', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ width: 56, flexShrink: 0 }}/>
          <div style={{ flex: 1, display: 'flex' }}>
            {days.map((d, di) => (
              <div key={di} style={{ flex: 1, padding: '12px 12px 0', borderRight: di < days.length - 1 ? '1px solid var(--neutral-100)' : 'none' }}>
                <div style={{ textAlign: 'center', marginBottom: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{d.split(' ')[0]}</div>
                  <div style={{
                    fontSize: 18, fontWeight: 700, marginTop: 2,
                    color: di === 1 ? 'white' : 'var(--neutral-900)',
                    background: di === 1 ? 'var(--primary-700)' : 'transparent',
                    width: 32, height: 32, borderRadius: 8, display: 'inline-flex',
                    alignItems: 'center', justifyContent: 'center',
                  }}>{d.split(' ')[1]}</div>
                </div>
                <div style={{ display: 'flex', gap: 2 }}>
                  {doctors.map(dr => (
                    <div key={dr.id} style={{ flex: 1, padding: '6px 4px', textAlign: 'center', fontSize: 10, color: 'var(--neutral-600)', fontWeight: 600, borderTop: `2px solid ${dr.color}`, borderRadius: '4px 4px 0 0', background: `${dr.color}08` }}>
                      {dr.name.replace('Dr. ', '')}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calendar grid */}
        <div style={{ flex: 1, overflow: 'auto', background: 'white' }}>
          <div style={{ display: 'flex', position: 'relative' }}>
            {/* Hour column */}
            <div style={{ width: 56, flexShrink: 0, paddingTop: 4 }}>
              {hours.map(h => (
                <div key={h} style={{ height: 60, padding: '0 8px', textAlign: 'right', fontSize: 11, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)', borderTop: '1px solid var(--neutral-100)' }}>
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>
            {/* Days */}
            <div style={{ flex: 1, display: 'flex' }}>
              {days.map((d, di) => (
                <div key={di} style={{ flex: 1, display: 'flex', borderRight: di < days.length - 1 ? '1px solid var(--neutral-100)' : 'none' }}>
                  {doctors.map(dr => (
                    <div key={dr.id} style={{ flex: 1, position: 'relative', borderRight: '1px dashed var(--neutral-100)' }}>
                      {hours.map(h => (
                        <div key={h} style={{ height: 60, borderTop: '1px solid var(--neutral-100)' }}/>
                      ))}
                      {slots.filter(s => s.dr === dr.id && s.day === di).map((s, i) => <SlotPill key={i} s={s}/>)}
                      {/* "Now" line on Tuesday for Dr. Sow column */}
                      {di === 1 && dr.id === 1 && (
                        <div style={{
                          position: 'absolute', left: -2, right: -2,
                          top: (14.5 - 8) * 60, height: 2, background: 'var(--danger-500)', zIndex: 5,
                        }}>
                          <div style={{ position: 'absolute', left: -6, top: -4, width: 10, height: 10, borderRadius: '50%', background: 'var(--danger-500)' }}/>
                          <div style={{ position: 'absolute', right: 4, top: -16, fontSize: 10, fontWeight: 700, color: 'var(--danger-600)', background: 'white', padding: '0 4px' }}>14:30</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* === RIGHT: Patient file (DPE) === */}
      <PatientPanel onNavigate={onNavigate}/>
    </div>
  );
};

const PatientPanel = ({ onNavigate }) => {
  const [tab, setTab] = React.useState('overview');

  return (
    <div style={{ width: 440, background: 'white', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
      {/* Header */}
      <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="label-tiny">FICHE PATIENT · DPE</div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button style={{ width: 30, height: 30, borderRadius: 8, color: 'var(--neutral-500)' }}><Icon name="edit" size={15}/></button>
          <button style={{ width: 30, height: 30, borderRadius: 8, color: 'var(--neutral-500)' }}><Icon name="more-h" size={16}/></button>
        </div>
      </div>

      {/* Patient header */}
      <div style={{ padding: '20px 24px', background: 'linear-gradient(135deg, var(--primary-50), white)', borderBottom: '1px solid var(--neutral-100)' }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
          <Avatar name="Awa Sarr" size={64}/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>Awa Sarr</h2>
              <Badge tone="primary" size="xs">VIP</Badge>
            </div>
            <div style={{ fontSize: 12, color: 'var(--neutral-600)' }}>34 ans · Femme · Groupe O+</div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>ID: PAT-2024-1847</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ padding: '8px 10px', background: 'white', borderRadius: 8, border: '1px solid var(--neutral-100)' }}>
            <div style={{ fontSize: 10, color: 'var(--neutral-500)', fontWeight: 600 }}>TÉLÉPHONE</div>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>+221 77 458 22 18</div>
          </div>
          <div style={{ padding: '8px 10px', background: 'white', borderRadius: 8, border: '1px solid var(--neutral-100)' }}>
            <div style={{ fontSize: 10, color: 'var(--neutral-500)', fontWeight: 600 }}>ASSURANCE</div>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>IPM Sonatel · 80%</div>
          </div>
        </div>

        <Button variant="accent" size="md" fullWidth icon="video" style={{ marginTop: 16 }} onClick={() => onNavigate?.('teleconsult')}>
          Démarrer la consultation
        </Button>
      </div>

      {/* Allergies banner */}
      <div style={{ padding: '10px 24px', background: 'var(--danger-50)', borderBottom: '1px solid var(--danger-100)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Icon name="alert" size={14} color="var(--danger-600)"/>
        <div style={{ fontSize: 12, color: 'var(--danger-700)' }}>
          <strong>Allergies :</strong> Pénicilline, Arachides
        </div>
      </div>

      {/* Tabs */}
      <div style={{ padding: '0 16px', borderBottom: '1px solid var(--neutral-100)' }}>
        <Tabs
          tabs={[
            { value: 'overview', label: 'Vue d\'ensemble' },
            { value: 'history', label: 'Antécédents' },
            { value: 'rx', label: 'Ordonnances', count: 3 },
            { value: 'docs', label: 'Documents', count: 12 },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
        {/* Vital signs */}
        <div className="label-tiny" style={{ marginBottom: 10 }}>CONSTANTES — DERNIÈRE VISITE</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 24 }}>
          {[
            { l: 'Tension', v: '128/82', u: 'mmHg', tone: 'warning' },
            { l: 'Pouls', v: '76', u: 'bpm', tone: 'success' },
            { l: 'Poids', v: '64', u: 'kg', tone: 'neutral' },
            { l: 'Glycémie', v: '1.04', u: 'g/L', tone: 'success' },
          ].map(v => (
            <div key={v.l} style={{ padding: 12, background: 'var(--neutral-50)', borderRadius: 10 }}>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-500)', fontWeight: 600, marginBottom: 4 }}>{v.l.toUpperCase()}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em', color: 'var(--neutral-900)' }}>{v.v}</span>
                <span style={{ fontSize: 11, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{v.u}</span>
                <span style={{ marginLeft: 'auto', width: 8, height: 8, borderRadius: '50%', background: `var(--${v.tone}-500)` }}/>
              </div>
            </div>
          ))}
        </div>

        {/* Consultations */}
        <div className="label-tiny" style={{ marginBottom: 10 }}>DERNIÈRES CONSULTATIONS</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
          {[
            { d: '12 avr. 2026', m: 'Bilan cardio annuel', dr: 'Dr. Diallo', tag: 'Cardio' },
            { d: '03 mars 2026', m: 'Renouvellement traitement', dr: 'Dr. Touré', tag: 'Méd. générale' },
            { d: '18 fév. 2026', m: 'Téléconsultation grippe', dr: 'Dr. Touré', tag: 'Téléconsult.' },
          ].map((c, i) => (
            <div key={i} style={{ padding: '12px 14px', border: '1px solid var(--neutral-100)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 36, height: 36, borderRadius: 8,
                background: 'var(--primary-50)', color: 'var(--primary-700)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Icon name="stethoscope" size={16}/>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)' }}>{c.m}</div>
                <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>{c.dr} · {c.d}</div>
              </div>
              <Badge tone="neutral" size="xs">{c.tag}</Badge>
            </div>
          ))}
        </div>

        {/* Active prescriptions */}
        <div className="label-tiny" style={{ marginBottom: 10 }}>ORDONNANCES ACTIVES</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            { name: 'Amlodipine 5mg', dose: '1 cp/jour', dur: '3 mois', stock: 78 },
            { name: 'Aspirine 75mg', dose: '1 cp/jour', dur: '6 mois', stock: 42 },
            { name: 'Vitamine D 1000UI', dose: '1 amp/sem.', dur: '2 mois', stock: 90 },
          ].map((p, i) => (
            <div key={i} style={{ padding: '12px 14px', border: '1px solid var(--neutral-100)', borderRadius: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>{p.dose} · {p.dur}</div>
                </div>
                <Badge tone={p.stock < 50 ? 'warning' : 'success'} size="xs">{p.stock}% restant</Badge>
              </div>
              <div style={{ height: 4, background: 'var(--neutral-100)', borderRadius: 2 }}>
                <div style={{ height: '100%', width: `${p.stock}%`, background: p.stock < 50 ? 'var(--warning-500)' : 'var(--success-500)', borderRadius: 2 }}/>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

window.Agenda = Agenda;