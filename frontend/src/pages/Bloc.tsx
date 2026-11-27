import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useDateFormatter } from '../context/SettingsContext';
import {
  getInterventions, createIntervention, updateIntervention, getStats,
  getRooms, createRoom, updateRoom, deleteRoom,
  type BlocIntervention as BlocIT, type InterventionStatus,
  type InterventionPriority, type AnesthesiaType, type BlocStats,
  type OperatingRoom, type ORStatus,
} from '../services/bloc';
import { confirmAction, confirmDelete } from '../lib/confirm';
import { api } from '../services/api';

// ── Constantes ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<InterventionStatus, string> = {
  scheduled: 'Programmée', 'in-progress': 'En cours',
  completed: 'Terminée', cancelled: 'Annulée', postponed: 'Reportée',
};
const STATUS_TONE: Record<InterventionStatus, string> = {
  scheduled: 'primary', 'in-progress': 'warning', completed: 'success', cancelled: 'neutral', postponed: 'info',
};

const PRIORITY_LABEL: Record<InterventionPriority, string> = {
  elective: 'Élective', urgent: 'Urgente', emergency: 'Urgence absolue',
};
const PRIORITY_COLOR: Record<InterventionPriority, string> = {
  elective: '#2563eb', urgent: '#d97706', emergency: '#dc2626',
};

const ANESTHESIA_LABEL: Record<AnesthesiaType, string> = {
  general: 'Générale', local: 'Locale', spinal: 'Rachianesthésie', epidural: 'Péridurale', none: 'Aucune / MAC',
};

const OR_STATUS_LABEL: Record<ORStatus, string> = {
  available: 'Disponible', maintenance: 'En maintenance', reserved: 'Réservée',
};
const OR_STATUS_TONE: Record<ORStatus, string> = {
  available: 'success', maintenance: 'warning', reserved: 'info',
};
const OR_STATUS_COLOR: Record<ORStatus, string> = {
  available: '#16a34a', maintenance: '#d97706', reserved: '#7c3aed',
};

const COMMON_TYPES = [
  'Appendicectomie', 'Cholécystectomie laparoscopique', 'Hernie inguinale (cure)',
  'Césarienne', 'Myomectomie utérine', 'Hystérectomie', 'Curetage utérin',
  'Résection tumorale', 'Ostéosynthèse', 'Amygdalectomie',
  'Pontage coronarien', 'Suture de plaie', 'Biopsie chirurgicale',
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function isSameDay(a: string | Date, b: string): boolean {
  const da = new Date(a);
  return `${da.getFullYear()}-${String(da.getMonth()+1).padStart(2,'0')}-${String(da.getDate()).padStart(2,'0')}` === b;
}
function fmtDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60); const m = min % 60;
  return m ? `${h}h${String(m).padStart(2,'0')}` : `${h}h`;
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

