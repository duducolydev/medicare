import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Topbar from '../components/layout/Topbar';
import { Button, Icon, Avatar, Badge } from '../components/ui';

// ── Types ─────────────────────────────────────────────────────────────────────

type ShiftType = 'garde' | 'consultation' | 'astreinte' | 'repos';

interface Department { _id: string; name: string; code: string; icon: string; }
interface StaffMember {
  _id: string; firstName: string; lastName: string;
  avatar?: string; role: 'doctor' | 'staff';
  specialty?: string; department?: Department;
}
interface Shift {
  _id: string;
  staff:      { _id: string; firstName: string; lastName: string; avatar?: string };
  department?: Department;
  date:        string;
  startTime:   string;
  endTime:     string;
  type:        ShiftType;
  notes?:      string;
}

// ── Config visuell ────────────────────────────────────────────────────────────

const SHIFT_CFG: Record<ShiftType, { label: string; color: string; bg: string; border: string; dot: string }> = {
  garde:        { label: 'Garde',        color: 'var(--danger-700)',   bg: 'var(--danger-50)',   border: 'var(--danger-200)',   dot: 'var(--danger-500)'   },
  consultation: { label: 'Consultation', color: 'var(--primary-700)',  bg: 'var(--primary-50)',  border: 'var(--primary-200)',  dot: 'var(--primary-500)'  },
  astreinte:    { label: 'Astreinte',    color: 'var(--warning-700)',  bg: 'var(--warning-50)',  border: 'var(--warning-200)',  dot: 'var(--warning-500)'  },
  repos:        { label: 'Repos',        color: 'var(--neutral-500)',  bg: 'var(--neutral-100)', border: 'var(--neutral-200)',  dot: 'var(--neutral-400)'  },
};

// ── Helpers semaine ───────────────────────────────────────────────────────────

function getMondayOf(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function toISO(d: Date): string { return d.toISOString().slice(0, 10); }

const FR_DAYS  = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const FR_MONTH = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];

function fmtDay(d: Date): string {
  return `${FR_DAYS[d.getDay() === 0 ? 6 : d.getDay() - 1]} ${d.getDate()}`;
}

function fmtWeekLabel(monday: Date): string {
  const sunday = addDays(monday, 6);
  if (monday.getMonth() === sunday.getMonth())
    return `${monday.getDate()} – ${sunday.getDate()} ${FR_MONTH[monday.getMonth()]} ${monday.getFullYear()}`;
  return `${monday.getDate()} ${FR_MONTH[monday.getMonth()]} – ${sunday.getDate()} ${FR_MONTH[sunday.getMonth()]} ${sunday.getFullYear()}`;
}

function isToday(d: Date): boolean {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return d.getTime() === t.getTime();
}

function hasConflict(shifts: Shift[]): boolean {
  const active = shifts.filter(s => s.type !== 'repos');
  for (let i = 0; i < active.length; i++)
    for (let j = i + 1; j < active.length; j++)
      if (active[i].startTime < active[j].endTime && active[j].startTime < active[i].endTime)
        return true;
  return false;
}

// ── Composant : badge de garde dans une cellule ───────────────────────────────

const ShiftChip: React.FC<{ shift: Shift; onClick: () => void }> = ({ shift, onClick }) => {
  const cfg = SHIFT_CFG[shift.type];
  return (
    <div
      onClick={e => { e.stopPropagation(); onClick(); }}
      title={shift.notes ?? cfg.label}
      style={{
        background: cfg.bg, border: `1px solid ${cfg.border}`, borderRadius: 6,
        padding: '3px 8px', marginBottom: 3, cursor: 'pointer',
        transition: 'filter 0.1s',
      }}
      onMouseEnter={e => (e.currentTarget.style.filter = 'brightness(0.94)')}
      onMouseLeave={e => (e.currentTarget.style.filter = '')}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <div style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.dot, flexShrink: 0 }}/>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: cfg.color, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
          {cfg.label}
        </span>
      </div>
      {shift.type !== 'repos' && (
        <div style={{ fontSize: 10, color: cfg.color, fontFamily: 'var(--font-mono)', marginTop: 1 }}>
          {shift.startTime}–{shift.endTime}
        </div>
      )}
    </div>
  );
};

// ── Composant : modal création / édition ──────────────────────────────────────

