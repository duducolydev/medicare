import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Badge, Tabs, Avatar } from '../components/ui';
import Icon from '../components/ui/Icon';
import Topbar from '../components/layout/Topbar';
import ConsultationModal from './ConsultationModal';
import { useAuth } from '../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import { getWeekDates, weekLabel } from '../utils/date';
import { calcAge } from '../services/dashboard';
import { adminGetAllPatients } from '../services/patients';
import {
  fetchWeekAppointments, fetchAgendaDoctors, fetchPatientHistory,
  updateAppointmentStatus, createAgendaAppointment, fetchAgendaDepartments,
  type AgendaAppointment, type AgendaDoctor, type AgendaDepartment,
} from '../services/agenda';

// ── Constantes ────────────────────────────────────────────────────────────────

const HOURS       = Array.from({ length: 11 }, (_, i) => 7 + i); // 7h–17h
const PX_PER_HOUR = 80;
const GRID_START  = 7;
const DR_COLORS   = ['#1E40AF','#0D9488','#7C3AED','#D97706','#DC2626','#065F46','#9A3412'];
const FR_DAYS     = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
const FR_MONTHS   = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const MAX_DOCTORS = 4;

// ── Helpers ───────────────────────────────────────────────────────────────────

const timeToH  = (t: string) => { const [h, m] = t.split(':').map(Number); return h + m / 60; };
const slotTop  = (s: string) => Math.max(0, (timeToH(s) - GRID_START) * PX_PER_HOUR + 4);
const slotH    = (s: string, e: string) => Math.max(48, (timeToH(e) - timeToH(s)) * PX_PER_HOUR - 8);

const sameDay = (iso: string, d: Date) => {
  const t = new Date(iso);
  return t.getFullYear() === d.getFullYear() && t.getMonth() === d.getMonth() && t.getDate() === d.getDate();
};

const fmtDay = (d: Date) =>
  `${FR_DAYS[d.getDay()]} ${d.getDate()} ${FR_MONTHS[d.getMonth()]}`;

const statusLabel: Record<string, string> = {
  pending: 'En attente', confirmed: 'Confirmé',
  completed: 'Terminé', cancelled: 'Annulé', 'no-show': 'Absent',
};
const statusTone: Record<string, string> = {
  pending: 'warning', confirmed: 'success',
  completed: 'neutral', cancelled: 'danger', 'no-show': 'danger',
};
const statusBg: Record<string, string> = {
  pending: '#fef9c3', confirmed: '#dcfce7', completed: '#f3f4f6',
  cancelled: '#fee2e2', 'no-show': '#fee2e2',
};
const statusColor: Record<string, string> = {
  pending: '#854d0e', confirmed: '#14532d', completed: '#374151',
  cancelled: '#991b1b', 'no-show': '#991b1b',
};

// ── Actions de statut ─────────────────────────────────────────────────────────

interface StatusAction { label: string; newStatus: string; icon: string; bg: string; color: string; }

const STATUS_ACTIONS: Record<string, StatusAction[]> = {
  pending: [
    { label: 'Confirmer',      newStatus: 'confirmed', icon: 'check-circle', bg: '#dcfce7', color: '#14532d' },
    { label: 'Annuler',        newStatus: 'cancelled', icon: 'x',            bg: '#fee2e2', color: '#991b1b' },
  ],
  confirmed: [
    { label: 'Marquer absent', newStatus: 'no-show',   icon: 'alert',        bg: '#fef9c3', color: '#854d0e' },
    { label: 'Terminer',       newStatus: 'completed', icon: 'check',        bg: '#f3f4f6', color: '#374151' },
    { label: 'Annuler',        newStatus: 'cancelled', icon: 'x',            bg: '#fee2e2', color: '#991b1b' },
  ],
};

// ── SlotPill — vue semaine ────────────────────────────────────────────────────