interface SelectOption { value: string; label: string; sub?: string; disabled?: boolean }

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
  const filtered = search
    ? options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()) || (o.sub ?? '').toLowerCase().includes(search.toLowerCase()))
    : options;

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
    setDropStyle({
      position: 'fixed', zIndex: 9999, background: 'white',
      border: '1.5px solid var(--primary-200)', borderRadius: 10,
      boxShadow: '0 8px 24px rgba(0,0,0,0.12)', width: rect.width, left: rect.left,
      ...(dropTop ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom + 2 }),
      maxHeight: 280, overflow: 'hidden', display: 'flex', flexDirection: 'column',
    });
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open, filtered.length]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled}
        onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: `1.5px solid ${open ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: 'white', textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, fontFamily: 'inherit' }}
      >
        {selected
          ? <span>{selected.label}{selected.sub && <span style={{ color: 'var(--neutral-400)', marginLeft: 6, fontSize: 11.5 }}>{selected.sub}</span>}</span>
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
                <button key={o.value} onClick={() => { if (!o.disabled) { onChange(o.value); setOpen(false); } }}
                  style={{ width: '100%', textAlign: 'left', padding: '9px 14px', border: 'none', background: o.value === value ? 'var(--primary-50)' : 'transparent', cursor: o.disabled ? 'not-allowed' : 'pointer', display: 'flex', flexDirection: 'column', gap: 1, opacity: o.disabled ? 0.5 : 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: o.value === value ? 'var(--primary-700)' : 'var(--neutral-800)' }}>{o.label}</span>
                  {o.sub && <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{o.sub}</span>}
                </button>
              ))
            }
          </div>
        </div>
      )}
    </div>
  );
}

// ── Types locaux ──────────────────────────────────────────────────────────────

type DocEntry = { _id: string; specialty: string; user: { firstName: string; lastName: string } };
type PatEntry = { _id: string; patientId: string; user: { firstName: string; lastName: string } };

// ── Modale Salle d'opération ──────────────────────────────────────────────────

function RoomModal({ initial, onClose, onSaved }: {
  initial?: OperatingRoom; onClose: () => void; onSaved: (r: OperatingRoom) => void;
}) {
  const [name, setName]           = useState(initial?.name ?? '');
  const [specialty, setSpecialty] = useState(initial?.specialty ?? '');
  const [floor, setFloor]         = useState(initial?.floor ?? '');
  const [equipment, setEquipment] = useState(initial?.equipment ?? '');
  const [notes, setNotes]         = useState(initial?.notes ?? '');
  const [status, setStatus]       = useState<ORStatus>(initial?.status ?? 'available');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  const submit = async () => {
    if (!name.trim()) { setError('Le nom est requis.'); return; }
    setLoading(true); setError('');
    try {
      const payload = { name: name.trim(), specialty: specialty||undefined, floor: floor||undefined, equipment: equipment||undefined, notes: notes||undefined, status };
      const saved = initial
        ? await updateRoom(initial._id, payload)
        : await createRoom(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 520, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '18px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier la salle' : 'Ajouter une salle d\'opération'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Nom *</label>
            <input value={name} onChange={e => setName(e.target.value)} style={inp} placeholder="Ex : Salle 1 — Chirurgie générale"/>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Spécialité</label>
              <input value={specialty} onChange={e => setSpecialty(e.target.value)} style={inp} placeholder="Ex : Chirurgie générale"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Étage / Bâtiment</label>
              <input value={floor} onChange={e => setFloor(e.target.value)} style={inp} placeholder="Ex : RDC, 1er étage"/>
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Statut</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['available','maintenance','reserved'] as ORStatus[]).map(s => (
                <button key={s} onClick={() => setStatus(s)} style={{ flex: 1, padding: '8px 4px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${status===s ? OR_STATUS_COLOR[s] : 'var(--neutral-200)'}`, background: status===s ? `${OR_STATUS_COLOR[s]}12` : 'white', color: status===s ? OR_STATUS_COLOR[s] : 'var(--neutral-500)', fontWeight: status===s ? 700 : 500, fontSize: 12, fontFamily: 'inherit' }}>
                  {OR_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Équipement disponible</label>
            <textarea value={equipment} onChange={e => setEquipment(e.target.value)} rows={2} style={{ ...inp, resize: 'vertical' }} placeholder="Table d'opération, bistouri électrique, scialytique…"/>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 4 }}>Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} style={{ ...inp, resize: 'vertical' }} placeholder="Informations complémentaires, consignes particulières…"/>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!name.trim()}>
            {initial ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte salle ───────────────────────────────────────────────────────────────

function OperatingRoomCard({ room, isAdmin, onUpdate, onDelete, currentIntervention }: {
  room: OperatingRoom; isAdmin: boolean;
  onUpdate: (r: OperatingRoom) => void;
  onDelete: (id: string) => void;
  currentIntervention?: string;
}) {
  const [editModal, setEditModal] = useState(false);
  const [deleting, setDeleting]   = useState(false);
  const isOccupied = !!currentIntervention;
  const displayStatus = isOccupied ? 'Occupée' : OR_STATUS_LABEL[room.status];
  const displayColor  = isOccupied ? '#dc2626' : OR_STATUS_COLOR[room.status];
  const displayTone   = isOccupied ? 'danger' : OR_STATUS_TONE[room.status];

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${isOccupied ? '#fca5a5' : room.status === 'maintenance' ? '#fde68a' : 'var(--neutral-100)'}`, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: 'var(--primary-700)', background: 'var(--primary-50)', padding: '2px 8px', borderRadius: 6 }}>{room.code}</span>
            <Badge tone={displayTone as never} size="sm">{displayStatus}</Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{room.name}</div>
          {room.specialty && <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>{room.specialty}</div>}
          {room.floor && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 1 }}>{room.floor}</div>}
        </div>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: `${displayColor}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="scissors" size={18} color={displayColor}/>
        </div>
      </div>

      {/* Intervention en cours */}
      {isOccupied && (
        <div style={{ padding: '8px 10px', background: '#fef2f2', borderRadius: 8, border: '1px solid #fca5a5' }}>
          <div style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 700, textTransform: 'uppercase', marginBottom: 2 }}>En cours</div>
          <div style={{ fontSize: 12.5, color: 'var(--neutral-800)', fontWeight: 600 }}>{currentIntervention}</div>
        </div>
      )}

      {/* Maintenance note */}
      {room.status === 'maintenance' && room.notes && (
        <div style={{ padding: '7px 10px', background: '#fefce8', borderRadius: 8, fontSize: 12, color: '#92400e' }}>
          {room.notes}
        </div>
      )}

      {/* Équipement */}
      {room.equipment && (
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', lineHeight: 1.5 }}>
          <span style={{ fontWeight: 600, color: 'var(--neutral-600)' }}>Équipement : </span>
          {room.equipment}
        </div>
      )}

      {/* Actions admin */}
      {isAdmin && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
          {room.status !== 'available' && (
            <Button variant="soft" size="sm" icon="check-circle"
              onClick={async () => onUpdate(await updateRoom(room._id, { status: 'available' }))}>
              Marquer comme disponible
            </Button>
          )}
          {room.status === 'available' && !isOccupied && (
            <Button variant="ghost" size="sm" icon="alert"
              onClick={async () => onUpdate(await updateRoom(room._id, { status: 'maintenance' }))}>
              Mettre en maintenance
            </Button>
          )}
          <div style={{ display: 'flex', gap: 6 }}>
          <Button variant="secondary" size="sm" icon="edit" onClick={() => setEditModal(true)} style={{ flex: 1 }}>Modifier</Button>
          <Button variant="danger" size="sm" icon="trash" loading={deleting}
            onClick={async () => {
              const ok = await confirmDelete(`Supprimer "${room.name}" ?`, 'Cette salle sera définitivement supprimée. Les interventions terminées ou annulées ne seront pas affectées.');
              if (!ok) return;
              setDeleting(true);
              try { await deleteRoom(room._id); onDelete(room._id); }
              catch { setDeleting(false); }
            }}>
            Supprimer
          </Button>
          </div>
        </div>
      )}

      {editModal && <RoomModal initial={room} onClose={() => setEditModal(false)} onSaved={r => { onUpdate(r); setEditModal(false); }}/>}
    </div>
  );
}

