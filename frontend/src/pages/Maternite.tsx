import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useDateFormatter } from '../context/SettingsContext';
import {
  getStats, getPregnancies, createPregnancy, updatePregnancy,
  getDeliveries, createDelivery, updateDelivery,
  type Pregnancy, type Delivery, type MaterniteStats,
  type PregnancyStatus, type RiskLevel, type DeliveryType, type DeliveryStatus,
} from '../services/maternite';
import { confirmAction } from '../lib/confirm';
import { api } from '../services/api';

// ── Constantes ────────────────────────────────────────────────────────────────

const RISK_LABEL: Record<RiskLevel, string> = { low: 'Faible risque', medium: 'Risque modéré', high: 'Risque élevé' };
const RISK_TONE:  Record<RiskLevel, string> = { low: 'success', medium: 'warning', high: 'danger' };
const RISK_COLOR: Record<RiskLevel, string> = { low: '#16a34a', medium: '#d97706', high: '#dc2626' };

const STATUS_LABEL: Record<PregnancyStatus, string> = {
  active: 'Active', delivered: 'Accouchée', lost: 'Perte', transferred: 'Transférée',
};
const STATUS_TONE: Record<PregnancyStatus, string> = {
  active: 'primary', delivered: 'success', lost: 'neutral', transferred: 'info',
};

const DELIVERY_TYPE_LABEL: Record<DeliveryType, string> = {
  vaginal: 'Voie basse', cesarean: 'Césarienne', forceps: 'Forceps', vacuum: 'Ventouse',
};
const DELIVERY_STATUS_TONE: Record<DeliveryStatus, string> = { 'in-progress': 'warning', completed: 'success' };
const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = { 'in-progress': 'En cours', completed: 'Terminé' };

const BLOOD_GROUPS = ['A+','A-','B+','B-','O+','O-','AB+','AB-'];

// ── Helpers ───────────────────────────────────────────────────────────────────

