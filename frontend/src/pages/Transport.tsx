import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  getStats, getRequests, createRequest, updateRequest, deleteRequest,
  getVehicles, createVehicle, updateVehicle, deleteVehicle, getDrivers,
  type TransportRequest, type Vehicle, type Driver, type TransportStats,
  type TransportPriority, type TransportType, type TransportStatus,
  type VehicleType, type VehicleStatus,
  PRIORITY_LABEL, TRANSPORT_TYPE_LABEL, STATUS_LABEL,
  VEHICLE_TYPE_LABEL, VEHICLE_STATUS_LABEL,
} from '../services/transport';
import { confirmAction, confirmDelete } from '../lib/confirm';

// ── Constantes ────────────────────────────────────────────────────────────────

const PRIORITY_COLOR: Record<TransportPriority, string> = {
  urgent: '#dc2626', normal: '#d97706', scheduled: '#2563eb',
};
const STATUS_TONE: Record<TransportStatus, string> = {
  pending: 'warning', assigned: 'info', in_progress: 'primary', completed: 'success', cancelled: 'neutral',
};
const VEHICLE_STATUS_COLOR: Record<VehicleStatus, string> = {
  available: '#16a34a', in_use: '#2563eb', maintenance: '#d97706', out_of_service: '#dc2626',
};
const VEHICLE_TYPE_ICON: Record<VehicleType, string> = {
  ambulance: 'truck', transfer: 'truck', utility: 'package',
};