const SlotPill: React.FC<{
  appt: AgendaAppointment; color: string; selected: boolean; onClick: () => void;
}> = ({ appt, color, selected, onClick }) => {
  const top    = slotTop(appt.startTime);
  const height = slotH(appt.startTime, appt.endTime);
  const name   = `${appt.patient.user.firstName[0]}. ${appt.patient.user.lastName}`;
  return (
    <div onClick={onClick} style={{
      position: 'absolute', top, height, left: 3, right: 3,
      background: selected ? color : `linear-gradient(135deg,${color}f2,${color}c8)`,
      color: 'white', borderRadius: 7, padding: '5px 7px', fontSize: 11,
      cursor: 'pointer', overflow: 'hidden',
      boxShadow: selected ? `0 0 0 2px white,0 0 0 3.5px ${color}` : `0 2px 6px ${color}38`,
      border: '1px solid rgba(255,255,255,0.15)', zIndex: selected ? 3 : 1,
    }}>
      <div style={{ fontWeight: 700, fontSize: 11, marginBottom: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
      <div style={{ opacity: 0.85, fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{appt.motif}</div>
      {height > 44 && (
        <div style={{ fontSize: 9.5, opacity: 0.7, marginTop: 2, fontFamily: 'var(--font-mono)' }}>
          {appt.startTime}–{appt.endTime}
        </div>
      )}
    </div>
  );
};

// ── DaySlotPill — vue jour ────────────────────────────────────────────────────

const DaySlotPill: React.FC<{
  appt: AgendaAppointment; color: string; selected: boolean; onClick: () => void;
}> = ({ appt, color, selected, onClick }) => {
  const top    = slotTop(appt.startTime);
  const height = slotH(appt.startTime, appt.endTime);
  const name   = `${appt.patient.user.firstName} ${appt.patient.user.lastName}`;

  return (
    <div onClick={onClick} style={{
      position: 'absolute', top, height, left: 8, right: 8,
      background: selected ? `linear-gradient(135deg,${color},${color}dd)` : 'white',
      borderLeft: `4px solid ${color}`,
      borderTop: selected ? 'none' : '1px solid #f3f4f6',
      borderRight: selected ? 'none' : '1px solid #f3f4f6',
      borderBottom: selected ? 'none' : '1px solid #f3f4f6',
      borderRadius: '0 10px 10px 0',
      padding: `${height <= 52 ? 6 : 8}px 12px`, cursor: 'pointer', overflow: 'hidden',
      boxShadow: selected ? `0 4px 20px ${color}40` : '0 1px 6px rgba(0,0,0,0.05)',
      zIndex: selected ? 3 : 1, transition: 'box-shadow 0.12s',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{
          flexShrink: 0, width: 30, height: 30, borderRadius: 8,
          background: selected ? 'rgba(255,255,255,0.2)' : `${color}18`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11.5, fontWeight: 800, color: selected ? 'white' : color,
        }}>
          {appt.patient.user.firstName[0]}{appt.patient.user.lastName[0]}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: selected ? 'white' : '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</div>
          {height > 52 && (
            <div style={{ fontSize: 11, color: selected ? 'rgba(255,255,255,0.75)' : '#9ca3af', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {appt.startTime}–{appt.endTime}{appt.motif ? ` · ${appt.motif}` : ''}
            </div>
          )}
        </div>
        <span style={{
          flexShrink: 0, padding: '2px 7px', borderRadius: 99, fontSize: 10, fontWeight: 700,
          background: selected ? 'rgba(255,255,255,0.22)' : statusBg[appt.status],
          color: selected ? 'white' : statusColor[appt.status],
        }}>
          {statusLabel[appt.status]}
        </span>
      </div>
    </div>
  );
};

// ── PatientDPE ────────────────────────────────────────────────────────────────

const PatientDPE: React.FC<{
  appt: AgendaAppointment | null;
  onStatusChange: (updated: AgendaAppointment) => void;
  onStartConsult: (appt: AgendaAppointment) => void;
}> = ({ appt, onStatusChange, onStartConsult }) => {
  const { fmtDate } = useDateFormatter();
  const [tab,           setTab]           = useState('overview');
  const [history,       setHistory]       = useState<AgendaAppointment[]>([]);
  const [loadingH,      setLoadingH]      = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    if (!appt) return;
    setTab('overview');
    setLoadingH(true);
    fetchPatientHistory(appt.patient._id)
      .then(setHistory).catch(() => setHistory([]))
      .finally(() => setLoadingH(false));
  }, [appt?.patient._id]);

  const handleStatus = async (newStatus: string) => {
    if (!appt) return;
    setActionLoading(newStatus);
    try {
      const updated = await updateAppointmentStatus(appt._id, newStatus);
      onStatusChange(updated);
    } finally { setActionLoading(null); }
  };

  if (!appt) {
    return (
      <div style={{ width: 380, background: 'white', flexShrink: 0, borderLeft: '1px solid var(--neutral-100)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="user" size={28} color="var(--neutral-300)"/>
        </div>
        <div style={{ fontSize: 13, color: 'var(--neutral-400)', textAlign: 'center', maxWidth: 200, lineHeight: 1.6 }}>
          Cliquez sur un rendez-vous pour afficher la fiche patient
        </div>
      </div>
    );
  }

  const p      = appt.patient;
  const name   = `${p.user.firstName} ${p.user.lastName}`;
  const age    = calcAge(p.dateOfBirth);
  const gLbl   = p.gender === 'M' ? 'Homme' : p.gender === 'F' ? 'Femme' : '';
  const insLbl = p.insurance?.provider
    ? `${p.insurance.provider}${p.insurance.coverage ? ` · ${p.insurance.coverage}%` : ''}`
    : 'Non renseignée';
  const pastConsults = history.filter(h => h._id !== appt._id);
  const actions      = STATUS_ACTIONS[appt.status] ?? [];
  const canStart     = appt.status === 'confirmed' || appt.status === 'pending';
  const isTerminal   = ['completed','cancelled','no-show'].includes(appt.status);

  return (
    <div style={{ width: 380, background: 'white', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0, borderLeft: '1px solid var(--neutral-100)' }}>

      {/* En-tête */}
      <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
        <div className="label-tiny">FICHE PATIENT · DPE</div>
        <button style={{ width: 28, height: 28, borderRadius: 7, color: 'var(--neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer' }}>
          <Icon name="more-h" size={16}/>
        </button>
      </div>

      {/* Identité + actions */}
      <div style={{ padding: '16px 20px', background: 'linear-gradient(160deg, #eff6ff 0%, white 60%)', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
          <Avatar name={name} size={50}/>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 15.5, fontWeight: 700 }}>{name}</span>
              {p.isVip && <Badge tone="primary" size="xs">VIP</Badge>}
            </div>
            <div style={{ fontSize: 12, color: '#6b7280' }}>
              {age > 0 ? `${age} ans` : ''}{gLbl ? ` · ${gLbl}` : ''}{p.bloodGroup ? ` · ${p.bloodGroup}` : ''}
            </div>
            {p.patientId && (
              <div style={{ fontSize: 10.5, color: '#9ca3af', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{p.patientId}</div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          {[{ l: 'TÉLÉPHONE', v: p.user.phone ?? '—' }, { l: 'ASSURANCE', v: insLbl }].map(f => (
            <div key={f.l} style={{ padding: '7px 10px', background: 'white', borderRadius: 8, border: '1px solid #f3f4f6' }}>
              <div style={{ fontSize: 9.5, color: '#9ca3af', fontWeight: 700 }}>{f.l}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.v}</div>
            </div>
          ))}
        </div>

        {/* Bouton Démarrer */}
        {canStart && (
          <Button
            variant={appt.type === 'teleconsultation' ? 'accent' : 'primary'}
            size="md" fullWidth
            icon={appt.type === 'teleconsultation' ? 'video' : 'stethoscope'}
            onClick={() => onStartConsult(appt)}
          >
            {appt.type === 'teleconsultation' ? 'Démarrer la téléconsultation' : 'Démarrer la consultation'}
          </Button>
        )}

        {/* Actions statut */}
        {actions.length > 0 && (
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {actions.map(a => (
              <button key={a.newStatus} onClick={() => handleStatus(a.newStatus)} disabled={!!actionLoading}
                style={{
                  flex: '1 1 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                  padding: '7px 8px', borderRadius: 8, border: 'none',
                  background: a.bg, color: a.color, fontSize: 12, fontWeight: 600,
                  cursor: actionLoading ? 'wait' : 'pointer', opacity: actionLoading ? 0.65 : 1,
                }}>
                {actionLoading === a.newStatus
                  ? <span style={{ fontSize: 13 }}>…</span>
                  : <Icon name={a.icon} size={12} color={a.color} strokeWidth={2.5}/>
                }
                {a.label}
              </button>
            ))}
          </div>
        )}

        {/* Badge terminal */}
        {isTerminal && (
          <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 8, background: statusBg[appt.status], display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: statusColor[appt.status] }}>
            <Icon name={appt.status === 'completed' ? 'check-circle' : 'x-circle'} size={14} color={statusColor[appt.status]}/>
            {statusLabel[appt.status]}
          </div>
        )}
      </div>

      {/* Allergies */}
      {p.allergies && p.allergies.length > 0 && (
        <div style={{ padding: '8px 20px', background: '#fef2f2', borderBottom: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <Icon name="alert" size={13} color="#dc2626"/>
          <div style={{ fontSize: 12, color: '#b91c1c' }}>
            <strong>Allergies :</strong> {p.allergies.join(', ')}
          </div>
        </div>
      )}

      {/* Onglets */}
      <div style={{ padding: '0 14px', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <Tabs
          tabs={[{ value: 'overview', label: "Vue d'ensemble" }, { value: 'history', label: 'Antécédents' }, { value: 'rx', label: 'Ordonnances' }]}
          value={tab} onChange={setTab}
        />
      </div>

      {/* Corps */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>

        {/* RDV sélectionné */}
        <div className="label-tiny" style={{ marginBottom: 8 }}>RDV SÉLECTIONNÉ</div>
        <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--primary-50)', border: '1px solid var(--primary-100)', marginBottom: 20 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-700)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={appt.type === 'teleconsultation' ? 'video' : 'stethoscope'} size={14}/>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{appt.motif}</div>
              <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>
                Dr. {appt.doctor.user.lastName} · {appt.startTime}–{appt.endTime}
              </div>
            </div>
            <Badge tone={statusTone[appt.status] as never} size="xs">{statusLabel[appt.status]}</Badge>
          </div>
        </div>

        {tab === 'overview' && (
          <>
            {p.chronicConditions && p.chronicConditions.length > 0 && (
              <>
                <div className="label-tiny" style={{ marginBottom: 8 }}>CONDITIONS CHRONIQUES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
                  {p.chronicConditions.map(c => <Badge key={c} tone="warning" size="sm">{c}</Badge>)}
                </div>
              </>
            )}
            <div className="label-tiny" style={{ marginBottom: 8 }}>CONSULTATIONS RÉCENTES</div>
            {loadingH
              ? <div style={{ fontSize: 12, color: 'var(--neutral-400)' }}>Chargement…</div>
              : pastConsults.length === 0
                ? <div style={{ fontSize: 12, color: 'var(--neutral-400)', padding: '10px 0' }}>Aucune consultation antérieure</div>
                : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {pastConsults.slice(0, 4).map((c, i) => (
                      <div key={i} style={{ padding: '9px 12px', border: '1px solid var(--neutral-100)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--primary-50)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Icon name="stethoscope" size={13}/>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.motif}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 1 }}>
                            Dr. {c.doctor.user.lastName} · {fmtDate(c.date)}
                          </div>
                        </div>
                        <Badge tone="neutral" size="xs">{c.doctor.specialty}</Badge>
                      </div>
                    ))}
                  </div>
                )
            }
          </>
        )}

        {tab === 'history' && (
          <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '40px 0' }}>
            <Icon name="file" size={32} color="var(--neutral-200)"/>
            <div style={{ marginTop: 12 }}>Antécédents disponibles après connexion du module DPE</div>
          </div>
        )}

        {tab === 'rx' && (
          <div style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '40px 0' }}>
            <Icon name="pill" size={32} color="var(--neutral-200)"/>
            <div style={{ marginTop: 12 }}>Ordonnances disponibles après connexion du module DPE</div>
          </div>
        )}
      </div>
    </div>
  );
};

// ── Modal Nouveau RDV ─────────────────────────────────────────────────────────

type PatientHit = { _id: string; patientId: string; user: { firstName: string; lastName: string } };

const NewAppointmentModal: React.FC<{
  onClose:    () => void;
  onCreated:  (appt: AgendaAppointment) => void;
  doctors:    AgendaDoctor[];
  departments: AgendaDepartment[];
  defaultDate: string;
}> = ({ onClose, onCreated, doctors, departments, defaultDate }) => {
  const cur = useCurrencySymbol();
  const [patientSearch,   setPatientSearch]   = useState('');
  const [patientResults,  setPatientResults]  = useState<PatientHit[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientHit | null>(null);
  const [searching,       setSearching]       = useState(false);
  const [saving,          setSaving]          = useState(false);
  const [error,           setError]           = useState('');
  const [form, setForm] = useState({
    doctorId:  doctors[0]?._id ?? '',
    deptId:    '',
    date:      defaultDate,
    startTime: '08:00',
    endTime:   '08:30',
    motif:     '',
    type:      'in-person' as 'in-person' | 'teleconsultation',
    fee:       0,
  });
  const setF = <K extends keyof typeof form>(k: K, v: typeof form[K]) =>
    setForm(f => ({ ...f, [k]: v }));

  // Recherche patient avec debounce
  useEffect(() => {
    if (!patientSearch) { setPatientResults([]); return; }
    const t = setTimeout(() => {
      setSearching(true);
      adminGetAllPatients({ search: patientSearch, limit: 6 })
        .then(r => setPatientResults(r.patients.map((p: any) => ({
          _id: p._id, patientId: p.patientId, user: p.user,
        }))))
        .catch(() => setPatientResults([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(t);
  }, [patientSearch]);

  const handleCreate = async () => {
    if (!selectedPatient) { setError('Sélectionnez un patient.'); return; }
    if (!form.doctorId)   { setError('Sélectionnez un médecin.'); return; }
    if (!form.motif)      { setError('Renseignez le motif.'); return; }
    if (!form.date)       { setError('Choisissez une date.'); return; }
    setError(''); setSaving(true);
    try {
      const appt = await createAgendaAppointment({
        patient:     selectedPatient._id,
        doctor:      form.doctorId,
        department:  form.deptId || undefined,
        date:        new Date(form.date).toISOString(),
        startTime:   form.startTime,
        endTime:     form.endTime,
        motif:       form.motif,
        type:        form.type,
        fee:         Number(form.fee),
      });
      onCreated(appt);
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Erreur lors de la création du rendez-vous.');
    } finally { setSaving(false); }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%', border: '1.5px solid #e5e7eb', borderRadius: 10,
    padding: '9px 12px', fontSize: 13.5, fontFamily: 'inherit',
    outline: 'none', boxSizing: 'border-box',
  };

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 50, backdropFilter: 'blur(2px)' }}/>
      <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: 460, background: 'white', zIndex: 51, display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 48px rgba(0,0,0,0.14)' }}>

        {/* Header */}
        <div style={{ padding: '18px 24px', borderBottom: '1px solid #f3f4f6', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={18} color="var(--primary-700)"/>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>Nouveau rendez-vous</div>
            <div style={{ fontSize: 12, color: '#9ca3af' }}>Planifier une consultation</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, background: '#f3f4f6', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={16}/>
          </button>
        </div>

        {/* Corps */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, fontSize: 13, color: '#b91c1c', display: 'flex', gap: 8 }}>
              <Icon name="alert" size={14} color="#dc2626"/>{error}
            </div>
          )}

          {/* Patient */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Patient *</label>
            {selectedPatient
              ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--primary-50)', border: '1.5px solid var(--primary-200)', borderRadius: 10 }}>
                  <Avatar name={`${selectedPatient.user.firstName} ${selectedPatient.user.lastName}`} size={32}/>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{selectedPatient.user.firstName} {selectedPatient.user.lastName}</div>
                    <div style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'var(--font-mono)' }}>{selectedPatient.patientId}</div>
                  </div>
                  <button type="button" onClick={() => { setSelectedPatient(null); setPatientSearch(''); }}
                    style={{ padding: '3px 8px', borderRadius: 6, background: '#e5e7eb', border: 'none', cursor: 'pointer', fontSize: 12 }}>
                    Changer
                  </button>
                </div>
              )
              : (
                <div style={{ position: 'relative' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, border: '1.5px solid #e5e7eb', borderRadius: 10, padding: '0 12px', height: 42 }}>
                    <Icon name="search" size={15} color="#9ca3af"/>
                    <input value={patientSearch} onChange={e => setPatientSearch(e.target.value)}
                      placeholder="Rechercher un patient…"
                      style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13.5, fontFamily: 'inherit', background: 'transparent' }}
                    />
                    {searching && <span style={{ fontSize: 12, color: '#9ca3af' }}>…</span>}
                  </div>
                  {patientResults.length > 0 && (
                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid #e5e7eb', borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.1)', zIndex: 10, marginTop: 4, overflow: 'hidden' }}>
                      {patientResults.map(p => (
                        <button key={p._id} type="button"
                          onClick={() => { setSelectedPatient(p); setPatientSearch(''); setPatientResults([]); }}
                          style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                          onMouseEnter={e => (e.currentTarget.style.background = '#f9fafb')}
                          onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                        >
                          <Avatar name={`${p.user.firstName} ${p.user.lastName}`} size={28}/>
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{p.user.firstName} {p.user.lastName}</div>
                            <div style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'var(--font-mono)' }}>{p.patientId}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            }
          </div>

          {/* Médecin */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Médecin *</label>
            <select value={form.doctorId} onChange={e => setF('doctorId', e.target.value)} style={{ ...inputStyle, cursor: 'pointer', background: 'white' }}>
              <option value="">— Sélectionner un médecin —</option>
              {doctors.map(d => (
                <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName} · {d.specialty}</option>
              ))}
            </select>
          </div>

          {/* Département */}
          {departments.length > 0 && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Département</label>
              <select value={form.deptId} onChange={e => setF('deptId', e.target.value)} style={{ ...inputStyle, cursor: 'pointer', background: 'white' }}>
                <option value="">— Aucun —</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </div>
          )}

          {/* Date */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Date *</label>
            <input type="date" value={form.date} onChange={e => setF('date', e.target.value)} style={inputStyle}/>
          </div>

          {/* Horaires */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {(['startTime','endTime'] as const).map(k => (
              <div key={k}>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>
                  {k === 'startTime' ? 'Heure début' : 'Heure fin'} *
                </label>
                <input type="time" value={form[k]} onChange={e => setF(k, e.target.value)}
                  style={{ ...inputStyle, fontFamily: 'var(--font-mono)' }}
                />
              </div>
            ))}
          </div>

          {/* Motif */}
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Motif *</label>
            <input value={form.motif} onChange={e => setF('motif', e.target.value)}
              placeholder="Motif de la consultation…" style={inputStyle}
            />
          </div>

          {/* Type + Tarif */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Type</label>
              <select value={form.type} onChange={e => setF('type', e.target.value as 'in-person' | 'teleconsultation')}
                style={{ ...inputStyle, cursor: 'pointer', background: 'white' }}>
                <option value="in-person">Présentiel</option>
                <option value="teleconsultation">Téléconsultation</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}>Tarif ({cur})</label>
              <input type="number" min={0} value={form.fee} onChange={e => setF('fee', Number(e.target.value))}
                style={{ ...inputStyle, fontFamily: 'var(--font-mono)' }}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 24px', borderTop: '1px solid #f3f4f6', display: 'flex', gap: 10, flexShrink: 0 }}>
          <Button variant="secondary" size="md" fullWidth onClick={onClose}>Annuler</Button>
          <Button variant="primary"   size="md" fullWidth loading={saving} onClick={handleCreate}>
            {saving ? 'Enregistrement…' : 'Créer le RDV'}
          </Button>
        </div>
      </div>
    </>
  );
};

// ── Hook agenda ───────────────────────────────────────────────────────────────

function useAgenda(weekOffset: number, myOnly: boolean) {
  const [doctors,      setDoctors]      = useState<AgendaDoctor[]>([]);
  const [appointments, setAppointments] = useState<AgendaAppointment[]>([]);
  const [departments,  setDepartments]  = useState<AgendaDepartment[]>([]);
  const [loading,      setLoading]      = useState(true);

  useEffect(() => {
    fetchAgendaDoctors().then(setDoctors).catch(() => setDoctors([]));
    fetchAgendaDepartments().then(setDepartments).catch(() => setDepartments([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    const days     = getWeekDates(weekOffset);
    const dateFrom = days[0].toISOString().split('T')[0];
    const dateTo   = days[4].toISOString().split('T')[0];
    fetchWeekAppointments(dateFrom, dateTo, myOnly)
      .then(setAppointments).catch(() => setAppointments([]))
      .finally(() => setLoading(false));
  }, [weekOffset, myOnly]);

  return {
    doctors: myOnly ? doctors : doctors.slice(0, MAX_DOCTORS),
    appointments,
    setAppointments,
    departments,
    loading,
  };
}

// ── Composant principal ───────────────────────────────────────────────────────

export default function Agenda() {
  const { user }   = useAuth();
  const navigate   = useNavigate();
  const isDoctor   = user?.role === 'doctor';

  const [weekOffset,   setWeekOffset]   = useState(0);
  const [dayOffset,    setDayOffset]    = useState(0);
  const [view,         setView]         = useState<'d' | 'w'>('d');
  const [selectedAppt, setSelectedAppt] = useState<AgendaAppointment | null>(null);
  const [showModal,       setShowModal]       = useState(false);
  const [consultAppt,     setConsultAppt]     = useState<AgendaAppointment | null>(null);

  const { doctors, appointments, setAppointments, departments, loading } = useAgenda(weekOffset, isDoctor);

  const today = useMemo(() => { const d = new Date(); d.setHours(0,0,0,0); return d; }, []);
  const weekDates = getWeekDates(weekOffset);

  const currentDay = useMemo(() => {
    const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(0,0,0,0); return d;
  }, [dayOffset]);

  const nowDate    = new Date();
  const nowTop     = (nowDate.getHours() + nowDate.getMinutes() / 60 - GRID_START) * PX_PER_HOUR;
  const nowStr     = `${String(nowDate.getHours()).padStart(2,'0')}:${String(nowDate.getMinutes()).padStart(2,'0')}`;
  const nowVisible = nowTop >= 0 && nowTop <= HOURS.length * PX_PER_HOUR;

  const toggleAppt = (a: AgendaAppointment) =>
    setSelectedAppt(prev => prev?._id === a._id ? null : a);

  const handleStatusChange = (updated: AgendaAppointment) => {
    setAppointments(prev => prev.map(a => a._id === updated._id ? updated : a));
    setSelectedAppt(updated);
  };

  const handleCreated = (appt: AgendaAppointment) =>
    setAppointments(prev => [...prev, appt]);

  // Stats vue jour
  const dayAppts = appointments.filter(a => sameDay(a.date, currentDay));
  const stats = {
    total:     dayAppts.length,
    pending:   dayAppts.filter(a => a.status === 'pending').length,
    confirmed: dayAppts.filter(a => a.status === 'confirmed').length,
    completed: dayAppts.filter(a => a.status === 'completed').length,
  };

  const gridHours = (
    <div style={{ width: 52, flexShrink: 0, paddingTop: 2 }}>
      {HOURS.map(h => (
        <div key={h} style={{ height: PX_PER_HOUR, padding: '0 6px', textAlign: 'right', fontSize: 10, color: '#9ca3af', fontFamily: 'var(--font-mono)', borderTop: '1px solid #f3f4f6' }}>
          {String(h).padStart(2,'0')}:00
        </div>
      ))}
    </div>
  );

  const gridBackground = (isToday: boolean) => HOURS.map(h => (
    <div key={h} style={{ height: PX_PER_HOUR, borderTop: '1px solid #f3f4f6', background: isToday ? 'rgba(30,64,175,0.012)' : 'transparent' }}/>
  ));

  const nowLine = (offset: number = 0) => nowVisible && (
    <div style={{ position: 'absolute', left: offset, right: 0, top: nowTop, height: 2, background: '#ef4444', zIndex: 10, pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: -4, top: -4, width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }}/>
      <div style={{ position: 'absolute', right: 8, top: -12, fontSize: 9.5, fontWeight: 700, color: '#dc2626', background: 'white', padding: '1px 4px', borderRadius: 4 }}>
        {nowStr}
      </div>
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <Topbar title="Agenda" subtitle={view === 'd' ? fmtDay(currentDay) : weekLabel(weekOffset)} compact />

        {/* ── Barre d'outils ── */}
        <div style={{ padding: '10px 20px', background: 'white', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Button
              variant={(view === 'd' ? dayOffset !== 0 : weekOffset !== 0) ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => { if (view === 'd') setDayOffset(0); else setWeekOffset(0); }}
            >
              Aujourd'hui
            </Button>
            <button onClick={() => { if (view === 'd') setDayOffset(o => o - 1); else setWeekOffset(o => o - 1); }}
              style={{ width: 30, height: 30, borderRadius: 8, background: 'white', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <Icon name="chevron-left" size={13}/>
            </button>
            <button onClick={() => { if (view === 'd') setDayOffset(o => o + 1); else setWeekOffset(o => o + 1); }}
              style={{ width: 30, height: 30, borderRadius: 8, background: 'white', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              <Icon name="chevron-right" size={13}/>
            </button>
            {view === 'w' && <span style={{ fontSize: 13.5, fontWeight: 600, marginLeft: 4 }}>{weekLabel(weekOffset)}</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Tabs variant="pills" tabs={[{ value: 'd', label: 'Jour' }, { value: 'w', label: 'Semaine' }]} value={view} onChange={v => setView(v as 'd' | 'w')}/>
            <Button variant="primary" size="sm" icon="plus" onClick={() => setShowModal(true)}>Nouveau RDV</Button>
          </div>
        </div>

        {/* ── Stats bar (vue jour) ── */}
        {view === 'd' && (
          <div style={{ padding: '8px 20px', background: 'white', borderBottom: '1px solid #f3f4f6', display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 4 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#111827' }}>{fmtDay(currentDay)}</span>
              {currentDay.getTime() === today.getTime() && (
                <span style={{ padding: '2px 8px', borderRadius: 99, background: 'var(--primary-700)', color: 'white', fontSize: 10.5, fontWeight: 700 }}>Aujourd'hui</span>
              )}
            </div>
            {[
              { l: 'Total',      v: stats.total,     bg: '#f9fafb', c: '#374151' },
              { l: 'En attente', v: stats.pending,   bg: '#fef9c3', c: '#854d0e' },
              { l: 'Confirmés',  v: stats.confirmed, bg: '#dcfce7', c: '#14532d' },
              { l: 'Terminés',   v: stats.completed, bg: '#f3f4f6', c: '#6b7280' },
            ].map(s => (
              <div key={s.l} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 8, background: s.bg }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: s.c }}>{s.v}</span>
                <span style={{ fontSize: 11.5, color: s.c, fontWeight: 500 }}>{s.l}</span>
              </div>
            ))}
          </div>
        )}

        {/* ── En-tête semaine — jours + médecins ── */}
        {view === 'w' && (
          <div style={{ background: 'white', display: 'flex', borderBottom: '1px solid #f3f4f6', flexShrink: 0 }}>
            <div style={{ width: 52, flexShrink: 0 }}/>
            <div style={{ flex: 1, display: 'flex' }}>
              {weekDates.map((d, di) => {
                const isToday = d.getTime() === today.getTime();
                return (
                  <div key={di} style={{ flex: 1, padding: '10px 6px 0', borderRight: di < 4 ? '1px solid #f3f4f6' : 'none' }}>
                    <div style={{ textAlign: 'center', marginBottom: 8 }}>
                      <div style={{ fontSize: 10, color: '#9ca3af', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        {FR_DAYS[d.getDay()]}
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2, color: isToday ? 'white' : '#111827', background: isToday ? 'var(--primary-700)' : 'transparent', width: 30, height: 30, borderRadius: 7, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                        {d.getDate()}
                      </div>
                    </div>
                    {doctors.length > 0 && (
                      <div style={{ display: 'flex', gap: 1 }}>
                        {doctors.map((dr, dri) => (
                          <div key={dr._id} style={{ flex: 1, padding: '3px 2px', textAlign: 'center', fontSize: 8.5, fontWeight: 600, color: '#6b7280', borderTop: `2px solid ${DR_COLORS[dri % DR_COLORS.length]}`, borderRadius: '3px 3px 0 0', background: `${DR_COLORS[dri % DR_COLORS.length]}08`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {dr.user.lastName}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── En-tête jour — médecins (admin multi-médecin) ── */}
        {view === 'd' && !isDoctor && doctors.length > 1 && (
          <div style={{ background: 'white', display: 'flex', borderBottom: '1px solid #f3f4f6', flexShrink: 0, paddingLeft: 52 }}>
            {doctors.map((dr, dri) => (
              <div key={dr._id} style={{ flex: 1, padding: '7px 8px', textAlign: 'center', fontSize: 11, fontWeight: 600, color: '#374151', borderTop: `3px solid ${DR_COLORS[dri % DR_COLORS.length]}`, background: `${DR_COLORS[dri % DR_COLORS.length]}06`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Dr. {dr.user.lastName}
                <span style={{ fontWeight: 400, fontSize: 10, color: '#9ca3af', marginLeft: 4 }}>{dr.specialty}</span>
              </div>
            ))}
          </div>
        )}

        {/* ── Grille ── */}
        <div style={{ flex: 1, overflow: 'auto', background: 'white' }}>
          {loading
            ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, gap: 10, color: '#9ca3af', fontSize: 13 }}>
                <Icon name="calendar" size={22} color="#e5e7eb"/>Chargement du calendrier…
              </div>
            )
            : (
              <div style={{ display: 'flex', minWidth: 0 }}>
                {gridHours}

                {/* ════ Vue Semaine ════ */}
                {view === 'w' && (
                  <div style={{ flex: 1, display: 'flex' }}>
                    {weekDates.map((d, di) => {
                      const isToday = d.getTime() === today.getTime();
                      return (
                        <div key={di} style={{ flex: 1, position: 'relative', borderRight: di < 4 ? '1px solid #f3f4f6' : 'none' }}>
                          {isToday && nowLine()}
                          <div style={{ display: 'flex', height: '100%' }}>
                            {doctors.length === 0
                              ? (
                                <div style={{ flex: 1 }}>{gridBackground(isToday)}</div>
                              )
                              : doctors.map((dr, dri) => {
                                  const color    = DR_COLORS[dri % DR_COLORS.length];
                                  const colAppts = appointments.filter(a => a.doctor._id === dr._id && sameDay(a.date, d));
                                  return (
                                    <div key={dr._id} style={{ flex: 1, position: 'relative', borderRight: '1px dashed #f3f4f6' }}>
                                      {gridBackground(isToday)}
                                      {colAppts.map(a => (
                                        <SlotPill key={a._id} appt={a} color={color} selected={selectedAppt?._id === a._id} onClick={() => toggleAppt(a)}/>
                                      ))}
                                    </div>
                                  );
                                })
                            }
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* ════ Vue Jour ════ */}
                {view === 'd' && (
                  <div style={{ flex: 1, display: 'flex' }}>
                    {/* Admin : une colonne par médecin */}
                    {!isDoctor && doctors.length > 1
                      ? doctors.map((dr, dri) => {
                          const color    = DR_COLORS[dri % DR_COLORS.length];
                          const colAppts = appointments.filter(a => a.doctor._id === dr._id && sameDay(a.date, currentDay));
                          const isToday  = currentDay.getTime() === today.getTime();
                          return (
                            <div key={dr._id} style={{ flex: 1, position: 'relative', borderRight: '1px solid #f3f4f6' }}>
                              {isToday && dri === 0 && nowLine()}
                              {gridBackground(isToday)}
                              {colAppts.map(a => (
                                <DaySlotPill key={a._id} appt={a} color={color} selected={selectedAppt?._id === a._id} onClick={() => toggleAppt(a)}/>
                              ))}
                            </div>
                          );
                        })
                      : (
                          /* Médecin ou admin seul : colonne unique */
                          <div style={{ flex: 1, position: 'relative' }}>
                            {currentDay.getTime() === today.getTime() && nowLine()}
                            {gridBackground(currentDay.getTime() === today.getTime())}
                            {dayAppts.length === 0 && !loading && (
                              <div style={{ position: 'absolute', top: '38%', left: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center', color: '#d1d5db', pointerEvents: 'none' }}>
                                <Icon name="calendar" size={40} color="#e5e7eb"/>
                                <div style={{ fontSize: 13, marginTop: 10, color: '#9ca3af' }}>Aucun rendez-vous ce jour</div>
                                <button onClick={() => setShowModal(true)}
                                  style={{ marginTop: 12, padding: '7px 16px', borderRadius: 8, background: 'var(--primary-50)', color: 'var(--primary-700)', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, pointerEvents: 'auto' }}>
                                  + Nouveau RDV
                                </button>
                              </div>
                            )}
                            {dayAppts.map(a => {
                              const dri   = doctors.findIndex(d => d._id === a.doctor._id);
                              const color = DR_COLORS[Math.max(0, dri) % DR_COLORS.length];
                              return (
                                <DaySlotPill key={a._id} appt={a} color={color} selected={selectedAppt?._id === a._id} onClick={() => toggleAppt(a)}/>
                              );
                            })}
                          </div>
                        )
                    }
                  </div>
                )}
              </div>
            )
          }
        </div>
      </div>

      {/* ── Panneau droit DPE ── */}
      <PatientDPE
        appt={selectedAppt}
        onStatusChange={handleStatusChange}
        onStartConsult={(appt) => {
          if (appt.type === 'teleconsultation') {
            navigate(`/teleconsult?appt=${appt._id}`);
          } else {
            setConsultAppt(appt);
          }
        }}
      />

      {/* ── Modal Consultation ── */}
      {consultAppt && (
        <ConsultationModal
          appt={consultAppt}
          onClose={() => setConsultAppt(null)}
          onSaved={(updated) => {
            handleStatusChange(updated);
            setConsultAppt(null);
          }}
        />
      )}

      {/* ── Modal Nouveau RDV ── */}
      {showModal && (
        <NewAppointmentModal
          onClose={() => setShowModal(false)}
          onCreated={handleCreated}
          doctors={doctors}
          departments={departments}
          defaultDate={
            view === 'd'
              ? currentDay.toISOString().split('T')[0]
              : today.toISOString().split('T')[0]
          }
        />
      )}
    </div>
  );
}