// ── Modale Planification ──────────────────────────────────────────────────────

function PlanModal({ initial, doctors, patients, rooms, occupiedRoomIds, onClose, onSaved }: {
  initial?: BlocIT; doctors: DocEntry[]; patients: PatEntry[];
  rooms: OperatingRoom[]; occupiedRoomIds: Set<string>;
  onClose: () => void; onSaved: (i: BlocIT) => void;
}) {
  const [patientId, setPatientId]   = useState(initial?.patient._id ?? '');
  const [surgeonId, setSurgeonId]   = useState(initial?.surgeon._id ?? '');
  const [anesId, setAnesId]         = useState(initial?.anesthesiologist?._id ?? '');
  const [type, setType]             = useState(initial?.interventionType ?? '');
  const [roomId, setRoomId]         = useState(initial?.room._id ?? '');
  const [scheduledAt, setScheduledAt] = useState(
    initial ? new Date(initial.scheduledAt).toISOString().slice(0, 16) : ''
  );
  const [duration, setDuration]     = useState(initial?.estimatedDuration?.toString() ?? '60');
  const [priority, setPriority]     = useState<InterventionPriority>(initial?.priority ?? 'elective');
  const [anesType, setAnesType]     = useState<AnesthesiaType>(initial?.anesthesiaType ?? 'general');
  const [preOpNotes, setPreOpNotes] = useState(initial?.preOpNotes ?? '');
  const [fee, setFee]               = useState(String(initial?.fee ?? ''));
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  const patOpts = patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: p.patientId }));
  const docOpts = doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }));
  const roomOpts: SelectOption[] = rooms.map(r => ({
    value: r._id,
    label: r.name,
    sub: r.status === 'maintenance' ? '⚠ En maintenance'
      : occupiedRoomIds.has(r._id) ? '🔴 Occupée maintenant'
      : r.specialty,
  }));

  const selectedRoom = rooms.find(r => r._id === roomId);
  const roomWarning  = roomId && occupiedRoomIds.has(roomId) ? 'Cette salle est actuellement occupée par une intervention en cours.'
    : roomId && selectedRoom?.status === 'maintenance' ? 'Cette salle est en maintenance.'
    : null;

  const submit = async () => {
    if (!patientId || !surgeonId || !type.trim() || !roomId || !scheduledAt) {
      setError('Patient, chirurgien, type d\'intervention, salle et date sont requis.'); return;
    }
    setLoading(true); setError('');
    try {
      const payload = {
        patient: patientId, surgeon: surgeonId,
        anesthesiologist: anesId || undefined,
        interventionType: type.trim(), room: roomId, scheduledAt,
        estimatedDuration: Number(duration) || 60,
        priority, anesthesiaType: anesType,
        preOpNotes: preOpNotes.trim() || undefined,
        fee: Number(fee) || 0,
      };
      const saved = initial
        ? await updateIntervention(initial._id, payload)
        : await createIntervention(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 620, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 26px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier l\'intervention' : 'Planifier une intervention'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Priorité *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['elective','urgent','emergency'] as InterventionPriority[]).map(p => (
                <button key={p} onClick={() => setPriority(p)} style={{ flex: 1, padding: '8px 6px', borderRadius: 8, cursor: 'pointer', border: `2px solid ${priority===p ? PRIORITY_COLOR[p] : 'var(--neutral-200)'}`, background: priority===p ? `${PRIORITY_COLOR[p]}12` : 'white', color: priority===p ? PRIORITY_COLOR[p] : 'var(--neutral-500)', fontWeight: priority===p ? 700 : 500, fontSize: 12, fontFamily: 'inherit' }}>
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Patient *</label>
              <SearchableSelect options={patOpts} value={patientId} onChange={setPatientId} placeholder="Sélectionner un patient"/>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Chirurgien *</label>
              <SearchableSelect options={docOpts} value={surgeonId} onChange={setSurgeonId} placeholder="Sélectionner"/>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Anesthésiste <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></label>
              <SearchableSelect options={[{ value: '', label: '— Aucun —' }, ...docOpts]} value={anesId} onChange={setAnesId}/>
            </div>

            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Type d'intervention *</label>
              <input list="bloc-types-list" value={type} onChange={e => setType(e.target.value)} style={inp} placeholder="Ex : Appendicectomie"/>
              <datalist id="bloc-types-list">{COMMON_TYPES.map(t => <option key={t} value={t}/>)}</datalist>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Salle d'opération *</label>
              <SearchableSelect options={roomOpts} value={roomId} onChange={setRoomId} placeholder="Sélectionner une salle"/>
              {roomWarning && (
                <div style={{ marginTop: 5, padding: '6px 10px', background: '#fefce8', borderRadius: 7, border: '1px solid #fde68a', fontSize: 12, color: '#92400e', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Icon name="alert" size={12} color="#d97706"/>
                  {roomWarning}
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date et heure *</label>
              <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} style={inp}/>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Durée estimée *</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="number" value={duration} onChange={e => setDuration(e.target.value)} style={{ ...inp, width: 80 }} min={5} step={5}/>
                <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>min</span>
                <div style={{ display: 'flex', gap: 4, marginLeft: 4 }}>
                  {[30,60,90,120].map(d => (
                    <button key={d} onClick={() => setDuration(String(d))} style={{ padding: '5px 8px', borderRadius: 6, border: `1.5px solid ${duration===String(d) ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: duration===String(d) ? 'var(--primary-50)' : 'white', color: duration===String(d) ? 'var(--primary-700)' : 'var(--neutral-500)', fontSize: 11, cursor: 'pointer', fontWeight: duration===String(d) ? 700 : 400 }}>
                      {d < 60 ? `${d}m` : `${d/60}h`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Honoraires — utilisés pour facturer l'acte une fois l'intervention terminée */}
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Honoraires de l'acte</label>
              <input type="number" value={fee} onChange={e => setFee(e.target.value)} style={inp} min={0} placeholder="Ex : 250000"/>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>
                Montant facturé au patient. Laisser vide ou à 0 si l'acte n'est pas facturé.
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Type d'anesthésie</label>
              <select value={anesType} onChange={e => setAnesType(e.target.value as AnesthesiaType)} style={{ ...inp, background: 'white' }}>
                {(Object.keys(ANESTHESIA_LABEL) as AnesthesiaType[]).map(t => <option key={t} value={t}>{ANESTHESIA_LABEL[t]}</option>)}
              </select>
            </div>

            <div style={{ gridColumn: '1/-1' }}>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes pré-opératoires</label>
              <textarea value={preOpNotes} onChange={e => setPreOpNotes(e.target.value)} rows={3} style={{ ...inp, resize: 'vertical' }} placeholder="Bilan préop, antécédents pertinents, allergies…"/>
            </div>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>

        <div style={{ padding: '14px 26px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!patientId || !surgeonId || !type.trim() || !roomId || !scheduledAt}>
            {initial ? 'Enregistrer' : 'Planifier'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Clôture ────────────────────────────────────────────────────────────

function CompleteModal({ intervention, onClose, onDone }: {
  intervention: BlocIT; onClose: () => void; onDone: (i: BlocIT) => void;
}) {
  const [postOpNotes, setPostOpNotes] = useState('');
  const [complications, setComplications] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  const submit = async () => {
    if (!postOpNotes.trim()) { setError('Les notes post-opératoires sont requises.'); return; }
    setLoading(true); setError('');
    try {
      const updated = await updateIntervention(intervention._id, {
        status: 'completed',
        postOpNotes: postOpNotes.trim(),
        complications: complications.trim() || undefined,
      });
      onDone(updated); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 500, boxShadow: '0 20px 50px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Clôturer l'intervention</h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-600)' }}>
            <strong>{intervention.interventionType}</strong> — {intervention.patient.user.firstName} {intervention.patient.user.lastName}
          </p>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes post-opératoires *</label>
            <textarea value={postOpNotes} onChange={e => setPostOpNotes(e.target.value)} rows={4} autoFocus style={{ ...inp, resize: 'vertical' }} placeholder="Déroulement, gestes effectués, état du patient en sortie de bloc…"/>
          </div>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Complications <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(si applicable)</span></label>
            <input value={complications} onChange={e => setComplications(e.target.value)} style={inp} placeholder="Ex : Saignement per-opératoire, conversion laparotomie…"/>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 22px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>Clôturer</Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte intervention ────────────────────────────────────────────────────────

function InterventionCard({ intervention, isAdmin, onUpdate, onEdit }: {
  intervention: BlocIT; isAdmin: boolean;
  onUpdate: (i: BlocIT) => void; onEdit: (i: BlocIT) => void;
}) {
  const { fmtTime } = useDateFormatter();
  const [expanded, setExpanded]       = useState(false);
  const [completeModal, setCompleteModal] = useState(false);
  const [updating, setUpdating]       = useState(false);

  const pc     = PRIORITY_COLOR[intervention.priority];
  const active = intervention.status === 'scheduled' || intervention.status === 'in-progress';

  const doUpdate = async (body: Parameters<typeof updateIntervention>[1]) => {
    setUpdating(true);
    try { onUpdate(await updateIntervention(intervention._id, body)); }
    finally { setUpdating(false); }
  };

  const handleStart = async () => {
    const ok = await confirmAction({ title: 'Démarrer l\'intervention ?', confirmLabel: 'Démarrer', danger: false });
    if (ok) doUpdate({ status: 'in-progress' });
  };
  const handleCancel = async () => {
    const ok = await confirmAction({ title: 'Annuler cette intervention ?', text: 'Cette action ne peut pas être annulée.', confirmLabel: 'Annuler l\'intervention', danger: true });
    if (ok) doUpdate({ status: 'cancelled' });
  };
  const handlePostpone = async () => {
    const ok = await confirmAction({ title: 'Reporter cette intervention ?', confirmLabel: 'Reporter', danger: false });
    if (ok) doUpdate({ status: 'postponed' });
  };

  const borderColor = intervention.priority === 'emergency' ? '#fca5a5'
    : intervention.status === 'in-progress' ? '#fde68a'
    : 'var(--neutral-100)';

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${borderColor}`, overflow: 'hidden', marginBottom: 8 }}>
      <div style={{ height: 3, background: pc, opacity: active ? 1 : 0.25 }}/>
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: intervention.status === 'in-progress' ? '#fffbeb' : 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ minWidth: 58, textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: pc, lineHeight: 1 }}>{fmtTime(intervention.scheduledAt)}</div>
          <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', marginTop: 2 }}>{fmtDuration(intervention.estimatedDuration)}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 3 }}>
            <Badge tone={STATUS_TONE[intervention.status] as never} size="sm">{STATUS_LABEL[intervention.status]}</Badge>
            {intervention.priority !== 'elective' && (
              <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 5, background: `${pc}14`, color: pc, fontWeight: 700 }}>{PRIORITY_LABEL[intervention.priority]}</span>
            )}
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{intervention.interventionType}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--neutral-600)', fontWeight: 600 }}>{intervention.patient.user.firstName} {intervention.patient.user.lastName}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{intervention.room.name}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Dr. {intervention.surgeon.user.firstName} {intervention.surgeon.user.lastName}</span>
          </div>
        </div>
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color="var(--neutral-400)"/>
      </button>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
            {[
              { label: 'Chirurgien', value: `Dr. ${intervention.surgeon.user.firstName} ${intervention.surgeon.user.lastName}${intervention.surgeon.specialty ? ` (${intervention.surgeon.specialty})` : ''}` },
              { label: 'Anesthésiste', value: intervention.anesthesiologist ? `Dr. ${intervention.anesthesiologist.user.firstName} ${intervention.anesthesiologist.user.lastName}` : '—' },
              { label: 'Anesthésie', value: ANESTHESIA_LABEL[intervention.anesthesiaType] },
              { label: 'Salle', value: `${intervention.room.name} (${intervention.room.code})` },
              { label: 'Durée estimée', value: fmtDuration(intervention.estimatedDuration) },
              { label: 'N° intervention', value: intervention.interventionNumber },
              ...(intervention.actualStartAt ? [{ label: 'Début réel', value: fmtTime(intervention.actualStartAt) }] : []),
              ...(intervention.actualEndAt   ? [{ label: 'Fin réelle', value: fmtTime(intervention.actualEndAt) }] : []),
            ].map(f => (
              <div key={f.label} style={{ padding: '8px 10px', background: 'var(--neutral-50)', borderRadius: 8 }}>
                <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>{f.label}</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-800)' }}>{f.value}</div>
              </div>
            ))}
          </div>
          {intervention.preOpNotes && (
            <div style={{ padding: '8px 10px', background: 'var(--primary-50)', borderRadius: 8 }}>
              <div style={{ fontSize: 10.5, color: 'var(--primary-600)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>Notes pré-opératoires</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)', lineHeight: 1.55 }}>{intervention.preOpNotes}</p>
            </div>
          )}
          {intervention.postOpNotes && (
            <div style={{ padding: '8px 10px', background: 'var(--success-50)', borderRadius: 8 }}>
              <div style={{ fontSize: 10.5, color: 'var(--success-700)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>Notes post-opératoires</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)', lineHeight: 1.55 }}>{intervention.postOpNotes}</p>
            </div>
          )}
          {intervention.complications && (
            <div style={{ padding: '8px 10px', background: '#fef2f2', borderRadius: 8, border: '1px solid #fca5a5' }}>
              <div style={{ fontSize: 10.5, color: '#dc2626', fontWeight: 700, textTransform: 'uppercase', marginBottom: 3 }}>Complications</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--neutral-700)', lineHeight: 1.55 }}>{intervention.complications}</p>
            </div>
          )}
          {isAdmin && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {intervention.status === 'scheduled' && (
                <>
                  <Button variant="ghost"   size="sm" icon="edit"         onClick={() => onEdit(intervention)}>Modifier</Button>
                  <Button variant="ghost"   size="sm" icon="clock"        loading={updating} onClick={handlePostpone}>Reporter</Button>
                  <Button variant="danger"  size="sm" icon="x"            loading={updating} onClick={handleCancel}>Annuler</Button>
                  <Button variant="primary" size="sm" icon="play"         loading={updating} onClick={handleStart}>Démarrer</Button>
                </>
              )}
              {intervention.status === 'in-progress' && (
                <>
                  <Button variant="danger"  size="sm" icon="x"            loading={updating} onClick={handleCancel}>Annuler</Button>
                  <Button variant="primary" size="sm" icon="check-circle"  onClick={() => setCompleteModal(true)}>Terminer</Button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {completeModal && (
        <CompleteModal
          intervention={intervention}
          onClose={() => setCompleteModal(false)}
          onDone={updated => { onUpdate(updated); setCompleteModal(false); }}
        />
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Bloc() {
  const { user } = useAuth();
  const { fmtDate, fmtDate: fmtShortDate } = useDateFormatter();
  const isAdmin  = user?.role === 'admin' || user?.role === 'staff';

  const [interventions, setInterventions] = useState<BlocIT[]>([]);
  const [operatingRooms, setOperatingRooms] = useState<OperatingRoom[]>([]);
  const [stats, setStats]                   = useState<BlocStats | null>(null);
  const [loading, setLoading]               = useState(true);
  const [tab, setTab]                       = useState<'programme' | 'history' | 'salles'>('programme');
  const [selectedDate, setSelectedDate]     = useState(toDateKey(new Date()));
  const [filterRoom, setFilterRoom]         = useState('');
  const [showPlan, setShowPlan]             = useState(false);
  const [editing, setEditing]               = useState<BlocIT | null>(null);
  const [showAddRoom, setShowAddRoom]       = useState(false);
  const [doctors, setDoctors]               = useState<DocEntry[]>([]);
  const [patients, setPatients]             = useState<PatEntry[]>([]);

  const today = toDateKey(new Date());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, s, rms] = await Promise.all([getInterventions(), getStats(), getRooms()]);
      setInterventions(res.interventions);
      setStats(s);
      setOperatingRooms(rms.rooms);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    api.get('/doctors').then((r: { data: { doctors?: DocEntry[] } })  => setDoctors(r.data.doctors ?? [])).catch(() => {});
    api.get('/patients').then((r: { data: { patients?: PatEntry[] } }) => setPatients(r.data.patients ?? [])).catch(() => {});
  }, [load]);

  const handleUpdate = (updated: BlocIT) =>
    setInterventions(prev => prev.map(i => i._id === updated._id ? updated : i));
  const handleRoomUpdate = (updated: OperatingRoom) =>
    setOperatingRooms(prev => prev.map(r => r._id === updated._id ? updated : r));

  const navigateDate = (d: number) => {
    const base = new Date(selectedDate + 'T12:00:00');
    base.setDate(base.getDate() + d);
    setSelectedDate(toDateKey(base));
  };

  const occupiedRoomIds = useMemo(() => new Set(
    interventions.filter(i => i.status === 'in-progress').map(i => i.room._id)
  ), [interventions]);

  const occupiedRoomInfo = useMemo(() => {
    const map: Record<string, string> = {};
    interventions
      .filter(i => i.status === 'in-progress')
      .forEach(i => { map[i.room._id] = `${i.interventionType} — ${i.patient.user.firstName} ${i.patient.user.lastName}`; });
    return map;
  }, [interventions]);

  const filteredProgramme = useMemo(() => {
    let list = interventions.filter(i => ['scheduled','in-progress'].includes(i.status));
    list = list.filter(i => isSameDay(i.scheduledAt, selectedDate));
    if (filterRoom) list = list.filter(i => i.room._id === filterRoom);
    return list.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
  }, [interventions, selectedDate, filterRoom]);

  const historyGrouped = useMemo(() => {
    let list = interventions.filter(i => ['completed','cancelled','postponed'].includes(i.status));
    if (filterRoom) list = list.filter(i => i.room._id === filterRoom);
    list.sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
    const groups: Record<string, BlocIT[]> = {};
    list.forEach(i => {
      const k = toDateKey(new Date(i.scheduledAt));
      if (!groups[k]) groups[k] = [];
      groups[k].push(i);
    });
    return Object.entries(groups);
  }, [interventions, filterRoom]);

  const pendingEmergencies = interventions.filter(i => i.priority === 'emergency' && ['scheduled','in-progress'].includes(i.status)).length;
  const closePlanModal = () => { setShowPlan(false); setEditing(null); };
  const onSaved = (i: BlocIT) => {
    if (editing) handleUpdate(i);
    else setInterventions(prev => [i, ...prev]);
    closePlanModal();
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Bloc opératoire</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Programme des interventions chirurgicales</p>
        </div>
        {isAdmin && (
          <div style={{ display: 'flex', gap: 8 }}>
            {tab === 'salles' && <Button variant="secondary" icon="plus" onClick={() => setShowAddRoom(true)}>Ajouter une salle</Button>}
            <Button variant="primary" icon="plus" onClick={() => setShowPlan(true)}>Planifier une intervention</Button>
          </div>
        )}
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Aujourd'hui"       value={stats.todayTotal}     icon="calendar"     color="var(--primary-600)"/>
          <StatCard label="En cours"          value={stats.inProgress}     icon="activity"     color="var(--warning-600)"/>
          <StatCard label="Programmées"       value={stats.scheduled}      icon="clock"        color="var(--info-600)"/>
          <StatCard label="Terminées ce mois" value={stats.completedMonth} icon="check-circle" color="var(--success-600)"/>
          {stats.emergency > 0 && <StatCard label="Urgences absolues" value={stats.emergency} icon="alert" color="#dc2626" sub="En attente"/>}
        </div>
      )}

      {pendingEmergencies > 0 && (
        <div style={{ margin: '10px 28px 0', padding: '10px 14px', background: '#fef2f2', borderRadius: 10, border: '1px solid #fca5a5', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
          <Icon name="alert" size={15} color="#dc2626"/>
          <span style={{ fontSize: 13, color: '#991b1b', fontWeight: 600 }}>
            {pendingEmergencies} urgence{pendingEmergencies > 1 ? 's absolues' : ' absolue'} en attente d'intervention
          </span>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {(['programme','history','salles'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
            fontSize: 14, fontWeight: tab === t ? 700 : 500,
            color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
          }}>
            {t === 'programme' ? 'Programme' : t === 'history' ? 'Historique' : `Salles (${operatingRooms.length})`}
          </button>
        ))}
      </div>

      {/* Filtres (Programme + Historique) */}
      {tab !== 'salles' && (
        <div style={{ padding: '12px 28px 0', display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0, flexWrap: 'wrap' }}>
          {tab === 'programme' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '5px 10px' }}>
              <button onClick={() => navigateDate(-1)} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px 4px', display: 'flex', alignItems: 'center' }}>
                <Icon name="chevron-left" size={16} color="var(--neutral-500)"/>
              </button>
              <input type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)}
                style={{ border: 'none', outline: 'none', fontSize: 13, fontWeight: 600, color: 'var(--neutral-800)', fontFamily: 'inherit', cursor: 'pointer', background: 'transparent' }}/>
              {selectedDate !== today && (
                <button onClick={() => setSelectedDate(today)} style={{ border: '1.5px solid var(--primary-200)', background: 'var(--primary-50)', color: 'var(--primary-700)', borderRadius: 6, padding: '3px 8px', fontSize: 11, cursor: 'pointer', fontWeight: 700 }}>Aujourd'hui</button>
              )}
              <button onClick={() => navigateDate(1)} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px 4px', display: 'flex', alignItems: 'center' }}>
                <Icon name="chevron-right" size={16} color="var(--neutral-500)"/>
              </button>
            </div>
          )}
          {operatingRooms.length > 1 && (
            <select value={filterRoom} onChange={e => setFilterRoom(e.target.value)} style={{ padding: '8px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
              <option value="">Toutes les salles</option>
              {operatingRooms.map(r => <option key={r._id} value={r._id}>{r.name}</option>)}
            </select>
          )}
        </div>
      )}

      {/* Liste */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : tab === 'programme' ? (
          filteredProgramme.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="calendar" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucune intervention programmée le {fmtShortDate(new Date(selectedDate + 'T12:00:00'))}.</p>
            </div>
          ) : filteredProgramme.map(i => (
            <InterventionCard key={i._id} intervention={i} isAdmin={isAdmin} onUpdate={handleUpdate} onEdit={setEditing}/>
          ))
        ) : tab === 'history' ? (
          historyGrouped.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="activity" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucun historique disponible.</p>
            </div>
          ) : historyGrouped.map(([dateKey, items]) => (
            <div key={dateKey} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8, paddingBottom: 6, borderBottom: '1px solid var(--neutral-100)' }}>
                {fmtDate(new Date(dateKey + 'T12:00:00'))}
              </div>
              {items.map(i => <InterventionCard key={i._id} intervention={i} isAdmin={isAdmin} onUpdate={handleUpdate} onEdit={setEditing}/>)}
            </div>
          ))
        ) : (
          /* Onglet Salles */
          operatingRooms.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="scissors" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucune salle d'opération configurée.</p>
              {isAdmin && <Button variant="primary" size="sm" icon="plus" onClick={() => setShowAddRoom(true)} style={{ marginTop: 14 }}>Ajouter une salle</Button>}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
              {operatingRooms.map(r => (
                <OperatingRoomCard
                  key={r._id}
                  room={r}
                  isAdmin={isAdmin}
                  onUpdate={handleRoomUpdate}
                  onDelete={id => setOperatingRooms(prev => prev.filter(r => r._id !== id))}
                  currentIntervention={occupiedRoomInfo[r._id]}
                />
              ))}
            </div>
          )
        )}
      </div>

      {(showPlan || editing) && (
        <PlanModal
          initial={editing ?? undefined}
          doctors={doctors}
          patients={patients}
          rooms={operatingRooms}
          occupiedRoomIds={occupiedRoomIds}
          onClose={closePlanModal}
          onSaved={onSaved}
        />
      )}

      {showAddRoom && (
        <RoomModal
          onClose={() => setShowAddRoom(false)}
          onSaved={r => { setOperatingRooms(prev => [...prev, r]); setShowAddRoom(false); }}
        />
      )}
    </div>
  );
}