const STAFF_POSITIONS = [
  'Infirmier(ère)', 'Aide-soignant(e)', 'Secrétaire médical(e)',
  'Technicien(ne) de laboratoire', 'Technicien(ne) d\'imagerie',
  'Sage-femme', 'Préparateur(trice) en pharmacie',
  'Ambulancier(ère)', 'Chauffeur',
  'Agent de sécurité', 'Agent d\'entretien', 'Administratif(ve)', 'Autre',
];
const DRIVER_POSITIONS = ['Chauffeur', 'Ambulancier(ère)'];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtDatetime(d: string) {
  return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function daysUntil(d: string) {
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);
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
  const filtOpts = search ? options.filter(o => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(search.toLowerCase())) : options;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  useEffect(() => {
    if (!open || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dropH = Math.min(filtOpts.length * 46 + 52, 260);
    const up = window.innerHeight - rect.bottom < dropH;
    setDropStyle({ position: 'fixed', zIndex: 9999, background: 'white', border: '1.5px solid var(--primary-200)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', width: rect.width, left: rect.left, ...(up ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom + 2 }), maxHeight: 260, overflow: 'hidden', display: 'flex', flexDirection: 'column' });
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open, filtOpts.length]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled} onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: `1.5px solid ${open ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: 'white', textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, fontFamily: 'inherit', color: selected?.value ? 'var(--neutral-900)' : 'var(--neutral-400)' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {selected?.value ? selected.label : (placeholder ?? '— Sélectionner —')}
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} color="var(--neutral-400)"/>
      </button>
      {open && (
        <div style={dropStyle}>
          <div style={{ padding: '8px 8px 4px' }}>
            <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
              style={{ width: '100%', padding: '6px 10px', borderRadius: 7, border: '1.5px solid var(--neutral-200)', fontSize: 12.5, boxSizing: 'border-box' as const }}/>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtOpts.length === 0
              ? <div style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun résultat</div>
              : filtOpts.map(o => (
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

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: { label: string; value: string | number; icon: string; color: string; sub?: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 140 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={18} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 10.5, color, fontWeight: 700, marginTop: 1 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── Modale demande de transport ───────────────────────────────────────────────

type PatEntry = { _id: string; patientNumber?: string; user: { firstName: string; lastName: string } };

function RequestModal({ initial, patients, onClose, onSaved }: {
  initial?: TransportRequest; patients: PatEntry[];
  onClose: () => void; onSaved: (r: TransportRequest) => void;
}) {
  const [priority,  setPriority]  = useState<TransportPriority>(initial?.priority ?? 'normal');
  const [type,      setType]      = useState<TransportType>(initial?.type ?? 'patient_transfer');
  const [origin,    setOrigin]    = useState(initial?.origin ?? '');
  const [dest,      setDest]      = useState(initial?.destination ?? '');
  const [date,      setDate]      = useState(initial ? new Date(initial.scheduledDate).toISOString().slice(0,16) : '');
  const [patientId, setPatientId] = useState(initial?.patient?._id ?? '');
  const [notes,     setNotes]     = useState(initial?.notes ?? '');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  const patOpts = [{ value: '', label: '— Aucun (transport non patient) —' }, ...patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: p.patientNumber }))];

  const submit = async () => {
    if (!origin.trim() || !dest.trim() || !date) { setError('Origine, destination et date requises.'); return; }
    setLoading(true); setError('');
    try {
      const payload = { priority, type, origin: origin.trim(), destination: dest.trim(), scheduledDate: date, patient: patientId || undefined, notes: notes.trim() || undefined };
      const saved = initial ? await updateRequest(initial._id, payload) : await createRequest(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 520, maxHeight: '90vh', overflow: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier la demande' : 'Nouvelle demande de transport'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Priorité */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Priorité *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['urgent','normal','scheduled'] as const).map(p => (
                <button key={p} onClick={() => setPriority(p)} style={{ flex: 1, padding: '9px 6px', borderRadius: 9, cursor: 'pointer', border: `2px solid ${priority===p ? PRIORITY_COLOR[p] : 'var(--neutral-200)'}`, background: priority===p ? `${PRIORITY_COLOR[p]}12` : 'white', color: priority===p ? PRIORITY_COLOR[p] : 'var(--neutral-500)', fontWeight: priority===p ? 700 : 500, fontSize: 12.5, fontFamily: 'inherit' }}>
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          {/* Type */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Type de transport *</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(['patient_transfer','pickup','internal','other'] as const).map(t => (
                <button key={t} onClick={() => setType(t)} style={{ padding: '8px', borderRadius: 9, cursor: 'pointer', border: `1.5px solid ${type===t ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: type===t ? 'var(--primary-50)' : 'white', color: type===t ? 'var(--primary-700)' : 'var(--neutral-600)', fontWeight: type===t ? 700 : 400, fontSize: 12.5, fontFamily: 'inherit' }}>
                  {TRANSPORT_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          {/* Patient */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Patient <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></label>
            <SearchableSelect options={patOpts} value={patientId} onChange={setPatientId} placeholder="— Aucun —"/>
          </div>

          {/* Itinéraire */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Lieu de départ *</label>
              <input value={origin} onChange={e => setOrigin(e.target.value)} style={inp} placeholder="Ex : Urgences, Bloc 2…"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Destination *</label>
              <input value={dest} onChange={e => setDest(e.target.value)} style={inp} placeholder="Ex : CHU Principal, Domicile…"/>
            </div>
          </div>

          {/* Date */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date et heure prévues *</label>
            <input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} style={inp}/>
          </div>

          {/* Notes */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} style={{ ...inp, height: 70, resize: 'vertical' }} placeholder="Instructions particulières, matériel requis…"/>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!origin.trim() || !dest.trim() || !date}>
            {initial ? 'Enregistrer' : 'Créer la demande'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale assignation chauffeur + véhicule ───────────────────────────────────

function AssignModal({ request, drivers, vehicles, onClose, onSaved }: {
  request: TransportRequest; drivers: Driver[]; vehicles: Vehicle[];
  onClose: () => void; onSaved: (r: TransportRequest) => void;
}) {
  const [driverId,  setDriverId]  = useState(request.driver?._id ?? '');
  const [vehicleId, setVehicleId] = useState(request.vehicle?._id ?? '');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  const driverOpts  = drivers.map(d => ({ value: d._id, label: `${d.firstName} ${d.lastName}`, sub: d.position }));
  const vehicleOpts = vehicles.filter(v => v.status === 'available' || v._id === request.vehicle?._id)
    .map(v => ({ value: v._id, label: `${v.vehicleNumber} — ${v.name}`, sub: `${v.licensePlate} · ${VEHICLE_TYPE_LABEL[v.type]}` }));

  const submit = async () => {
    if (!driverId && !vehicleId) { setError('Sélectionner au moins un chauffeur ou un véhicule.'); return; }
    setLoading(true); setError('');
    try {
      const saved = await updateRequest(request._id, { driver: driverId || undefined, vehicle: vehicleId || undefined });
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 460, boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Assigner chauffeur & véhicule</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 13, color: 'var(--neutral-700)' }}>
            <div style={{ fontWeight: 700 }}>{request.origin} → {request.destination}</div>
            <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>{fmtDatetime(request.scheduledDate)}</div>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Chauffeur</label>
            <SearchableSelect options={driverOpts} value={driverId} onChange={setDriverId} placeholder="— Sélectionner un chauffeur —"/>
            {driverOpts.length === 0 && <p style={{ fontSize: 12, color: 'var(--warning-600)', margin: '4px 0 0' }}>Aucun chauffeur disponible. Ajouter des chauffeurs dans Personnel.</p>}
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Véhicule</label>
            <SearchableSelect options={vehicleOpts} value={vehicleId} onChange={setVehicleId} placeholder="— Sélectionner un véhicule —"/>
            {vehicleOpts.length === 0 && <p style={{ fontSize: 12, color: 'var(--warning-600)', margin: '4px 0 0' }}>Aucun véhicule disponible.</p>}
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>Assigner</Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale véhicule ───────────────────────────────────────────────────────────

function VehicleModal({ initial, onClose, onSaved }: {
  initial?: Vehicle; onClose: () => void; onSaved: (v: Vehicle) => void;
}) {
  const [name,    setName]    = useState(initial?.name ?? '');
  const [type,    setType]    = useState<VehicleType>(initial?.type ?? 'ambulance');
  const [plate,   setPlate]   = useState(initial?.licensePlate ?? '');
  const [brand,   setBrand]   = useState(initial?.brand ?? '');
  const [vehicleModel, setVehicleModel] = useState(initial?.vehicleModel ?? '');
  const [year,    setYear]    = useState(String(initial?.year ?? ''));
  const [cap,     setCap]     = useState(String(initial?.capacity ?? '2'));
  const [status,  setStatus]  = useState<VehicleStatus>(initial?.status ?? 'available');
  const [lastMt,  setLastMt]  = useState(initial?.lastMaintenance ? new Date(initial.lastMaintenance).toISOString().slice(0,10) : '');
  const [nextMt,  setNextMt]  = useState(initial?.nextMaintenance ? new Date(initial.nextMaintenance).toISOString().slice(0,10) : '');
  const [notes,   setNotes]   = useState(initial?.notes ?? '');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  const submit = async () => {
    if (!name.trim() || !plate.trim() || !cap) { setError('Nom, immatriculation et capacité requis.'); return; }
    setLoading(true); setError('');
    try {
      const payload = { name: name.trim(), type, licensePlate: plate.trim().toUpperCase(), brand: brand || undefined, vehicleModel: vehicleModel || undefined, year: year ? Number(year) : undefined, capacity: Number(cap), status, lastMaintenance: lastMt || undefined, nextMaintenance: nextMt || undefined, notes: notes.trim() || undefined };
      const saved = initial ? await updateVehicle(initial._id, payload) : await createVehicle(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 520, maxHeight: '90vh', overflow: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier le véhicule' : 'Ajouter un véhicule'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Type *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['ambulance','transfer','utility'] as const).map(t => (
                <button key={t} onClick={() => setType(t)} style={{ flex: 1, padding: '9px', borderRadius: 9, cursor: 'pointer', border: `1.5px solid ${type===t ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: type===t ? 'var(--primary-50)' : 'white', color: type===t ? 'var(--primary-700)' : 'var(--neutral-600)', fontWeight: type===t ? 700 : 400, fontSize: 12.5, fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                  <Icon name={VEHICLE_TYPE_ICON[t]} size={13} color="currentColor"/>
                  {VEHICLE_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Nom *</label>
            <input value={name} onChange={e => setName(e.target.value)} style={inp} placeholder="Ex : Ambulance 1, Navette…"/>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Immatriculation *</label>
              <input value={plate} onChange={e => setPlate(e.target.value)} style={inp} placeholder="DK-2024-AB"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Capacité (personnes) *</label>
              <input type="number" value={cap} onChange={e => setCap(e.target.value)} style={inp} min={1} placeholder="2"/>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Marque</label>
              <input value={brand} onChange={e => setBrand(e.target.value)} style={inp} placeholder="Toyota"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Modèle</label>
              <input value={vehicleModel} onChange={e => setVehicleModel(e.target.value)} style={inp} placeholder="Land Cruiser"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Année</label>
              <input type="number" value={year} onChange={e => setYear(e.target.value)} style={inp} placeholder="2022" min={2000} max={2030}/>
            </div>
          </div>

          {initial && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Statut</label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(['available','in_use','maintenance','out_of_service'] as const).map(s => (
                  <button key={s} onClick={() => setStatus(s)} style={{ padding: '7px 12px', borderRadius: 8, cursor: 'pointer', border: `1.5px solid ${status===s ? VEHICLE_STATUS_COLOR[s] : 'var(--neutral-200)'}`, background: status===s ? `${VEHICLE_STATUS_COLOR[s]}12` : 'white', color: status===s ? VEHICLE_STATUS_COLOR[s] : 'var(--neutral-600)', fontWeight: status===s ? 700 : 400, fontSize: 12, fontFamily: 'inherit' }}>
                    {VEHICLE_STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Dernière maintenance</label>
              <input type="date" value={lastMt} onChange={e => setLastMt(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Prochaine maintenance</label>
              <input type="date" value={nextMt} onChange={e => setNextMt(e.target.value)} style={inp}/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes</label>
            <input value={notes} onChange={e => setNotes(e.target.value)} style={inp} placeholder="Équipements, restrictions…"/>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>{initial ? 'Enregistrer' : 'Ajouter le véhicule'}</Button>
        </div>
      </div>
    </div>
  );
}

// ── Card véhicule ─────────────────────────────────────────────────────────────

function VehicleCard({ vehicle, isAdmin, onUpdate, onDelete }: {
  vehicle: Vehicle; isAdmin: boolean;
  onUpdate: (v: Vehicle) => void; onDelete: (id: string) => void;
}) {
  const [editModal,  setEditModal]  = useState(false);
  const [deleting,   setDeleting]   = useState(false);
  const color  = VEHICLE_STATUS_COLOR[vehicle.status];
  const today  = new Date();
  const nextMt = vehicle.nextMaintenance ? daysUntil(vehicle.nextMaintenance) : null;
  const maintenanceAlert = nextMt !== null && nextMt <= 30;

  const handleDelete = async () => {
    const ok = await confirmDelete('Supprimer ce véhicule ?', `${vehicle.name} — ${vehicle.licensePlate}`);
    if (!ok) return;
    setDeleting(true);
    try { await deleteVehicle(vehicle._id); onDelete(vehicle._id); } catch { setDeleting(false); }
  };

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${maintenanceAlert ? '#fde68a' : 'var(--neutral-100)'}`, padding: '16px 18px' }}>
      {/* En-tête */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: `${color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={VEHICLE_TYPE_ICON[vehicle.type]} size={18} color={color}/>
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--neutral-900)' }}>{vehicle.name}</div>
            <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>{vehicle.vehicleNumber} · {VEHICLE_TYPE_LABEL[vehicle.type]}</div>
          </div>
        </div>
        <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: `${color}14`, color }}>
          {VEHICLE_STATUS_LABEL[vehicle.status]}
        </span>
      </div>

      {/* Infos */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--neutral-800)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 6, letterSpacing: '0.05em' }}>
          {vehicle.licensePlate}
        </span>
        {vehicle.brand && <span style={{ fontSize: 12, color: 'var(--neutral-600)', display: 'flex', alignItems: 'center', gap: 3 }}><Icon name="info" size={11} color="var(--neutral-400)"/>{vehicle.brand} {vehicle.vehicleModel} {vehicle.year && `(${vehicle.year})`}</span>}
        <span style={{ fontSize: 12, color: 'var(--neutral-600)', display: 'flex', alignItems: 'center', gap: 3 }}><Icon name="users" size={11} color="var(--neutral-400)"/>{vehicle.capacity} pers.</span>
      </div>

      {/* Maintenance */}
      {(vehicle.lastMaintenance || vehicle.nextMaintenance) && (
        <div style={{ display: 'flex', gap: 12, fontSize: 11.5, color: 'var(--neutral-500)', marginBottom: 10 }}>
          {vehicle.lastMaintenance && <span>Dernière : {fmtDate(vehicle.lastMaintenance)}</span>}
          {vehicle.nextMaintenance && (
            <span style={{ color: maintenanceAlert ? (nextMt! <= 7 ? '#dc2626' : '#d97706') : 'var(--neutral-500)', fontWeight: maintenanceAlert ? 700 : 400 }}>
              Prochaine : {fmtDate(vehicle.nextMaintenance)} {maintenanceAlert && `(J-${nextMt})`}
            </span>
          )}
        </div>
      )}

      {vehicle.notes && <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 10, fontStyle: 'italic' }}>{vehicle.notes}</div>}

      {/* Actions */}
      {isAdmin && (
        <div style={{ display: 'flex', gap: 6, borderTop: '1px solid var(--neutral-100)', paddingTop: 10 }}>
          <Button variant="ghost"  size="sm" icon="edit"  onClick={() => setEditModal(true)}>Modifier</Button>
          <Button variant="danger" size="sm" icon="trash" loading={deleting} onClick={handleDelete}/>
        </div>
      )}

      {editModal && <VehicleModal initial={vehicle} onClose={() => setEditModal(false)} onSaved={v => { onUpdate(v); setEditModal(false); }}/>}
    </div>
  );
}

// ── Card demande de transport ─────────────────────────────────────────────────

function RequestCard({ request, drivers, vehicles, isAdmin, onUpdate, onDelete }: {
  request: TransportRequest; drivers: Driver[]; vehicles: Vehicle[]; isAdmin: boolean;
  onUpdate: (r: TransportRequest) => void; onDelete: (id: string) => void;
}) {
  const [assignModal, setAssignModal] = useState(false);
  const [editModal,   setEditModal]   = useState(false);
  const [loading,     setLoading]     = useState(false);
  const pColor = PRIORITY_COLOR[request.priority];

  const transition = async (newStatus: TransportStatus, confirmMsg?: string) => {
    if (confirmMsg) {
      const ok = await confirmAction({ title: confirmMsg, confirmLabel: 'Confirmer', danger: newStatus === 'cancelled' });
      if (!ok) return;
    }
    setLoading(true);
    try { onUpdate(await updateRequest(request._id, { status: newStatus })); } finally { setLoading(false); }
  };

  const handleDelete = async () => {
    const ok = await confirmDelete('Supprimer cette demande ?', `${request.origin} → ${request.destination}`);
    if (!ok) return;
    try { await deleteRequest(request._id); onDelete(request._id); } catch {}
  };

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `2px solid ${request.priority === 'urgent' ? '#fecaca' : 'var(--neutral-100)'}`, padding: '14px 16px' }}>
      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
        <div style={{ padding: '4px 10px', borderRadius: 20, background: `${pColor}15`, color: pColor, fontWeight: 800, fontSize: 11.5, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
          {request.priority === 'urgent' && <Icon name="alert" size={11} color={pColor}/>}
          {PRIORITY_LABEL[request.priority]}
        </div>
        <span style={{ fontSize: 11.5, padding: '4px 10px', borderRadius: 20, background: 'var(--neutral-100)', color: 'var(--neutral-600)', fontWeight: 500 }}>
          {TRANSPORT_TYPE_LABEL[request.type]}
        </span>
        <Badge tone={STATUS_TONE[request.status] as never} size="sm">{STATUS_LABEL[request.status]}</Badge>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--neutral-400)', flexShrink: 0 }}>{request.requestNumber}</span>
      </div>

      {/* Itinéraire */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)' }}>
          <Icon name="map-pin" size={13} color="var(--neutral-400)"/>
          {request.origin}
        </div>
        <Icon name="arrow-right" size={16} color="var(--neutral-300)"/>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 700, color: 'var(--primary-700)' }}>
          <Icon name="map-pin" size={13} color="var(--primary-400)"/>
          {request.destination}
        </div>
      </div>

      {/* Meta */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--neutral-500)', marginBottom: 8 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="clock" size={11} color="var(--neutral-400)"/>{fmtDatetime(request.scheduledDate)}</span>
        {request.patient && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="user" size={11} color="var(--neutral-400)"/>{request.patient.user.firstName} {request.patient.user.lastName}</span>
        )}
        {request.driver && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="user-circle" size={11} color="var(--neutral-400)"/>Chauf. {request.driver.firstName} {request.driver.lastName}</span>
        )}
        {request.vehicle && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Icon name="truck" size={11} color="var(--neutral-400)"/>{request.vehicle.name} · {request.vehicle.licensePlate}</span>
        )}
        {request.departureTime && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Départ : {fmtDatetime(request.departureTime)}</span>}
        {request.arrivalTime && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Arrivée : {fmtDatetime(request.arrivalTime)}</span>}
      </div>

      {request.notes && <div style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-50)', borderRadius: 8, padding: '6px 10px', marginBottom: 8, fontStyle: 'italic' }}>{request.notes}</div>}

      {/* Actions */}
      {isAdmin && !['completed','cancelled'].includes(request.status) && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid var(--neutral-100)', paddingTop: 10 }}>
          {['pending','assigned'].includes(request.status) && (
            <Button variant="soft" size="sm" icon="user-circle" onClick={() => setAssignModal(true)}>
              {request.driver ? 'Réassigner' : 'Assigner'}
            </Button>
          )}
          {['pending','assigned'].includes(request.status) && (
            <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditModal(true)}>Modifier</Button>
          )}
          {request.status === 'assigned' && (
            <Button variant="primary" size="sm" icon="truck" loading={loading} onClick={() => transition('in_progress', 'Marquer le transport comme en route ?')}>
              Démarrer
            </Button>
          )}
          {request.status === 'in_progress' && (
            <Button variant="soft" size="sm" icon="check-circle" loading={loading} onClick={() => transition('completed', 'Marquer le transport comme terminé ?')}>
              Terminer
            </Button>
          )}
          {['pending','assigned'].includes(request.status) && (
            <Button variant="danger" size="sm" icon="x" loading={loading} onClick={() => transition('cancelled', 'Annuler cette demande de transport ?')}>
              Annuler
            </Button>
          )}
          {request.status === 'pending' && (
            <Button variant="danger" size="sm" icon="trash" onClick={handleDelete}/>
          )}
        </div>
      )}

      {assignModal && <AssignModal request={request} drivers={drivers} vehicles={vehicles} onClose={() => setAssignModal(false)} onSaved={r => { onUpdate(r); setAssignModal(false); }}/>}
      {editModal && <RequestModal initial={request} patients={[]} onClose={() => setEditModal(false)} onSaved={r => { onUpdate(r); setEditModal(false); }}/>}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Transport() {
  const { user }    = useAuth();
  const isAdmin     = user?.role === 'admin';

  const [requests,    setRequests]    = useState<TransportRequest[]>([]);
  const [vehicles,    setVehicles]    = useState<Vehicle[]>([]);
  const [drivers,     setDrivers]     = useState<Driver[]>([]);
  const [patients,    setPatients]    = useState<PatEntry[]>([]);
  const [stats,       setStats]       = useState<TransportStats | null>(null);
  const [loading,     setLoading]     = useState(true);

  const [tab,         setTab]         = useState<'requests'|'fleet'>('requests');
  const [filterStatus,setFilterStatus]= useState('');
  const [filterPrio,  setFilterPrio]  = useState('');
  const [showModal,   setShowModal]   = useState(false);
  const [showVModal,  setShowVModal]  = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, vRes, dRes, sRes, pRes] = await Promise.all([
        getRequests(), getVehicles(), getDrivers(), getStats(),
        api.get('/patients?limit=500'),
      ]);
      setRequests(rRes.requests);
      setVehicles(vRes.vehicles);
      setDrivers(dRes.drivers);
      setStats(sRes);
      setPatients(pRes.data.patients ?? []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUpdateReq = (r: TransportRequest) => setRequests(prev => prev.map(x => x._id === r._id ? r : x));
  const handleDeleteReq = (id: string)           => setRequests(prev => prev.filter(x => x._id !== id));
  const handleUpdateVeh = (v: Vehicle)           => setVehicles(prev => prev.map(x => x._id === v._id ? v : x));
  const handleDeleteVeh = (id: string)           => setVehicles(prev => prev.filter(x => x._id !== id));

  const filteredRequests = useMemo(() => {
    let list = requests;
    if (filterStatus) list = list.filter(r => r.status   === filterStatus);
    if (filterPrio)   list = list.filter(r => r.priority === filterPrio);
    return list;
  }, [requests, filterStatus, filterPrio]);

  const urgentPending = requests.filter(r => r.priority === 'urgent' && r.status === 'pending').length;

  // Alerte chauffeurs avec permis expiré
  const expiredDrivers = drivers.filter(d => d.driverLicense?.expiryDate && new Date(d.driverLicense.expiryDate) < new Date());
  const soonExpiredDrivers = drivers.filter(d => d.driverLicense?.expiryDate && daysUntil(d.driverLicense.expiryDate) > 0 && daysUntil(d.driverLicense.expiryDate) <= 30);

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Transport</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Gestion de la flotte et des transferts de patients</p>
        </div>
        {isAdmin && (
          <div style={{ display: 'flex', gap: 8 }}>
            {tab === 'fleet' && <Button variant="ghost" icon="truck" onClick={() => setShowVModal(true)}>Ajouter un véhicule</Button>}
            {tab === 'requests' && <Button variant="primary" icon="plus" onClick={() => setShowModal(true)}>Nouvelle demande</Button>}
          </div>
        )}
      </div>

      {/* Alertes */}
      {urgentPending > 0 && (
        <div style={{ margin: '12px 28px 0', padding: '10px 16px', background: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#dc2626', fontWeight: 600, flexShrink: 0 }}>
          <Icon name="alert" size={16} color="#dc2626"/>
          {urgentPending} demande{urgentPending > 1 ? 's' : ''} urgente{urgentPending > 1 ? 's' : ''} en attente d'assignation
        </div>
      )}
      {(expiredDrivers.length > 0 || soonExpiredDrivers.length > 0) && (
        <div style={{ margin: '8px 28px 0', padding: '10px 16px', background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#d97706', fontWeight: 600, flexShrink: 0 }}>
          <Icon name="alert" size={16} color="#d97706"/>
          {expiredDrivers.length > 0 && `${expiredDrivers.length} permis expiré${expiredDrivers.length > 1 ? 's' : ''}. `}
          {soonExpiredDrivers.length > 0 && `${soonExpiredDrivers.length} permis expirant sous 30 jours.`}
          <span style={{ fontWeight: 400, marginLeft: 4 }}>Gérer dans le module Personnel.</span>
        </div>
      )}

      {/* Stats */}
      {stats && (
        <div style={{ padding: '12px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="En attente"       value={stats.pending}           icon="clock"       color="var(--warning-600)"/>
          <StatCard label="En cours"         value={stats.inProgress}        icon="truck"       color="var(--primary-600)"/>
          <StatCard label="Terminées auj."   value={stats.completedToday}    icon="check-circle" color="#16a34a"/>
          <StatCard label="Véhicules dispo." value={`${stats.availableVehicles}/${stats.totalVehicles}`} icon="map" color="var(--neutral-600)" sub={stats.availableVehicles === 0 ? 'Aucun disponible' : undefined}/>
          <StatCard label="Chauffeurs actifs" value={stats.activeDrivers}    icon="user-circle"  color="var(--neutral-600)"/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {([['requests','Demandes','clock'],['fleet','Flotte','truck']] as const).map(([t, l, ic]) => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === t ? 700 : 500, color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name={ic} size={15} color="currentColor"/>
            {l === 'Demandes' ? `Demandes (${requests.length})` : `Flotte (${vehicles.length})`}
          </button>
        ))}
      </div>

      {/* Filtres — onglet demandes */}
      {tab === 'requests' && (
        <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '8px 28px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: 5 }}>
            {[{ v: '', l: 'Toutes' },{ v: 'pending', l: 'En attente' },{ v: 'assigned', l: 'Assignées' },{ v: 'in_progress', l: 'En route' },{ v: 'completed', l: 'Terminées' },{ v: 'cancelled', l: 'Annulées' }].map(f => (
              <button key={f.v} onClick={() => setFilterStatus(f.v)} style={{ padding: '5px 12px', borderRadius: 20, border: `1.5px solid ${filterStatus===f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterStatus===f.v ? 'var(--primary-50)' : 'white', color: filterStatus===f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12, fontWeight: filterStatus===f.v ? 700 : 500, cursor: 'pointer' }}>
                {f.l}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            {[{ v: '', l: 'Toutes priorités' },{ v: 'urgent', l: '🔴 Urgents' },{ v: 'normal', l: '🟡 Normaux' },{ v: 'scheduled', l: '🔵 Planifiés' }].map(f => (
              <button key={f.v} onClick={() => setFilterPrio(f.v)} style={{ padding: '5px 12px', borderRadius: 20, border: `1.5px solid ${filterPrio===f.v ? 'var(--neutral-400)' : 'var(--neutral-200)'}`, background: filterPrio===f.v ? 'var(--neutral-100)' : 'white', color: filterPrio===f.v ? 'var(--neutral-800)' : 'var(--neutral-600)', fontSize: 12, fontWeight: filterPrio===f.v ? 700 : 500, cursor: 'pointer' }}>
                {f.l}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Contenu */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : tab === 'requests' ? (
          filteredRequests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="truck" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucune demande de transport.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filteredRequests.map(r => (
                <RequestCard key={r._id} request={r} drivers={drivers} vehicles={vehicles}
                  isAdmin={isAdmin} onUpdate={handleUpdateReq} onDelete={handleDeleteReq}/>
              ))}
            </div>
          )
        ) : (
          vehicles.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="truck" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucun véhicule enregistré.</p>
              {isAdmin && <Button variant="primary" icon="plus" onClick={() => setShowVModal(true)} style={{ marginTop: 12 }}>Ajouter un véhicule</Button>}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
              {vehicles.map(v => (
                <VehicleCard key={v._id} vehicle={v} isAdmin={isAdmin} onUpdate={handleUpdateVeh} onDelete={handleDeleteVeh}/>
              ))}
            </div>
          )
        )}
      </div>

      {showModal  && <RequestModal patients={patients} onClose={() => setShowModal(false)} onSaved={r => { setRequests(prev => [r, ...prev]); setShowModal(false); }}/>}
      {showVModal && <VehicleModal onClose={() => setShowVModal(false)} onSaved={v => { setVehicles(prev => [...prev, v]); setShowVModal(false); }}/>}
    </div>
  );
}