function computeSA(ddr: string): number {
  return Math.floor((Date.now() - new Date(ddr).getTime()) / (7 * 86_400_000));
}
function daysFromNow(d: string): number {
  return Math.round((new Date(d).getTime() - Date.now()) / 86_400_000);
}
function saColor(sa: number): string {
  if (sa < 28) return '#2563eb';
  if (sa < 37) return '#d97706';
  if (sa <= 40) return '#16a34a';
  return '#dc2626';
}
function saLabel(sa: number): string {
  if (sa < 1) return 'Début grossesse';
  if (sa < 28) return 'Prématuré potentiel';
  if (sa < 37) return 'Prématuré tardif';
  if (sa <= 40) return 'À terme';
  return 'Post-terme';
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: { label: string; value: number; icon: string; color: string; sub?: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 130 }}>
      <div style={{ width: 38, height: 38, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={17} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 10.5, color, marginTop: 1, fontWeight: 700 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── SearchableSelect ──────────────────────────────────────────────────────────

interface SelectOption { value: string; label: string; sub?: string }
function SearchableSelect({ options, value, onChange, placeholder, disabled }: {
  options: SelectOption[]; value: string; onChange: (v: string) => void;
  placeholder?: string; disabled?: boolean;
}) {
  const [open, setOpen]     = useState(false);
  const [search, setSearch] = useState('');
  const ref      = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dropStyle, setDropStyle] = useState<React.CSSProperties>({});
  const selected = options.find(o => o.value === value);
  const filtered = search ? options.filter(o => (o.label+' '+(o.sub??'')).toLowerCase().includes(search.toLowerCase())) : options;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  useEffect(() => {
    if (!open || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dropH = Math.min(filtered.length * 48 + 52, 280);
    const dropTop = window.innerHeight - rect.bottom < dropH;
    setDropStyle({ position: 'fixed', zIndex: 9999, background: 'white', border: '1.5px solid var(--primary-200)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', width: rect.width, left: rect.left, ...(dropTop ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom + 2 }), maxHeight: 280, overflow: 'hidden', display: 'flex', flexDirection: 'column' });
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open, filtered.length]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled} onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: `1.5px solid ${open ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: 'white', textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, fontFamily: 'inherit' }}>
        {selected ? <span>{selected.label}{selected.sub && <span style={{ color: 'var(--neutral-400)', marginLeft: 6, fontSize: 11.5 }}>{selected.sub}</span>}</span>
          : <span style={{ color: 'var(--neutral-400)' }}>{placeholder ?? '— Sélectionner —'}</span>}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} color="var(--neutral-400)"/>
      </button>
      {open && (
        <div style={dropStyle}>
          <div style={{ padding: '8px 8px 4px' }}>
            <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
              style={{ width: '100%', padding: '6px 10px', borderRadius: 7, border: '1.5px solid var(--neutral-200)', fontSize: 12.5, boxSizing: 'border-box' as const }}/>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0
              ? <div style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun résultat</div>
              : filtered.map(o => (
                <button key={o.value} onClick={() => { onChange(o.value); setOpen(false); }}
                  style={{ width: '100%', textAlign: 'left', padding: '9px 14px', border: 'none', background: o.value === value ? 'var(--primary-50)' : 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: o.value === value ? 'var(--primary-700)' : 'var(--neutral-800)' }}>{o.label}</span>
                  {o.sub && <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{o.sub}</span>}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Types locaux ──────────────────────────────────────────────────────────────

type DocEntry = { _id: string; specialty: string; user: { firstName: string; lastName: string } };
type PatEntry = { _id: string; patientId: string; user: { firstName: string; lastName: string } };

// ── Modale Grossesse ──────────────────────────────────────────────────────────

function PregnancyModal({ initial, doctors, patients, onClose, onSaved }: {
  initial?: Pregnancy; doctors: DocEntry[]; patients: PatEntry[];
  onClose: () => void; onSaved: (p: Pregnancy) => void;
}) {
  const computeDPA = (ddrStr: string) => {
    if (!ddrStr) return '';
    const d = new Date(ddrStr);
    d.setDate(d.getDate() + 280);
    return d.toISOString().slice(0, 10);
  };

  const [patientId, setPatientId]   = useState(initial?.patient._id ?? '');
  const [ddr, setDdr]               = useState(initial ? new Date(initial.ddr).toISOString().slice(0,10) : '');
  const [dpa, setDpa]               = useState(initial ? new Date(initial.dpa).toISOString().slice(0,10) : '');
  const [gravida, setGravida]       = useState(String(initial?.gravida ?? 1));
  const [para, setPara]             = useState(String(initial?.para ?? 0));
  const [bloodGroup, setBloodGroup] = useState(initial?.bloodGroup ?? '');
  const [riskLevel, setRiskLevel]   = useState<RiskLevel>(initial?.riskLevel ?? 'low');
  const [riskNotes, setRiskNotes]   = useState(initial?.riskNotes ?? '');
  const [doctorId, setDoctorId]     = useState(initial?.assignedDoctor?._id ?? '');
  const [cpnCount, setCpnCount]     = useState(String(initial?.cpnCount ?? 0));
  const [notes, setNotes]           = useState(initial?.notes ?? '');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  const patOpts = patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: p.patientId }));
  const docOpts = [{ value: '', label: '— Aucun —' }, ...doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }))];

  const handleDdrChange = (val: string) => {
    setDdr(val);
    if (val && !initial) setDpa(computeDPA(val));
  };

  const submit = async () => {
    if (!patientId || !ddr || !dpa) { setError('Patient, DDR et DPA sont requis.'); return; }
    setLoading(true); setError('');
    try {
      const payload = {
        patient: patientId, ddr, dpa,
        gravida: Number(gravida) || 1, para: Number(para) || 0,
        bloodGroup: bloodGroup || undefined, riskLevel,
        riskNotes: riskNotes.trim() || undefined,
        assignedDoctor: doctorId || undefined,
        cpnCount: Number(cpnCount) || 0,
        notes: notes.trim() || undefined,
      };
      const saved = initial
        ? await updatePregnancy(initial._id, payload)
        : await createPregnancy(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 600, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 26px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier la grossesse' : 'Enregistrer une grossesse'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Patiente *</label>
            <SearchableSelect options={patOpts} value={patientId} onChange={setPatientId} placeholder="Sélectionner une patiente" disabled={!!initial}/>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>DDR (Dernières règles) *</label>
              <input type="date" value={ddr} onChange={e => handleDdrChange(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>DPA *</label>
              <input type="date" value={dpa} onChange={e => setDpa(e.target.value)} style={inp}/>
              {ddr && dpa && <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>Auto-calculé à partir de la DDR (+ 280 j)</div>}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Gestité (G)</label>
              <input type="number" value={gravida} onChange={e => setGravida(e.target.value)} style={inp} min={1} placeholder="1"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Parité (P)</label>
              <input type="number" value={para} onChange={e => setPara(e.target.value)} style={inp} min={0} placeholder="0"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Groupe sanguin</label>
              <select value={bloodGroup} onChange={e => setBloodGroup(e.target.value)} style={{ ...inp, background: 'white' }}>
                <option value="">—</option>
                {BLOOD_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Niveau de risque *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['low','medium','high'] as RiskLevel[]).map(r => (
                <button key={r} onClick={() => setRiskLevel(r)} style={{ flex: 1, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${riskLevel===r ? RISK_COLOR[r] : 'var(--neutral-200)'}`, background: riskLevel===r ? `${RISK_COLOR[r]}12` : 'white', color: riskLevel===r ? RISK_COLOR[r] : 'var(--neutral-500)', fontWeight: riskLevel===r ? 700 : 500, fontSize: 12, fontFamily: 'inherit' }}>
                  {RISK_LABEL[r]}
                </button>
              ))}
            </div>
          </div>

          {riskLevel !== 'low' && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Facteurs de risque</label>
              <input value={riskNotes} onChange={e => setRiskNotes(e.target.value)} style={inp} placeholder="Ex : HTA, diabète gestationnel, antécédent de prématurité…"/>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Médecin référent</label>
              <SearchableSelect options={docOpts} value={doctorId} onChange={setDoctorId}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Nb CPN</label>
              <input type="number" value={cpnCount} onChange={e => setCpnCount(e.target.value)} style={inp} min={0} placeholder="0"/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inp, resize: 'vertical' }} placeholder="Antécédents pertinents, traitements en cours, observations…"/>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 26px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!patientId || !ddr || !dpa}>
            {initial ? 'Enregistrer' : 'Créer la grossesse'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Accouchement ───────────────────────────────────────────────────────

function DeliveryModal({ initial, pregnancy, doctors, onClose, onSaved }: {
  initial?: Delivery; pregnancy: Pregnancy; doctors: DocEntry[];
  onClose: () => void; onSaved: (d: Delivery) => void;
}) {
  const [deliveryDate, setDeliveryDate] = useState(
    initial ? new Date(initial.deliveryDate).toISOString().slice(0,16) : new Date().toISOString().slice(0,16)
  );
  const [deliveryType, setDeliveryType] = useState<DeliveryType>(initial?.deliveryType ?? 'vaginal');
  const [status, setStatus]             = useState<DeliveryStatus>(initial?.status ?? 'in-progress');
  const [doctorId, setDoctorId]         = useState(initial?.doctor._id ?? '');
  const [babyGender, setBabyGender]     = useState<'male'|'female'|''>(initial?.babyGender ?? '');
  const [babyWeight, setBabyWeight]     = useState(String(initial?.babyWeight ?? ''));
  const [babyHeight, setBabyHeight]     = useState(String(initial?.babyHeight ?? ''));
  const [apgar1, setApgar1]             = useState(String(initial?.apgar1 ?? ''));
  const [apgar5, setApgar5]             = useState(String(initial?.apgar5 ?? ''));
  const [complications, setComplications] = useState(initial?.complications ?? '');
  const [notes, setNotes]               = useState(initial?.notes ?? '');
  const [fee, setFee]                   = useState(String(initial?.fee ?? ''));
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  const docOpts = doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }));
  const showBaby = status === 'completed';

  const submit = async () => {
    if (!deliveryDate || !doctorId) { setError('Date et médecin sont requis.'); return; }
    setLoading(true); setError('');
    try {
      const payload = {
        pregnancy: pregnancy._id, patient: pregnancy.patient._id,
        deliveryDate, deliveryType, status, doctor: doctorId,
        babyGender: babyGender || undefined,
        babyWeight:  babyWeight  ? Number(babyWeight)  : undefined,
        babyHeight:  babyHeight  ? Number(babyHeight)  : undefined,
        apgar1:      apgar1      ? Number(apgar1)      : undefined,
        apgar5:      apgar5      ? Number(apgar5)      : undefined,
        complications: complications.trim() || undefined,
        notes:         notes.trim() || undefined,
        fee:           Number(fee) || 0,
      };
      const saved = initial
        ? await updateDelivery(initial._id, payload)
        : await createDelivery(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 560, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier l\'accouchement' : 'Enregistrer un accouchement'}</h2>
            <p style={{ margin: '3px 0 0', fontSize: 12.5, color: 'var(--neutral-500)' }}>{pregnancy.patient.user.firstName} {pregnancy.patient.user.lastName} · {pregnancy.pregnancyNumber}</p>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Type d'accouchement *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['vaginal','cesarean','forceps','vacuum'] as DeliveryType[]).map(t => (
                <button key={t} onClick={() => setDeliveryType(t)} style={{ flex: 1, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${deliveryType===t ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: deliveryType===t ? 'var(--primary-50)' : 'white', color: deliveryType===t ? 'var(--primary-700)' : 'var(--neutral-500)', fontWeight: deliveryType===t ? 700 : 500, fontSize: 11.5, fontFamily: 'inherit' }}>
                  {DELIVERY_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Statut</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['in-progress','completed'] as DeliveryStatus[]).map(s => (
                <button key={s} onClick={() => setStatus(s)} style={{ flex: 1, padding: '8px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${status===s ? (s==='completed' ? '#16a34a' : '#d97706') : 'var(--neutral-200)'}`, background: status===s ? (s==='completed' ? '#f0fdf4' : '#fffbeb') : 'white', color: status===s ? (s==='completed' ? '#16a34a' : '#d97706') : 'var(--neutral-500)', fontWeight: status===s ? 700 : 500, fontSize: 12, fontFamily: 'inherit' }}>
                  {DELIVERY_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date et heure *</label>
              <input type="datetime-local" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} style={inp}/>
            </div>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Médecin / Sage-femme *</label>
              <SearchableSelect options={docOpts} value={doctorId} onChange={setDoctorId} placeholder="Sélectionner"/>
            </div>
          </div>

          {showBaby && (
            <div style={{ background: 'var(--primary-50)', borderRadius: 12, padding: '14px 16px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--primary-700)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="heart" size={13} color="var(--primary-600)"/> Informations bébé
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Sexe</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(['','male','female'] as const).map(g => (
                      <button key={g} onClick={() => setBabyGender(g)} style={{ flex: 1, padding: '8px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${babyGender===g ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: babyGender===g ? 'var(--primary-50)' : 'white', color: babyGender===g ? 'var(--primary-700)' : 'var(--neutral-500)', fontWeight: babyGender===g ? 700 : 500, fontSize: 12, fontFamily: 'inherit' }}>
                        {g === '' ? 'Indéterminé' : g === 'male' ? 'Garçon' : 'Fille'}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Poids (grammes)</label>
                    <input type="number" value={babyWeight} onChange={e => setBabyWeight(e.target.value)} style={{ ...inp, background: 'white' }} placeholder="Ex : 3200" min={0}/>
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Taille (cm)</label>
                    <input type="number" value={babyHeight} onChange={e => setBabyHeight(e.target.value)} style={{ ...inp, background: 'white' }} placeholder="Ex : 50" min={0}/>
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>APGAR 1 min <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(0–10)</span></label>
                    <input type="number" value={apgar1} onChange={e => setApgar1(e.target.value)} style={{ ...inp, background: 'white' }} placeholder="8" min={0} max={10}/>
                  </div>
                  <div>
                    <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>APGAR 5 min <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(0–10)</span></label>
                    <input type="number" value={apgar5} onChange={e => setApgar5(e.target.value)} style={{ ...inp, background: 'white' }} placeholder="9" min={0} max={10}/>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Complications</label>
            <input value={complications} onChange={e => setComplications(e.target.value)} style={inp} placeholder="Hémorragie, déchirure, détresse fœtale…"/>
          </div>
          {/* Honoraires — utilisés pour facturer l'accouchement une fois terminé */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Honoraires</label>
            <input type="number" value={fee} onChange={e => setFee(e.target.value)} style={inp} min={0} placeholder="Ex : 120000"/>
            <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>
              Montant facturé. Laisser vide ou à 0 si l'accouchement n'est pas facturé.
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} style={{ ...inp, resize: 'vertical' }} placeholder="Observations, déroulement…"/>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!deliveryDate || !doctorId}>
            {initial ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte grossesse ───────────────────────────────────────────────────────────

function PregnancyCard({ preg, isAdmin, doctors, onUpdate, onDeliveryCreated }: {
  preg: Pregnancy; isAdmin: boolean; doctors: DocEntry[];
  onUpdate: (p: Pregnancy) => void;
  onDeliveryCreated: (d: Delivery) => void;
}) {
  const { fmtDate, fmtDate: fmtDateShort } = useDateFormatter();
  const [expanded, setExpanded]     = useState(false);
  const [editModal, setEditModal]   = useState(false);
  const [delivModal, setDelivModal] = useState(false);
  const [updating, setUpdating]     = useState(false);

  const sa   = computeSA(preg.ddr);
  const pct  = Math.min((sa / 40) * 100, 100);
  const col  = saColor(sa);
  const days = daysFromNow(preg.dpa);
  const isActive = preg.status === 'active';

  const handleMarkLost = async () => {
    const ok = await confirmAction({ title: 'Marquer comme perte ?', text: 'Cette action mettra fin au suivi de cette grossesse.', confirmLabel: 'Confirmer', danger: true });
    if (!ok) return;
    setUpdating(true);
    try { onUpdate(await updatePregnancy(preg._id, { status: 'lost' })); } finally { setUpdating(false); }
  };

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${preg.riskLevel === 'high' && isActive ? '#fca5a5' : 'var(--neutral-100)'}`, overflow: 'hidden' }}>
      <div style={{ height: 3, background: RISK_COLOR[preg.riskLevel], opacity: isActive ? 1 : 0.3 }}/>
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', textAlign: 'left', border: 'none', background: 'transparent', padding: '14px 16px', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 4 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: 700, color: 'var(--primary-700)', background: 'var(--primary-50)', padding: '2px 7px', borderRadius: 5 }}>{preg.pregnancyNumber}</span>
            <Badge tone={STATUS_TONE[preg.status] as never} size="sm">{STATUS_LABEL[preg.status]}</Badge>
            <Badge tone={RISK_TONE[preg.riskLevel] as never} size="sm">{RISK_LABEL[preg.riskLevel]}</Badge>
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>
            {preg.patient.user.firstName} {preg.patient.user.lastName}
          </div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
            G{preg.gravida}P{preg.para}{preg.bloodGroup ? ` · ${preg.bloodGroup}` : ''}{preg.assignedDoctor ? ` · Dr. ${preg.assignedDoctor.user.lastName}` : ''}
          </div>

          {/* Barre SA */}
          <div style={{ marginTop: 10, marginBottom: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: col }}>{sa} SA <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--neutral-500)' }}>— {saLabel(sa)}</span></span>
              <span style={{ fontSize: 11.5, color: days >= 0 ? 'var(--neutral-500)' : '#dc2626', fontWeight: days < 0 ? 700 : 400 }}>
                DPA : {fmtDateShort(preg.dpa)}{days >= 0 ? ` (J-${days})` : ` (dépassé de ${Math.abs(days)} j)`}
              </span>
            </div>
            <div style={{ height: 6, background: 'var(--neutral-100)', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: col, borderRadius: 4, transition: 'width 0.4s ease' }}/>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
              <span style={{ fontSize: 10, color: 'var(--neutral-400)' }}>0 SA</span>
              <span style={{ fontSize: 10, color: 'var(--neutral-400)' }}>À terme : 40 SA</span>
            </div>
          </div>
        </div>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color="var(--neutral-400)"/>
      </button>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px,1fr))', gap: 8 }}>
            {[
              { label: 'DDR',           value: fmtDate(preg.ddr) },
              { label: 'DPA',           value: fmtDate(preg.dpa) },
              { label: 'CPN effectuées', value: `${preg.cpnCount} consultation${preg.cpnCount > 1 ? 's' : ''}` },
              ...(preg.assignedDoctor ? [{ label: 'Médecin référent', value: `Dr. ${preg.assignedDoctor.user.firstName} ${preg.assignedDoctor.user.lastName}` }] : []),
            ].map(f => (
              <div key={f.label} style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>{f.label}</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-800)' }}>{f.value}</div>
              </div>
            ))}
          </div>
          {preg.riskNotes && (
            <div style={{ padding: '8px 10px', background: `${RISK_COLOR[preg.riskLevel]}0d`, borderRadius: 8, border: `1px solid ${RISK_COLOR[preg.riskLevel]}30` }}>
              <div style={{ fontSize: 10.5, color: RISK_COLOR[preg.riskLevel], fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Facteurs de risque</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)', lineHeight: 1.5 }}>{preg.riskNotes}</p>
            </div>
          )}
          {preg.notes && (
            <div style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Notes</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)', lineHeight: 1.5 }}>{preg.notes}</p>
            </div>
          )}
          {isAdmin && isActive && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <Button variant="ghost"   size="sm" icon="edit"  onClick={() => setEditModal(true)}>Modifier</Button>
              <Button variant="ghost"   size="sm" icon="alert" loading={updating} onClick={handleMarkLost}>Perte</Button>
              <Button variant="primary" size="sm" icon="heart" onClick={() => setDelivModal(true)}>Accouchement</Button>
            </div>
          )}
          {isAdmin && !isActive && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditModal(true)}>Modifier</Button>
            </div>
          )}
        </div>
      )}

      {editModal && <PregnancyModal initial={preg} doctors={doctors} patients={[]} onClose={() => setEditModal(false)} onSaved={p => { onUpdate(p); setEditModal(false); }}/>}
      {delivModal && <DeliveryModal pregnancy={preg} doctors={doctors} onClose={() => setDelivModal(false)} onSaved={d => { onDeliveryCreated(d); setDelivModal(false); }}/>}
    </div>
  );
}

// ── Carte accouchement ────────────────────────────────────────────────────────

function DeliveryCard({ delivery, isAdmin, doctors, onUpdate }: {
  delivery: Delivery; isAdmin: boolean; doctors: DocEntry[]; onUpdate: (d: Delivery) => void;
}) {
  const { fmtDateTime: fmtDatetime } = useDateFormatter();
  const [expanded, setExpanded]   = useState(false);
  const [editModal, setEditModal] = useState(false);

  const apgarColor = (v: number) => v >= 7 ? '#16a34a' : v >= 4 ? '#d97706' : '#dc2626';

  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1.5px solid var(--neutral-100)', overflow: 'hidden', marginBottom: 8 }}>
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', textAlign: 'left', border: 'none', background: delivery.status === 'in-progress' ? '#fffbeb' : 'transparent', padding: '12px 16px', cursor: 'pointer', display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 3 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, fontWeight: 700, color: 'var(--primary-700)', background: 'var(--primary-50)', padding: '2px 7px', borderRadius: 5 }}>{delivery.deliveryNumber}</span>
            <Badge tone={DELIVERY_STATUS_TONE[delivery.status] as never} size="sm">{DELIVERY_STATUS_LABEL[delivery.status]}</Badge>
            <span style={{ fontSize: 11.5, padding: '2px 7px', borderRadius: 5, background: 'var(--neutral-100)', color: 'var(--neutral-600)', fontWeight: 600 }}>{DELIVERY_TYPE_LABEL[delivery.deliveryType]}</span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>
            {delivery.patient.user.firstName} {delivery.patient.user.lastName}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{fmtDatetime(delivery.deliveryDate)}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Dr. {delivery.doctor.user.lastName}</span>
            {delivery.babyWeight && <>
              <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
              <span style={{ fontSize: 12, color: 'var(--neutral-600)', fontWeight: 600 }}>
                {delivery.babyGender === 'male' ? '♂' : delivery.babyGender === 'female' ? '♀' : '●'} {(delivery.babyWeight / 1000).toFixed(2)} kg
              </span>
            </>}
          </div>
        </div>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color="var(--neutral-400)"/>
      </button>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px,1fr))', gap: 8 }}>
            {[
              { label: 'Type',       value: DELIVERY_TYPE_LABEL[delivery.deliveryType] },
              { label: 'Médecin',    value: `Dr. ${delivery.doctor.user.firstName} ${delivery.doctor.user.lastName}` },
              { label: 'Date',       value: fmtDatetime(delivery.deliveryDate) },
              ...(delivery.babyGender ? [{ label: 'Sexe bébé', value: delivery.babyGender === 'male' ? 'Garçon' : 'Fille' }] : []),
              ...(delivery.babyWeight ? [{ label: 'Poids', value: `${delivery.babyWeight} g (${(delivery.babyWeight/1000).toFixed(2)} kg)` }] : []),
              ...(delivery.babyHeight ? [{ label: 'Taille', value: `${delivery.babyHeight} cm` }] : []),
            ].map(f => (
              <div key={f.label} style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>{f.label}</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-800)' }}>{f.value}</div>
              </div>
            ))}
          </div>
          {(delivery.apgar1 !== undefined || delivery.apgar5 !== undefined) && (
            <div style={{ display: 'flex', gap: 8 }}>
              {delivery.apgar1 !== undefined && (
                <div style={{ flex: 1, padding: '10px 14px', borderRadius: 10, background: `${apgarColor(delivery.apgar1)}12`, border: `1.5px solid ${apgarColor(delivery.apgar1)}30`, textAlign: 'center' }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: apgarColor(delivery.apgar1) }}>{delivery.apgar1}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>APGAR 1 min</div>
                </div>
              )}
              {delivery.apgar5 !== undefined && (
                <div style={{ flex: 1, padding: '10px 14px', borderRadius: 10, background: `${apgarColor(delivery.apgar5)}12`, border: `1.5px solid ${apgarColor(delivery.apgar5)}30`, textAlign: 'center' }}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: apgarColor(delivery.apgar5) }}>{delivery.apgar5}</div>
                  <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600 }}>APGAR 5 min</div>
                </div>
              )}
            </div>
          )}
          {delivery.complications && (
            <div style={{ padding: '8px 10px', background: '#fef2f2', borderRadius: 8, border: '1px solid #fca5a5' }}>
              <div style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Complications</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)' }}>{delivery.complications}</p>
            </div>
          )}
          {delivery.notes && (
            <div style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>Notes</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)' }}>{delivery.notes}</p>
            </div>
          )}
          {isAdmin && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditModal(true)}>Modifier</Button>
            </div>
          )}
        </div>
      )}

      {editModal && (
        <DeliveryModal
          initial={delivery}
          pregnancy={delivery.pregnancy as unknown as Pregnancy & { patient: Delivery['patient'] }}
          doctors={doctors}
          onClose={() => setEditModal(false)}
          onSaved={d => { onUpdate(d); setEditModal(false); }}
        />
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Maternite() {
  const { user } = useAuth();
  const isAdmin  = user?.role === 'admin' || user?.role === 'staff';

  const [pregnancies, setPregnancies] = useState<Pregnancy[]>([]);
  const [deliveries,  setDeliveries]  = useState<Delivery[]>([]);
  const [stats,       setStats]       = useState<MaterniteStats | null>(null);
  const [loading,     setLoading]     = useState(true);
  const [tab,         setTab]         = useState<'grossesses'|'accouchements'>('grossesses');
  const [filterStatus, setFilterStatus] = useState<string>('active');
  const [showModal,   setShowModal]   = useState(false);
  const [doctors,  setDoctors]  = useState<DocEntry[]>([]);
  const [patients, setPatients] = useState<PatEntry[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pregRes, delRes, s] = await Promise.all([getPregnancies(), getDeliveries(), getStats()]);
      setPregnancies(pregRes.pregnancies);
      setDeliveries(delRes.deliveries);
      setStats(s);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    api.get('/doctors').then((r: { data: { doctors?: DocEntry[] } })  => setDoctors(r.data.doctors ?? [])).catch(() => {});
    api.get('/patients').then((r: { data: { patients?: PatEntry[] } }) => setPatients(r.data.patients ?? [])).catch(() => {});
  }, [load]);

  const handlePregUpdate = (updated: Pregnancy) =>
    setPregnancies(prev => prev.map(p => p._id === updated._id ? updated : p));
  const handleDelUpdate = (updated: Delivery) =>
    setDeliveries(prev => prev.map(d => d._id === updated._id ? updated : d));

  const onDeliveryCreated = (d: Delivery) => {
    setDeliveries(prev => [d, ...prev]);
    setPregnancies(prev => prev.map(p => p._id === d.pregnancy._id ? { ...p, status: d.status === 'completed' ? 'delivered' : p.status } : p));
  };

  const filteredPregs = useMemo(() => {
    if (!filterStatus) return pregnancies;
    return pregnancies.filter(p => p.status === filterStatus);
  }, [pregnancies, filterStatus]);

  const highRiskActive = pregnancies.filter(p => p.status === 'active' && p.riskLevel === 'high').length;

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Maternité</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Suivi des grossesses et accouchements</p>
        </div>
        {isAdmin && <Button variant="primary" icon="plus" onClick={() => setShowModal(true)}>Nouvelle grossesse</Button>}
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Grossesses actives"    value={stats.activePregnancies} icon="department-gyno" color="var(--primary-600)"/>
          <StatCard label="Risque élevé"          value={stats.highRisk}          icon="alert"           color="#dc2626"/>
          <StatCard label="Accouchements ce mois" value={stats.deliveriesMonth}   icon="heart"           color="var(--success-600)"/>
          <StatCard label="En cours d'accouchement" value={stats.inProgress}      icon="activity"        color="var(--warning-600)"/>
        </div>
      )}

      {/* Alerte grossesses à risque */}
      {highRiskActive > 0 && (
        <div style={{ margin: '10px 28px 0', padding: '10px 14px', background: '#fef2f2', borderRadius: 10, border: '1px solid #fca5a5', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <Icon name="alert" size={15} color="#dc2626"/>
          <span style={{ fontSize: 13, color: '#991b1b', fontWeight: 600 }}>
            {highRiskActive} grossesse{highRiskActive > 1 ? 's' : ''} à risque élevé en suivi actif
          </span>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {(['grossesses','accouchements'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === t ? 700 : 500, color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {t === 'grossesses' ? `Grossesses (${pregnancies.filter(p => p.status === 'active').length} actives)` : `Accouchements (${deliveries.length})`}
          </button>
        ))}
      </div>

      {/* Filtres */}
      {tab === 'grossesses' && (
        <div style={{ padding: '10px 28px 0', display: 'flex', gap: 6, flexShrink: 0 }}>
          {[
            { value: 'active', label: 'Actives' },
            { value: 'delivered', label: 'Accouchées' },
            { value: 'lost', label: 'Pertes' },
            { value: '', label: 'Toutes' },
          ].map(f => (
            <button key={f.value} onClick={() => setFilterStatus(f.value)} style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterStatus === f.value ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterStatus === f.value ? 'var(--primary-50)' : 'white', color: filterStatus === f.value ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterStatus === f.value ? 700 : 500, cursor: 'pointer' }}>
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* Liste */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : tab === 'grossesses' ? (
          filteredPregs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="department-gyno" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucune grossesse {filterStatus === 'active' ? 'active' : filterStatus === 'delivered' ? 'livrée' : ''} enregistrée.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredPregs.map(p => (
                <PregnancyCard key={p._id} preg={p} isAdmin={isAdmin} doctors={doctors} onUpdate={handlePregUpdate} onDeliveryCreated={onDeliveryCreated}/>
              ))}
            </div>
          )
        ) : (
          deliveries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="heart" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucun accouchement enregistré.</p>
            </div>
          ) : (
            deliveries.map(d => (
              <DeliveryCard key={d._id} delivery={d} isAdmin={isAdmin} doctors={doctors} onUpdate={handleDelUpdate}/>
            ))
          )
        )}
      </div>

      {showModal && (
        <PregnancyModal
          doctors={doctors}
          patients={patients}
          onClose={() => setShowModal(false)}
          onSaved={p => { setPregnancies(prev => [p, ...prev]); setShowModal(false); }}
        />
      )}
    </div>
  );
}
