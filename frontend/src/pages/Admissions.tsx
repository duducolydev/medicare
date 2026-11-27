import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Button from '../components/ui/Button';
import Badge  from '../components/ui/Badge';
import Icon   from '../components/ui/Icon';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getRequests, getDeskStats, getRequestById, createRequest, updateRequest,
  approveRequest, refuseRequest, cancelRequest, registerDeposit, admitRequest, downloadTicket,
  TYPE_LABEL, ORIGIN_LABEL, STATUS_LABEL, STATUS_TONE, FORMALITY_LABEL,
  type AdmissionRequest, type AdmissionRequestType, type AdmissionOrigin,
  type AdmissionDeskStats, type Formalities,
} from '../services/admissions';
import { COUNTER_METHODS, METHOD_LABEL, type PaymentMethod, type Payment } from '../services/payments';
import { getAvailableRooms, type Room } from '../services/rooms';
import { adminGetAllPatients } from '../services/patients';
import type { Patient } from '../types';
import { api } from '../services/api';
import { exportCSV, csvFilename } from '../utils/csv';
import { confirmAction } from '../lib/confirm';

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtInt = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0));

function fmtShort(n: number, cur: string): string {
  const v = Math.abs(Math.round(n ?? 0));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} M ${cur}`;
  if (v >= 10_000)    return `${Math.round(v / 1_000)} k ${cur}`;
  return `${fmtInt(v)} ${cur}`;
}

const TYPE_COLOR: Record<AdmissionRequestType, string> = {
  programmee: 'var(--primary-600)', urgence: 'var(--danger-600)',
  transfert: '#7C3AED', consultation: '#0D9488',
};

const patientName = (r: AdmissionRequest) =>
  `${r.patient?.user?.firstName ?? ''} ${r.patient?.user?.lastName ?? ''}`.trim() || '—';

const doctorName = (r: AdmissionRequest) =>
  r.doctor?.user ? `Dr ${r.doctor.user.firstName} ${r.doctor.user.lastName}` : '—';

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)',
  letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};
const thSt = (align: 'left' | 'right' = 'left'): React.CSSProperties => ({
  textAlign: align, padding: '10px 14px', fontSize: 10.5, fontWeight: 700,
  color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase',
});

type TabId = 'file' | 'admis' | 'clos';

interface Ref { _id: string; name?: string; user?: { firstName: string; lastName: string }; specialty?: string }

// ── Composants partagés ───────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: {
  label: string; value: string; icon: string; color: string; sub?: string;
}) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 170 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={18} color={color}/>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 10.5, color, marginTop: 1, fontWeight: 700 }}>{sub}</div>}
      </div>
    </div>
  );
}

interface Opt { value: string; label: string; sub?: string }

function PickSelect({ options, value, onChange, placeholder }: {
  options: Opt[]; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  const [open, setOpen]     = useState(false);
  const [search, setSearch] = useState('');
  const ref      = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = options.find(o => o.value === value);
  const filtered = search
    ? options.filter(o => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(search.toLowerCase()))
    : options;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    setTimeout(() => inputRef.current?.focus(), 10);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ ...inputSt, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: selected ? 'var(--neutral-900)' : 'var(--neutral-400)' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? selected.label : (placeholder ?? '— Sélectionner —')}
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} color="var(--neutral-400)"/>
      </button>
      {open && (
        <div style={{ position: 'absolute', zIndex: 60, top: '100%', left: 0, right: 0, marginTop: 4, background: 'white', border: '1.5px solid var(--primary-200)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', maxHeight: 250, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: 8 }}>
            <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
              style={{ ...inputSt, padding: '6px 10px', fontSize: 12.5 }}/>
          </div>
          <div style={{ overflowY: 'auto' }}>
            {filtered.length === 0
              ? <div style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun résultat</div>
              : filtered.slice(0, 80).map(o => (
                <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false); }}
                  style={{ width: '100%', textAlign: 'left', padding: '9px 14px', border: 'none', background: o.value === value ? 'var(--primary-50)' : 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{o.label}</span>
                  {o.sub && <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{o.sub}</span>}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Pastilles de formalités : l'état du dossier se lit d'un coup d'œil. */
function FormalityDots({ formalities }: { formalities: Formalities }) {
  const keys = Object.keys(FORMALITY_LABEL) as (keyof Formalities)[];
  return (
    <div style={{ display: 'flex', gap: 4 }}>
      {keys.map(k => (
        <span key={k} title={`${FORMALITY_LABEL[k]} — ${formalities?.[k] ? 'fait' : 'à faire'}`}
          style={{ width: 9, height: 9, borderRadius: '50%', background: formalities?.[k] ? 'var(--success-500)' : 'var(--neutral-200)' }}/>
      ))}
    </div>
  );
}

// ── Modale de création ────────────────────────────────────────────────────────

function NewRequestModal({ patients, departments, doctors, rooms, onClose, onCreated }: {
  patients: Patient[]; departments: Ref[]; doctors: Ref[]; rooms: Room[];
  onClose: () => void; onCreated: (r: AdmissionRequest) => void;
}) {
  const cur = useCurrencySymbol();
  const [form, setForm] = useState({
    patient: '', department: '', doctor: '', motif: '', diagnosis: '',
    type: 'programmee' as AdmissionRequestType, origin: 'domicile' as AdmissionOrigin,
    plannedDate: new Date().toISOString().slice(0, 10),
    expectedDays: '', depositRequired: '', roomRef: '',
    accName: '', accPhone: '', accRelation: '', notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const room = rooms.find(r => r._id === form.roomRef);
  const days = Number(form.expectedDays) || 0;
  // Suggestion d'acompte : le séjour estimé au tarif de la chambre choisie
  const suggestion = room && days ? (room.dailyRate ?? 0) * days : 0;

  const submit = async () => {
    if (!form.patient || !form.department || !form.doctor || !form.motif.trim()) {
      setError('Patient, service, médecin et motif sont requis.');
      return;
    }
    setSaving(true); setError('');
    try {
      const { request } = await createRequest({
        patient: form.patient, department: form.department, doctor: form.doctor,
        motif: form.motif.trim(), diagnosis: form.diagnosis.trim() || undefined,
        type: form.type, origin: form.origin,
        plannedDate: form.plannedDate || undefined,
        expectedDays: form.expectedDays ? Number(form.expectedDays) : undefined,
        depositRequired: form.depositRequired ? Number(form.depositRequired) : 0,
        roomRef: form.roomRef || undefined,
        accompanyingPerson: form.accName.trim()
          ? { name: form.accName.trim(), phone: form.accPhone.trim() || undefined, relationship: form.accRelation.trim() || undefined }
          : undefined,
        notes: form.notes.trim() || undefined,
      });
      onCreated(request);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Création impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 680, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>Nouveau dossier d'admission</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>
          Le dossier prépare l'entrée : formalités, couverture et acompte. Le lit est affecté à l'admission effective.
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelSt}>PATIENT</label>
          <PickSelect value={form.patient} onChange={v => setForm(f => ({ ...f, patient: v }))}
            placeholder="— Choisir un patient —"
            options={patients.map(p => ({
              value: (p as any)._id,
              label: `${(p as any).user?.firstName ?? ''} ${(p as any).user?.lastName ?? ''}`.trim(),
              sub:   [(p as any).patientId, (p as any).insurance?.provider].filter(Boolean).join(' · '),
            }))}/>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>TYPE</label>
            <select value={form.type} onChange={set('type')} style={inputSt}>
              {(Object.keys(TYPE_LABEL) as AdmissionRequestType[]).map(t => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>PROVENANCE</label>
            <select value={form.origin} onChange={set('origin')} style={inputSt}>
              {(Object.keys(ORIGIN_LABEL) as AdmissionOrigin[]).map(o => (
                <option key={o} value={o}>{ORIGIN_LABEL[o]}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>ENTRÉE PRÉVUE</label>
            <input type="date" value={form.plannedDate} onChange={set('plannedDate')} style={inputSt}/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>SERVICE</label>
            <select value={form.department} onChange={set('department')} style={inputSt}>
              <option value="">— Choisir —</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>MÉDECIN RÉFÉRENT</label>
            <select value={form.doctor} onChange={set('doctor')} style={inputSt}>
              <option value="">— Choisir —</option>
              {doctors.map(d => (
                <option key={d._id} value={d._id}>
                  Dr {d.user?.firstName} {d.user?.lastName}{d.specialty ? ` — ${d.specialty}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelSt}>MOTIF D'ADMISSION</label>
          <input value={form.motif} onChange={set('motif')} style={inputSt} placeholder="ex. Surveillance post-opératoire"/>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 2 }}>
            <label style={labelSt}>DIAGNOSTIC (OPTIONNEL)</label>
            <input value={form.diagnosis} onChange={set('diagnosis')} style={inputSt}/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>NUITS ESTIMÉES</label>
            <input type="number" min={0} value={form.expectedDays} onChange={set('expectedDays')} style={inputSt} placeholder="0"/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>CHAMBRE SOUHAITÉE (OPTIONNEL)</label>
            <select value={form.roomRef} onChange={set('roomRef')} style={inputSt}>
              <option value="">— Aucune préférence —</option>
              {rooms.map(r => (
                <option key={r._id} value={r._id}>
                  {r.number} — {r.type}{r.dailyRate ? ` · ${fmtInt(r.dailyRate)} ${cur}/nuit` : ''}
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>ACOMPTE DEMANDÉ ({cur})</label>
            <input type="number" min={0} value={form.depositRequired} onChange={set('depositRequired')} style={inputSt} placeholder="0"/>
            {suggestion > 0 && (
              <button type="button" onClick={() => setForm(f => ({ ...f, depositRequired: String(suggestion) }))}
                style={{ marginTop: 6, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontSize: 11.5, color: 'var(--primary-600)', fontWeight: 600 }}>
                Séjour estimé : {fmtInt(suggestion)} {cur} — utiliser
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>ACCOMPAGNANT</label>
            <input value={form.accName} onChange={set('accName')} style={inputSt} placeholder="Nom"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>TÉLÉPHONE</label>
            <input value={form.accPhone} onChange={set('accPhone')} style={inputSt} placeholder="+221…"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>LIEN</label>
            <input value={form.accRelation} onChange={set('accRelation')} style={inputSt} placeholder="ex. Épouse"/>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelSt}>NOTES</label>
          <input value={form.notes} onChange={set('notes')} style={inputSt} placeholder="Précisions pour le bureau des entrées"/>
        </div>

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" icon="check" loading={saving} onClick={submit}>Ouvrir le dossier</Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale de détail ──────────────────────────────────────────────────────────

function RequestDetailModal({ request: initial, rooms, isAdmin, onClose, onChanged }: {
  request: AdmissionRequest; rooms: Room[]; isAdmin: boolean;
  onClose: () => void; onChanged: (r: AdmissionRequest | null) => void;
}) {
  const cur = useCurrencySymbol();
  const { fmtDate, fmtDateTime } = useDateFormatter();
  const [request, setRequest]   = useState(initial);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [busy,  setBusy]  = useState(false);
  const [error, setError] = useState('');

  // Acompte
  const [showDeposit, setShowDeposit] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');

  // Admission
  const [roomRef,  setRoomRef]  = useState(typeof initial.roomRef === 'object' ? initial.roomRef?._id ?? '' : initial.roomRef ?? '');
  const [required, setRequired] = useState(String(initial.depositRequired ?? 0));

  useEffect(() => {
    getRequestById(initial._id)
      .then(r => { setRequest(r.request); setPayments(r.payments); })
      .catch(() => {});
  }, [initial._id]);

  const refresh = async (updated: AdmissionRequest) => {
    setRequest(updated);
    onChanged(updated);
    try {
      const r = await getRequestById(updated._id);
      setPayments(r.payments);
    } catch { /* la liste des reçus n'est pas critique */ }
  };

  const run = async (fn: () => Promise<{ request: AdmissionRequest }>) => {
    setBusy(true); setError('');
    try {
      const { request: updated } = await fn();
      await refresh(updated);
      return true;
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Opération impossible.');
      return false;
    } finally { setBusy(false); }
  };

  const toggleFormality = (key: keyof Formalities) => {
    if (key === 'depositSettled') return;   // découle des reçus
    run(() => updateRequest(request._id, { formalities: { [key]: !request.formalities?.[key] } as any }));
  };

  const handleDeposit = async () => {
    const value = Number(amount) || 0;
    if (value <= 0) return;
    setBusy(true); setError('');
    try {
      const { request: updated } = await registerDeposit(request._id, {
        amount: value, method, reference: payRef.trim() || undefined,
      });
      await refresh(updated);
      setShowDeposit(false); setAmount(''); setPayRef('');
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Encaissement impossible.');
    } finally { setBusy(false); }
  };

  const handleAdmit = async (waiveDeposit = false) => {
    setBusy(true); setError('');
    try {
      const res = await admitRequest(request._id, { roomRef: roomRef || undefined, waiveDeposit });
      await refresh(res.request);
      await confirmAction({
        title: 'Patient admis',
        text: `${patientName(res.request)} est hospitalisé${res.admission.room ? ` — ${res.admission.room}` : ''}.`,
        confirmLabel: 'Fermer', danger: false,
      });
    } catch (e: any) {
      const message = e?.response?.data?.message ?? 'Admission impossible.';
      setError(message);
      // L'acompte est une règle de gestion : un administrateur peut la lever
      if (isAdmin && /acompte incomplet/i.test(message)) {
        const ok = await confirmAction({
          title: 'Admettre malgré l\'acompte incomplet ?',
          text: message,
          confirmLabel: 'Admettre quand même',
        });
        if (ok) await handleAdmit(true);
      }
    } finally { setBusy(false); }
  };

  const handleRefuse = async () => {
    const reason = window.prompt('Motif du refus ?');
    if (!reason?.trim()) return;
    await run(() => refuseRequest(request._id, reason.trim()));
  };

  const handleCancel = async () => {
    const ok = await confirmAction({
      title: `Annuler le dossier ${request.requestNumber} ?`,
      text: 'Le dossier reste tracé mais ne sera plus traité.',
      confirmLabel: 'Annuler le dossier',
    });
    if (!ok) return;
    await run(() => cancelRequest(request._id));
  };

  const depositDue = Math.max(0, (request.depositRequired ?? 0) - (request.depositPaid ?? 0));
  const blocked    = !request.formalities?.identityVerified || !request.formalities?.consentSigned;
  const open       = request.status === 'pending' || request.status === 'approved';

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 820, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        {/* En-tête */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{request.requestNumber}</span>
              <Badge tone={STATUS_TONE[request.status]} size="sm">{STATUS_LABEL[request.status]}</Badge>
              <span style={{ fontSize: 12, fontWeight: 700, color: TYPE_COLOR[request.type] }}>{TYPE_LABEL[request.type]}</span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>{patientName(request)}</div>
            <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginTop: 2 }}>
              {request.patient?.patientId ? `${request.patient.patientId} · ` : ''}
              {request.department?.name} · {doctorName(request)} · entrée prévue {fmtDate(request.plannedDate)}
            </div>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4 }}>
            <Icon name="x" size={18} color="var(--neutral-400)"/>
          </button>
        </div>

        {/* Motif et séjour */}
        <div style={{ background: 'var(--neutral-50)', borderRadius: 12, padding: 16, marginBottom: 16, fontSize: 13 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>{request.motif}</div>
          {request.diagnosis && <div style={{ color: 'var(--neutral-600)' }}>{request.diagnosis}</div>}
          <div style={{ color: 'var(--neutral-500)', fontSize: 12.5, marginTop: 6 }}>
            Provenance : {ORIGIN_LABEL[request.origin]}
            {request.expectedDays ? ` · ${request.expectedDays} nuit(s) estimée(s)` : ''}
            {request.admittedAt ? ` · admis le ${fmtDateTime(request.admittedAt)}` : ''}
            {request.admission?.room ? ` · ${request.admission.room}` : ''}
          </div>
          {request.accompanyingPerson?.name && (
            <div style={{ color: 'var(--neutral-500)', fontSize: 12.5, marginTop: 4 }}>
              Accompagnant : {[request.accompanyingPerson.name, request.accompanyingPerson.relationship, request.accompanyingPerson.phone].filter(Boolean).join(' · ')}
            </div>
          )}
          {request.refusalReason && (
            <div style={{ color: 'var(--danger-600)', fontSize: 12.5, marginTop: 6, fontWeight: 600 }}>
              Motif : {request.refusalReason}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
          {/* Couverture */}
          <div style={{ flex: '1 1 300px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>Prise en charge</div>
            {request.insurer ? (
              <>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-700)' }}>{request.insurer.name}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                  {request.patient?.insurance?.memberId ? `N° ${request.patient.insurance.memberId} · ` : ''}
                  {request.coverageRate ?? 0} % de couverture
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--neutral-600)' }}>Patient payant — aucune convention au dossier.</div>
            )}
            {request.insuranceNote && (
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--warning-700)', background: 'var(--warning-50)', padding: '7px 10px', borderRadius: 8 }}>
                {request.insuranceNote}
              </div>
            )}
          </div>

          {/* Formalités */}
          <div style={{ flex: '1 1 300px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12, padding: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>Formalités</div>
            {(Object.keys(FORMALITY_LABEL) as (keyof Formalities)[]).map(k => {
              const done     = !!request.formalities?.[k];
              const editable = open && k !== 'depositSettled';
              return (
                <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '5px 0', cursor: editable ? 'pointer' : 'default' }}>
                  <input type="checkbox" checked={done} disabled={!editable || busy} onChange={() => toggleFormality(k)}
                    style={{ accentColor: 'var(--success-600)', width: 15, height: 15 }}/>
                  <span style={{ fontSize: 12.5, color: done ? 'var(--neutral-800)' : 'var(--neutral-500)' }}>
                    {FORMALITY_LABEL[k]}
                    {k === 'depositSettled' && <span style={{ color: 'var(--neutral-400)' }}> (suit les reçus)</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Acompte */}
        <div style={{ background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12, padding: 16, marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 800 }}>Acompte</div>
            {open && depositDue > 0 && (
              <Button variant="secondary" size="xs" icon="wallet"
                onClick={() => { setShowDeposit(v => !v); setAmount(String(depositDue)); }}>
                Encaisser
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13, marginBottom: showDeposit ? 12 : 0 }}>
            <div>
              <span style={{ color: 'var(--neutral-500)' }}>Demandé : </span>
              <strong>{fmtInt(request.depositRequired ?? 0)} {cur}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--neutral-500)' }}>Versé : </span>
              <strong style={{ color: 'var(--success-600)' }}>{fmtInt(request.depositPaid ?? 0)} {cur}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--neutral-500)' }}>Reste : </span>
              <strong style={{ color: depositDue > 0 ? 'var(--warning-700)' : 'var(--success-600)' }}>{fmtInt(depositDue)} {cur}</strong>
            </div>
            {open && (
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="number" min={0} value={required} onChange={e => setRequired(e.target.value)}
                  style={{ ...inputSt, width: 120, padding: '6px 9px', fontSize: 12.5 }}/>
                <Button variant="ghost" size="xs" loading={busy}
                  disabled={busy || Number(required) === request.depositRequired}
                  onClick={() => run(() => updateRequest(request._id, { depositRequired: Number(required) }))}>
                  Ajuster
                </Button>
              </div>
            )}
          </div>

          {showDeposit && (
            <div style={{ background: 'var(--neutral-50)', borderRadius: 10, padding: 12, display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 120 }}>
                <label style={labelSt}>MONTANT ({cur})</label>
                <input type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} style={inputSt}/>
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <label style={labelSt}>MOYEN</label>
                <select value={method} onChange={e => setMethod(e.target.value as PaymentMethod)} style={inputSt}>
                  {COUNTER_METHODS.map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <label style={labelSt}>RÉFÉRENCE</label>
                <input value={payRef} onChange={e => setPayRef(e.target.value)} style={inputSt} placeholder="N° de transaction"/>
              </div>
              <Button variant="primary" size="sm" icon="check" loading={busy} disabled={busy || !amount} onClick={handleDeposit}>
                Valider
              </Button>
            </div>
          )}

          {payments.length > 0 && (
            <div style={{ marginTop: 12, borderTop: '1px solid var(--neutral-100)', paddingTop: 10 }}>
              {payments.map(p => (
                <div key={p._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0' }}>
                  <span style={{ color: 'var(--neutral-600)' }}>
                    {p.receiptNumber} · {fmtDate(p.paidAt)} · {METHOD_LABEL[p.method]}
                    {p.status === 'refunded' && <Badge tone="danger" size="xs" style={{ marginLeft: 6 }}>Remboursé</Badge>}
                  </span>
                  <strong style={{ color: p.status === 'refunded' ? 'var(--neutral-400)' : 'var(--success-600)' }}>
                    {fmtInt(p.amount)} {cur}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lit */}
        {open && (
          <div style={{ background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12, padding: 16, marginBottom: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 10 }}>Chambre à l'entrée</div>
            <select value={roomRef} onChange={e => setRoomRef(e.target.value)} style={{ ...inputSt, maxWidth: 420 }}>
              <option value="">— Sans affectation (lit attribué plus tard) —</option>
              {rooms.map(r => (
                <option key={r._id} value={r._id}>
                  {r.number} — {r.type}{r.dailyRate ? ` · ${fmtInt(r.dailyRate)} ${cur}/nuit` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button variant="ghost" icon="download" onClick={() => downloadTicket(request._id, request.requestNumber)}>Bulletin</Button>
          {open && <Button variant="ghost" icon="x-circle" onClick={handleCancel} disabled={busy}>Annuler le dossier</Button>}
          {open && <Button variant="ghost" icon="alert" onClick={handleRefuse} disabled={busy}>Refuser</Button>}
          {request.status === 'pending' && (
            <Button variant="secondary" icon="check" loading={busy} onClick={() => run(() => approveRequest(request._id))}>
              Valider le dossier
            </Button>
          )}
          {open && (
            <Button variant="primary" icon="building" loading={busy} disabled={busy || blocked}
              title={blocked ? 'Identité et consentement sont requis' : undefined}
              onClick={() => handleAdmit()}>
              Admettre le patient
            </Button>
          )}
        </div>
        {open && blocked && (
          <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--warning-700)', textAlign: 'right' }}>
            Identité et consentement doivent être cochés pour admettre.
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Admissions() {
  const perms       = usePermissions();
  const cur         = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();

  const [tab, setTab] = useState<TabId>('file');
  const [requests, setRequests] = useState<AdmissionRequest[]>([]);
  const [stats,    setStats]    = useState<AdmissionDeskStats | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [departments, setDepartments] = useState<Ref[]>([]);
  const [doctors,  setDoctors]  = useState<Ref[]>([]);
  const [rooms,    setRooms]    = useState<Room[]>([]);
  const [loading,  setLoading]  = useState(true);

  const [search,     setSearch]     = useState('');
  const [filterType, setFilterType] = useState('');
  const [showNew,    setShowNew]    = useState(false);
  const [openReq,    setOpenReq]    = useState<AdmissionRequest | null>(null);

  // La levée de l'acompte est réservée à l'admin côté serveur : `isAdmin`
  // garde ce sens, le reste suit les droits sur le module.
  const isAdmin  = perms.isAdmin;
  const canWrite = perms.canWrite('admissions');

  const STATUSES: Record<TabId, string[]> = {
    file:  ['pending', 'approved'],
    admis: ['admitted'],
    clos:  ['refused', 'cancelled'],
  };

  const loadRequests = useCallback(async () => {
    const all = await Promise.all(
      STATUSES[tab].map(status => getRequests({ status, search: search || undefined, type: filterType || undefined, limit: 100 })),
    );
    const merged = all.flatMap(r => r.requests);
    merged.sort((a, b) => new Date(a.plannedDate).getTime() - new Date(b.plannedDate).getTime());
    setRequests(merged);
  }, [tab, search, filterType]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadStats = useCallback(async () => {
    try { setStats(await getDeskStats()); } catch { /* stats non bloquantes */ }
  }, []);

  const loadRooms = useCallback(async () => {
    try {
      const r = await getAvailableRooms();
      setRooms((r as any).rooms ?? r ?? []);
    } catch { setRooms([]); }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [pats, depts, docs] = await Promise.all([
          adminGetAllPatients({ limit: 500 }).catch(() => ({ patients: [] as Patient[] })),
          api.get('/departments').then(r => r.data.departments as Ref[]).catch(() => []),
          api.get('/doctors').then(r => r.data.doctors as Ref[]).catch(() => []),
        ]);
        await Promise.all([loadStats(), loadRooms()]);
        if (!cancelled) {
          setPatients(pats.patients ?? []);
          setDepartments(depts);
          setDoctors(docs);
        }
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [loadStats, loadRooms]);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const afterChange = async (updated: AdmissionRequest | null) => {
    if (updated) setOpenReq(updated);
    await Promise.all([loadRequests(), loadStats(), loadRooms()]);
  };

  const exportRequests = () => {
    exportCSV(
      csvFilename('dossiers-admission'),
      ['Dossier', 'Patient', 'Type', 'Service', 'Medecin', 'Entree prevue', 'Acompte demande', 'Acompte verse', 'Statut'],
      requests.map(r => [
        r.requestNumber, patientName(r), TYPE_LABEL[r.type], r.department?.name ?? '',
        doctorName(r), fmtDate(r.plannedDate), r.depositRequired, r.depositPaid, STATUS_LABEL[r.status],
      ]),
    );
  };

  const counts = useMemo(() => ({
    file:  (stats?.pending ?? 0) + (stats?.approved ?? 0),
    admis: stats?.admitted ?? 0,
    clos:  (stats?.refused ?? 0) + (stats?.cancelled ?? 0),
  }), [stats]);

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%' }}/>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Bureau des entrées</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
            Dossiers d'admission, formalités, acomptes et entrée en hospitalisation
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {requests.length > 0 && <Button variant="ghost" icon="download" onClick={exportRequests}>Export CSV</Button>}
          {canWrite && <Button variant="primary" icon="plus" onClick={() => setShowNew(true)}>Nouveau dossier</Button>}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Dossiers à traiter" value={String(counts.file)} icon="file-text" color="var(--warning-600)"
            sub={stats.pending > 0 ? `${stats.pending} à valider` : undefined}/>
          <StatCard label="Entrées prévues aujourd'hui" value={String(stats.todayPlanned)} icon="calendar" color="var(--primary-600)"
            sub={stats.admittedToday > 0 ? `${stats.admittedToday} déjà admis` : undefined}/>
          <StatCard label="Acomptes dus" value={fmtShort(stats.depositDue, cur)} icon="wallet"
            color={stats.depositDue > 0 ? '#D97706' : '#16a34a'}/>
          <StatCard label="Entrées en retard" value={String(stats.overdue)} icon="alert"
            color={stats.overdue > 0 ? 'var(--danger-600)' : 'var(--neutral-400)'}
            sub={stats.overdue > 0 ? 'Date dépassée' : undefined}/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {([
          ['file',  `File d'attente (${counts.file})`],
          ['admis', `Admis (${counts.admis})`],
          ['clos',  `Clos (${counts.clos})`],
        ] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === id ? 700 : 500, color: tab === id ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {label}
          </button>
        ))}
      </div>

      {/* Filtres */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '10px 28px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}/>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="N° dossier, motif, diagnostic…"
            style={{ padding: '7px 12px 7px 30px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, width: 240 }}/>
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          {[{ v: '', l: 'Tous' }, { v: 'programmee', l: 'Programmées' }, { v: 'urgence', l: 'Urgences' }, { v: 'transfert', l: 'Transferts' }].map(f => (
            <button key={f.v} onClick={() => setFilterType(f.v)}
              style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterType === f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterType === f.v ? 'var(--primary-50)' : 'white', color: filterType === f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterType === f.v ? 700 : 500, cursor: 'pointer' }}>
              {f.l}
            </button>
          ))}
        </div>
      </div>

      {/* Liste */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px 28px' }}>
        {requests.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
            <Icon name="building" size={36} color="var(--neutral-300)"/>
            <div style={{ marginTop: 10, fontSize: 14 }}>
              {tab === 'file' ? 'Aucun dossier en attente.' : tab === 'admis' ? 'Aucune admission enregistrée.' : 'Aucun dossier clos.'}
            </div>
          </div>
        ) : (
          <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--neutral-50)' }}>
                  <th style={thSt()}>Dossier</th>
                  <th style={thSt()}>Patient</th>
                  <th style={thSt()}>Service / médecin</th>
                  <th style={thSt()}>Entrée prévue</th>
                  <th style={thSt()}>Formalités</th>
                  <th style={thSt('right')}>Acompte</th>
                  <th style={thSt()}>Statut</th>
                  <th style={thSt('right')}></th>
                </tr>
              </thead>
              <tbody>
                {requests.map(r => {
                  const due     = Math.max(0, (r.depositRequired ?? 0) - (r.depositPaid ?? 0));
                  const late    = r.status !== 'admitted' && new Date(r.plannedDate) < new Date(new Date().toDateString());
                  return (
                    <tr key={r._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }}>{r.requestNumber}</div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: TYPE_COLOR[r.type] }}>{TYPE_LABEL[r.type]}</div>
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600 }}>{patientName(r)}</div>
                        <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>
                          {r.insurer ? r.insurer.name : 'Patient payant'}
                        </div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                        {r.department?.name ?? '—'}
                        <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{doctorName(r)}</div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5 }}>
                        <span style={{ color: late ? 'var(--danger-600)' : 'var(--neutral-700)', fontWeight: late ? 700 : 400 }}>
                          {fmtDate(r.plannedDate)}
                        </span>
                        {r.admittedAt && <div style={{ fontSize: 11, color: 'var(--success-600)' }}>admis le {fmtDate(r.admittedAt)}</div>}
                      </td>
                      <td style={{ padding: '11px 14px' }}><FormalityDots formalities={r.formalities}/></td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', fontSize: 12.5 }}>
                        {(r.depositRequired ?? 0) === 0 ? (
                          <span style={{ color: 'var(--neutral-400)' }}>—</span>
                        ) : (
                          <>
                            <div style={{ fontWeight: 700 }}>{fmtInt(r.depositPaid ?? 0)} / {fmtInt(r.depositRequired)} {cur}</div>
                            {due > 0 && <div style={{ fontSize: 11, color: 'var(--warning-700)', fontWeight: 700 }}>reste {fmtInt(due)}</div>}
                          </>
                        )}
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <Badge tone={STATUS_TONE[r.status]} size="xs">{STATUS_LABEL[r.status]}</Badge>
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Button variant="soft" size="xs" icon="eye" onClick={() => setOpenReq(r)}>Ouvrir</Button>
                        <Button variant="ghost" size="xs" icon="download" onClick={() => downloadTicket(r._id, r.requestNumber)}>Bulletin</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modales */}
      {showNew && (
        <NewRequestModal
          patients={patients} departments={departments} doctors={doctors} rooms={rooms}
          onClose={() => setShowNew(false)}
          onCreated={async r => {
            setShowNew(false);
            setTab('file');
            await Promise.all([loadRequests(), loadStats()]);
            setOpenReq(r);
          }}
        />
      )}
      {openReq && (
        <RequestDetailModal
          request={openReq} rooms={rooms} isAdmin={isAdmin}
          onClose={() => setOpenReq(null)}
          onChanged={afterChange}
        />
      )}
    </div>
  );
}