interface ModalState {
  mode:       'create' | 'edit';
  shift?:     Shift;
  preStaff?:  StaffMember;
  preDate?:   string;
}

interface ShiftFormProps {
  state:       ModalState;
  allStaff:    StaffMember[];
  departments: Department[];
  canPickStaff: boolean;
  onClose:     () => void;
  onSaved:     () => void;
}

const ShiftModal: React.FC<ShiftFormProps> = ({ state, allStaff, departments, canPickStaff, onClose, onSaved }) => {
  const s = state.shift;

  const [staffId,   setStaffId]   = useState(s?.staff._id  ?? state.preStaff?._id ?? '');
  const [date,      setDate]      = useState(s?.date?.slice(0,10) ?? state.preDate ?? toISO(new Date()));
  const [type,      setType]      = useState<ShiftType>(s?.type ?? 'garde');
  const [startTime, setStartTime] = useState(s?.startTime ?? '08:00');
  const [endTime,   setEndTime]   = useState(s?.endTime   ?? '20:00');
  const [deptId,    setDeptId]    = useState(s?.department?._id ?? '');
  const [notes,     setNotes]     = useState(s?.notes ?? '');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  const isRepos = type === 'repos';

  const selectedMember = allStaff.find(m => m._id === staffId);

  const save = async () => {
    if (!staffId) { setError('Sélectionnez un membre du personnel.'); return; }
    if (!isRepos && startTime >= endTime) { setError('L\'heure de fin doit être après l\'heure de début.'); return; }
    setError(''); setLoading(true);
    try {
      const body = {
        staffId, staffRole: selectedMember?.role ?? 'staff',
        date, type,
        startTime: isRepos ? '00:00' : startTime,
        endTime:   isRepos ? '23:59' : endTime,
        departmentId: deptId || undefined,
        notes: notes.trim() || undefined,
      };
      if (state.mode === 'edit' && s) {
        await api.patch(`/planning/shifts/${s._id}`, body);
      } else {
        await api.post('/planning/shifts', body);
      }
      onSaved();
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.message;
      setError(msg ?? 'Erreur lors de l\'enregistrement.');
    } finally { setLoading(false); }
  };

  const del = async () => {
    if (!s) return;
    setLoading(true);
    try {
      await api.delete(`/planning/shifts/${s._id}`);
      onSaved();
    } catch { setError('Erreur lors de la suppression.'); setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={onClose}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 480, padding: 28, boxShadow: 'var(--shadow-xl)' }} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--neutral-900)', letterSpacing: '-0.02em' }}>
              {state.mode === 'create' ? 'Ajouter une garde' : 'Modifier la garde'}
            </h3>
            {state.preDate && <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>{new Date(state.preDate + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 4 }}>
            <Icon name="x" size={20}/>
          </button>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--danger-700)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <Icon name="alert" size={15} color="var(--danger-600)"/>{error}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Personnel */}
          {canPickStaff ? (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Personnel</span>
              <select value={staffId} onChange={e => setStaffId(e.target.value)} style={{ height: 40, border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13.5, background: 'white' }}>
                <option value="">— Sélectionner —</option>
                <optgroup label="Médecins">
                  {allStaff.filter(m => m.role === 'doctor').map(m => (
                    <option key={m._id} value={m._id}>{m.firstName} {m.lastName}{m.specialty ? ` · ${m.specialty}` : ''}</option>
                  ))}
                </optgroup>
                <optgroup label="Personnel">
                  {allStaff.filter(m => m.role === 'staff').map(m => (
                    <option key={m._id} value={m._id}>{m.firstName} {m.lastName}</option>
                  ))}
                </optgroup>
              </select>
            </label>
          ) : (
            selectedMember && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                <Avatar name={`${selectedMember.firstName} ${selectedMember.lastName}`} size={34}/>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--neutral-900)' }}>{selectedMember.firstName} {selectedMember.lastName}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{selectedMember.specialty ?? selectedMember.role}</div>
                </div>
              </div>
            )
          )}

          {/* Date */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Date</span>
            <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ height: 40, border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13.5, background: 'white' }}/>
          </label>

          {/* Type de garde */}
          <div>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)', display: 'block', marginBottom: 8 }}>Type</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {(Object.keys(SHIFT_CFG) as ShiftType[]).map(t => {
                const cfg = SHIFT_CFG[t];
                const sel = type === t;
                return (
                  <button key={t} type="button" onClick={() => setType(t)} style={{
                    padding: '9px 12px', borderRadius: 10, textAlign: 'left',
                    border: `2px solid ${sel ? cfg.border : 'var(--neutral-200)'}`,
                    background: sel ? cfg.bg : 'white',
                    cursor: 'pointer', transition: 'all 0.15s',
                    display: 'flex', alignItems: 'center', gap: 8,
                  }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: cfg.dot, flexShrink: 0 }}/>
                    <span style={{ fontSize: 13, fontWeight: sel ? 700 : 500, color: sel ? cfg.color : 'var(--neutral-700)' }}>{cfg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horaires (masqués pour repos) */}
          {!isRepos && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Début</span>
                <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} style={{ height: 40, border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13.5, background: 'white', fontFamily: 'var(--font-mono)' }}/>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Fin</span>
                <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} style={{ height: 40, border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13.5, background: 'white', fontFamily: 'var(--font-mono)' }}/>
              </label>
            </div>
          )}

          {/* Département (optionnel) */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Département <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></span>
            <select value={deptId} onChange={e => setDeptId(e.target.value)} style={{ height: 40, border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13.5, background: 'white' }}>
              <option value="">Tous les départements</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </label>

          {/* Notes */}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)' }}>Notes <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></span>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Instruction particulière, remplacement…"
              style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px', fontSize: 13, resize: 'vertical', fontFamily: 'inherit', outline: 'none' }}/>
          </label>
        </div>

        {/* Actions */}
        <div style={{ marginTop: 22, display: 'flex', gap: 10, justifyContent: 'space-between' }}>
          <div>
            {state.mode === 'edit' && (
              <Button variant="danger-soft" size="sm" icon="trash" loading={loading} onClick={del}>
                Supprimer
              </Button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="ghost" size="sm" onClick={onClose}>Annuler</Button>
            <Button variant="primary" size="sm" icon="check" loading={loading} onClick={save}>
              {state.mode === 'create' ? 'Enregistrer' : 'Mettre à jour'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Page principale ───────────────────────────────────────────────────────────

export default function Planning() {
  const { user } = useAuth();
  const isAdmin  = user?.role === 'admin' || user?.role === 'staff';

  // Données de référence
  const [allStaff,    setAllStaff]    = useState<StaffMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Semaine courante (lundi)
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOf(new Date()));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  // Gardes chargées
  const [shifts,   setShifts]   = useState<Shift[]>([]);
  const [loading,  setLoading]  = useState(false);

  // Filtres
  const [filterDept, setFilterDept] = useState('');
  const [filterRole, setFilterRole] = useState<'' | 'doctor' | 'staff'>('');

  // Modal
  const [modal, setModal] = useState<ModalState | null>(null);

  // ── Chargement données de référence ──────────────────────────────────────────
  useEffect(() => {
    api.get('/planning/staff').then(({ data }) => {
      const doctors: StaffMember[] = (data.doctors ?? []).map((d: any) => ({ ...d, role: 'doctor' }));
      const staff:   StaffMember[] = (data.staff   ?? []).map((s: any) => ({ ...s, role: 'staff'  }));
      setAllStaff([...doctors, ...staff]);
      setDepartments(data.departments ?? []);
    }).catch(() => {});
  }, []);

  // ── Chargement gardes ─────────────────────────────────────────────────────────
  const loadShifts = useCallback(async () => {
    setLoading(true);
    try {
      const from = toISO(weekStart);
      const to   = toISO(addDays(weekStart, 6));
      const params = new URLSearchParams({ from, to });
      if (filterDept) params.set('department', filterDept);
      const { data } = await api.get(`/planning/shifts?${params}`);
      setShifts(data.shifts ?? []);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [weekStart, filterDept]);

  useEffect(() => { loadShifts(); }, [loadShifts]);

  // ── Map rapide : staffId → dateStr → Shift[] ─────────────────────────────────
  const shiftsMap = shifts.reduce<Record<string, Record<string, Shift[]>>>((acc, s) => {
    const sid  = s.staff._id;
    const date = s.date.slice(0, 10);
    if (!acc[sid])       acc[sid]       = {};
    if (!acc[sid][date]) acc[sid][date] = [];
    acc[sid][date].push(s);
    return acc;
  }, {});

  // ── Personnel filtré pour la grille ──────────────────────────────────────────
  const visibleStaff = allStaff.filter(m => {
    if (filterRole && m.role !== filterRole) return false;
    if (filterDept && m.department?._id !== filterDept) return false;
    return true;
  });
  const doctors = visibleStaff.filter(m => m.role === 'doctor');
  const staff   = visibleStaff.filter(m => m.role === 'staff');

  // ── Navigation semaine ────────────────────────────────────────────────────────
  const prevWeek  = () => setWeekStart(d => addDays(d, -7));
  const nextWeek  = () => setWeekStart(d => addDays(d,  7));
  const goToToday = () => setWeekStart(getMondayOf(new Date()));
  const isCurrentWeek = toISO(weekStart) === toISO(getMondayOf(new Date()));

  // ── Ouverture modal ───────────────────────────────────────────────────────────
  const openCreate = (preStaff?: StaffMember, preDate?: string) =>
    setModal({ mode: 'create', preStaff, preDate });
  const openEdit = (shift: Shift) =>
    setModal({ mode: 'edit', shift });
  const onSaved = () => { setModal(null); loadShifts(); };

  // ── Ligne de la grille par membre ─────────────────────────────────────────────
  const renderRow = (member: StaffMember) => {
    const memberShifts = shiftsMap[member._id] ?? {};
    const hasAnyShift  = Object.keys(memberShifts).length > 0;

    return (
      <tr key={member._id}>
        {/* Colonne nom */}
        <td style={{ padding: '10px 14px', borderRight: '1px solid var(--neutral-100)', borderBottom: '1px solid var(--neutral-100)', verticalAlign: 'middle', background: 'white', position: 'sticky', left: 0, zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            {member.avatar
              ? <img src={member.avatar} alt="" style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}/>
              : <Avatar name={`${member.firstName} ${member.lastName}`} size={30}/>
            }
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>
                {member.firstName} {member.lastName}
              </div>
              {member.specialty && (
                <div style={{ fontSize: 10.5, color: 'var(--neutral-500)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>
                  {member.specialty}
                </div>
              )}
            </div>
            {!hasAnyShift && (
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--neutral-200)', flexShrink: 0, marginLeft: 'auto' }} title="Aucune garde cette semaine"/>
            )}
          </div>
        </td>

        {/* Colonnes jours */}
        {days.map(day => {
          const dateStr   = toISO(day);
          const dayShifts = memberShifts[dateStr] ?? [];
          const conflict  = hasConflict(dayShifts);
          const today     = isToday(day);

          return (
            <td
              key={dateStr}
              onClick={() => isAdmin && openCreate(member, dateStr)}
              style={{
                padding: 6,
                borderRight:  '1px solid var(--neutral-100)',
                borderBottom: '1px solid var(--neutral-100)',
                verticalAlign: 'top',
                minHeight: 64,
                background: today ? 'var(--primary-50)' : 'white',
                cursor: isAdmin ? 'pointer' : 'default',
                transition: 'background 0.12s',
                position: 'relative',
              }}
              onMouseEnter={e => { if (isAdmin) e.currentTarget.style.background = today ? 'var(--primary-100)' : 'var(--neutral-50)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = today ? 'var(--primary-50)' : 'white'; }}
            >
              {conflict && (
                <div title="Conflit d'horaires détecté" style={{ position: 'absolute', top: 4, right: 4, zIndex: 1 }}>
                  <Icon name="alert" size={12} color="var(--warning-500)"/>
                </div>
              )}
              {dayShifts.map(sh => (
                <ShiftChip key={sh._id} shift={sh} onClick={() => openEdit(sh)}/>
              ))}
              {isAdmin && dayShifts.length === 0 && (
                <div style={{ height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0 }} className="add-hint">
                  <Icon name="plus" size={14} color="var(--neutral-400)"/>
                </div>
              )}
            </td>
          );
        })}
      </tr>
    );
  };

  // ── Ligne de section (médecins / personnel) ───────────────────────────────────
  const sectionRow = (label: string, count: number) => (
    <tr>
      <td colSpan={8} style={{ padding: '12px 16px 6px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', position: 'sticky', left: 0 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
          {label} <span style={{ color: 'var(--neutral-400)', fontWeight: 400 }}>({count})</span>
        </span>
      </td>
    </tr>
  );

  // ── Rendu ─────────────────────────────────────────────────────────────────────
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <Topbar title="Planning & Gardes" subtitle={fmtWeekLabel(weekStart)} compact/>

      {/* ── Barre de contrôles ── */}
      <div style={{ padding: '10px 20px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>

        {/* Navigation semaine */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button onClick={prevWeek} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-left" size={16} color="var(--neutral-600)"/>
          </button>
          <button onClick={goToToday} disabled={isCurrentWeek} style={{ padding: '0 14px', height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: isCurrentWeek ? 'var(--neutral-100)' : 'white', cursor: isCurrentWeek ? 'default' : 'pointer', fontSize: 12.5, fontWeight: 600, color: isCurrentWeek ? 'var(--neutral-400)' : 'var(--neutral-700)' }}>
            Aujourd'hui
          </button>
          <button onClick={nextWeek} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="chevron-right" size={16} color="var(--neutral-600)"/>
          </button>
        </div>

        <div style={{ width: 1, height: 24, background: 'var(--neutral-200)' }}/>

        {/* Légende types */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {(Object.entries(SHIFT_CFG) as [ShiftType, typeof SHIFT_CFG[ShiftType]][]).map(([type, cfg]) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: cfg.dot }}/>
              <span style={{ fontSize: 11.5, color: 'var(--neutral-600)' }}>{cfg.label}</span>
            </div>
          ))}
        </div>

        <div style={{ width: 1, height: 24, background: 'var(--neutral-200)' }}/>

        {/* Filtre département */}
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ height: 32, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 12.5, background: 'white' }}>
          <option value="">Tous les départements</option>
          {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>

        {/* Filtre rôle */}
        <select value={filterRole} onChange={e => setFilterRole(e.target.value as any)} style={{ height: 32, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 12.5, background: 'white' }}>
          <option value="">Tous les rôles</option>
          <option value="doctor">Médecins</option>
          <option value="staff">Personnel</option>
        </select>

        {/* Refresh */}
        <button onClick={loadShifts} title="Actualiser" style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="refresh-cw" size={14} color={loading ? 'var(--primary-500)' : 'var(--neutral-500)'}/>
        </button>

        {isAdmin && (
          <>
            <div style={{ marginLeft: 'auto' }}/>
            <Button variant="primary" size="sm" icon="plus" onClick={() => openCreate()}>
              Ajouter une garde
            </Button>
          </>
        )}
      </div>

      {/* ── Grille ── */}
      <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)' }}>
        {visibleStaff.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 12 }}>
            <Icon name="users" size={40} color="var(--neutral-200)"/>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neutral-500)' }}>Aucun personnel à afficher</div>
            <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Ajustez les filtres ou ajoutez des membres au personnel.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: 900 }}>
            <colgroup>
              <col style={{ width: 190 }}/>
              {days.map((_, i) => <col key={i}/>)}
            </colgroup>

            {/* En-têtes jours */}
            <thead>
              <tr style={{ background: 'white', position: 'sticky', top: 0, zIndex: 3 }}>
                <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', borderRight: '1px solid var(--neutral-100)', borderBottom: '2px solid var(--neutral-200)', position: 'sticky', left: 0, background: 'white', zIndex: 4 }}>
                  Personnel
                </th>
                {days.map(day => {
                  const today = isToday(day);
                  return (
                    <th key={toISO(day)} style={{ padding: '10px 8px', borderRight: '1px solid var(--neutral-100)', borderBottom: '2px solid var(--neutral-200)', background: today ? 'var(--primary-50)' : 'white', textAlign: 'center' }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: today ? 'var(--primary-700)' : 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {FR_DAYS[days.indexOf(day)]}
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: today ? 'var(--primary-700)' : 'var(--neutral-800)', lineHeight: 1.2 }}>
                        {day.getDate()}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {/* Section médecins */}
              {doctors.length > 0 && <>
                {sectionRow('Médecins', doctors.length)}
                {doctors.map(renderRow)}
              </>}

              {/* Section personnel */}
              {staff.length > 0 && <>
                {sectionRow('Personnel', staff.length)}
                {staff.map(renderRow)}
              </>}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Modal ── */}
      {modal && (
        <ShiftModal
          state={modal}
          allStaff={allStaff}
          departments={departments}
          canPickStaff={isAdmin && !modal.preStaff}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
