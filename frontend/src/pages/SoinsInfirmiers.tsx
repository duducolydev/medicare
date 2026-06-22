import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Badge, Button, Avatar } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { confirmDelete } from '../lib/confirm';
import { getDepartments, type DepartmentItem } from '../services/emergency';
import {
  getNursingStats, getActiveAdmissionsForNursing,
  getVitalSigns, createVitalSign,
  getCareTasks, getCareTasksForAdmission, createCareTask, updateCareTask, deleteCareTask,
  getTransmissions, createTransmission, deleteTransmission,
  type NursingStats, type NursingPatient, type VitalSign, type CareTask, type CareTaskType, type CareTaskStatus,
  type Transmission, type TransmissionPriority,
} from '../services/nursing';

// ── Constantes ─────────────────────────────────────────────────────────────────

type View = 'patients' | 'taches' | 'transmissions';

const TASK_TYPE_LABEL: Record<CareTaskType, string> = {
  medicament: 'Médicament', pansement: 'Pansement', perfusion: 'Perfusion', injection: 'Injection',
  hygiene: 'Hygiène', mobilisation: 'Mobilisation', alimentation: 'Alimentation', autre: 'Autre',
};
const TASK_TYPE_ICON: Record<CareTaskType, string> = {
  medicament: 'pill', pansement: 'bandage', perfusion: 'activity', injection: 'activity',
  hygiene: 'check-circle', mobilisation: 'users', alimentation: 'heart', autre: 'notes',
};
const TASK_TYPES = Object.keys(TASK_TYPE_LABEL) as CareTaskType[];

const TASK_STATUS_LABEL: Record<CareTaskStatus, string> = { planifie: 'Planifié', fait: 'Fait', manque: 'Manqué', annule: 'Annulé' };
const TASK_STATUS_TONE: Record<CareTaskStatus, 'info'|'success'|'danger'|'neutral'> = { planifie: 'info', fait: 'success', manque: 'danger', annule: 'neutral' };

const PRIORITY_LABEL: Record<TransmissionPriority, string> = { normale: 'Normale', urgente: 'Urgente' };

function fmtDate(d: string | Date, withTime = true) {
  const dt = typeof d === 'string' ? new Date(d) : d;
  const date = dt.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!withTime) return date;
  return `${date} · ${dt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h}h`;
  return `il y a ${Math.floor(h / 24)}j`;
}

function vitalTone(kind: 'spo2'|'temp'|'hr'|'pain', v?: number): 'success'|'warning'|'danger'|'neutral' {
  if (v == null) return 'neutral';
  if (kind === 'spo2') return v < 90 ? 'danger' : v < 95 ? 'warning' : 'success';
  if (kind === 'temp') return v >= 39.5 ? 'danger' : v >= 38 ? 'warning' : 'success';
  if (kind === 'hr')   return (v > 120 || v < 50) ? 'danger' : (v > 100 || v < 60) ? 'warning' : 'success';
  return v >= 7 ? 'danger' : v >= 4 ? 'warning' : 'success'; // pain
}

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};

function ModalShell({ title, eyebrow, onClose, maxWidth = 520, children, footer }: {
  title: string; eyebrow: string; onClose: () => void; maxWidth?: number;
  children: React.ReactNode; footer: React.ReactNode;
}) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>{eyebrow}</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{title}</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {children}
        </div>
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10, flexShrink: 0 }}>
          {footer}
        </div>
      </div>
    </div>
  );
}

function EmptyHint({ icon, text }: { icon: string; text: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '40px 20px', background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', color: 'var(--neutral-400)' }}>
      <Icon name={icon} size={28} color="var(--neutral-300)"/>
      <div style={{ marginTop: 10, fontSize: 13.5, fontWeight: 600 }}>{text}</div>
    </div>
  );
}

// ── Modale Constante ──────────────────────────────────────────────────────────

function VitalSignModal({ admissionId, onClose, onSaved }: {
  admissionId: string; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState({
    bloodPressure: '', heartRate: '', temperature: '', oxygenSaturation: '',
    respiratoryRate: '', bloodGlucose: '', painLevel: '', notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = async () => {
    const hasAny = Object.entries(form).some(([k, v]) => k !== 'notes' && v !== '');
    if (!hasAny) { setError('Renseignez au moins une valeur.'); return; }
    setSaving(true); setError('');
    try {
      await createVitalSign(admissionId, {
        bloodPressure:     form.bloodPressure || undefined,
        heartRate:         form.heartRate ? Number(form.heartRate) : undefined,
        temperature:       form.temperature ? Number(form.temperature) : undefined,
        oxygenSaturation:  form.oxygenSaturation ? Number(form.oxygenSaturation) : undefined,
        respiratoryRate:   form.respiratoryRate ? Number(form.respiratoryRate) : undefined,
        bloodGlucose:      form.bloodGlucose ? Number(form.bloodGlucose) : undefined,
        painLevel:         form.painLevel ? Number(form.painLevel) : undefined,
        notes:             form.notes || undefined,
      });
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Erreur lors de l'enregistrement.");
    } finally { setSaving(false); }
  };

  return (
    <ModalShell eyebrow="CONSTANTES" title="Nouveau relevé" onClose={onClose} maxWidth={480}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><label style={labelSt}>TENSION ARTÉRIELLE</label><input value={form.bloodPressure} onChange={e => set('bloodPressure', e.target.value)} placeholder="ex. 120/80" style={inputSt}/></div>
        <div><label style={labelSt}>FRÉQUENCE CARDIAQUE (bpm)</label><input type="number" min={0} value={form.heartRate} onChange={e => set('heartRate', e.target.value)} style={inputSt}/></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><label style={labelSt}>TEMPÉRATURE (°C)</label><input type="number" step="0.1" min={0} value={form.temperature} onChange={e => set('temperature', e.target.value)} style={inputSt}/></div>
        <div><label style={labelSt}>SATURATION SpO2 (%)</label><input type="number" min={0} max={100} value={form.oxygenSaturation} onChange={e => set('oxygenSaturation', e.target.value)} style={inputSt}/></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
        <div><label style={labelSt}>FR (/min)</label><input type="number" min={0} value={form.respiratoryRate} onChange={e => set('respiratoryRate', e.target.value)} style={inputSt}/></div>
        <div><label style={labelSt}>GLYCÉMIE</label><input type="number" step="0.1" min={0} value={form.bloodGlucose} onChange={e => set('bloodGlucose', e.target.value)} style={inputSt}/></div>
        <div><label style={labelSt}>DOULEUR (/10)</label><input type="number" min={0} max={10} value={form.painLevel} onChange={e => set('painLevel', e.target.value)} style={inputSt}/></div>
      </div>
      <div><label style={labelSt}>NOTES</label><textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/></div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Soin / tâche ───────────────────────────────────────────────────────

function CareTaskModal({ admissionId, admissionOptions, onClose, onSaved }: {
  admissionId?: string; admissionOptions?: { id: string; label: string }[];
  onClose: () => void; onSaved: () => void;
}) {
  const [selAdmission, setSelAdmission] = useState(admissionId ?? '');
  const [type, setType]               = useState<CareTaskType>('medicament');
  const [label, setLabel]             = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16));
  const [notes, setNotes]             = useState('');
  const [saving, setSaving]           = useState(false);
  const [error,  setError]            = useState('');

  const handleSave = async () => {
    if (!selAdmission) { setError('Sélectionnez un patient.'); return; }
    if (!label.trim()) { setError('La description du soin est requise.'); return; }
    if (!scheduledAt)  { setError("La date/heure planifiée est requise."); return; }
    setSaving(true); setError('');
    try {
      await createCareTask(selAdmission, { type, label: label.trim(), scheduledAt: new Date(scheduledAt).toISOString(), notes: notes || undefined });
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la création.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell eyebrow="SOINS / TÂCHES" title="Nouveau soin planifié" onClose={onClose} maxWidth={480}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
      </>}
    >
      {!admissionId && admissionOptions && (
        <div>
          <label style={labelSt}>PATIENT *</label>
          <select value={selAdmission} onChange={e => setSelAdmission(e.target.value)} style={inputSt}>
            <option value="">Sélectionner…</option>
            {admissionOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>TYPE *</label>
          <select value={type} onChange={e => setType(e.target.value as CareTaskType)} style={inputSt}>
            {TASK_TYPES.map(t => <option key={t} value={t}>{TASK_TYPE_LABEL[t]}</option>)}
          </select>
        </div>
        <div>
          <label style={labelSt}>PLANIFIÉ LE *</label>
          <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} style={inputSt}/>
        </div>
      </div>
      <div>
        <label style={labelSt}>DESCRIPTION *</label>
        <input value={label} onChange={e => setLabel(e.target.value)} placeholder="ex. Pansement post-opératoire" style={inputSt}/>
      </div>
      <div>
        <label style={labelSt}>NOTES</label>
        <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Transmission ───────────────────────────────────────────────────────

function TransmissionModal({ departments, admissionOptions, presetAdmissionId, presetDepartmentId, onClose, onSaved }: {
  departments: { _id: string; name: string }[];
  admissionOptions: { id: string; label: string; departmentId?: string }[];
  presetAdmissionId?: string; presetDepartmentId?: string;
  onClose: () => void; onSaved: () => void;
}) {
  const [departmentId, setDepartmentId] = useState(presetDepartmentId ?? '');
  const [admissionId,  setAdmissionId]  = useState(presetAdmissionId ?? '');
  const [content,      setContent]      = useState('');
  const [priority,     setPriority]     = useState<TransmissionPriority>('normale');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const handleSave = async () => {
    if (!departmentId)   { setError('Sélectionnez un service.'); return; }
    if (!content.trim()) { setError('Le contenu est requis.'); return; }
    setSaving(true); setError('');
    try {
      await createTransmission({ department: departmentId, admission: admissionId || undefined, content: content.trim(), priority });
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la création.');
    } finally { setSaving(false); }
  };

  return (
    <ModalShell eyebrow="TRANSMISSION" title="Nouvelle transmission" onClose={onClose} maxWidth={520}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Publier</Button>
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div>
          <label style={labelSt}>SERVICE *</label>
          <select value={departmentId} disabled={!!presetDepartmentId} onChange={e => { setDepartmentId(e.target.value); setAdmissionId(''); }} style={inputSt}>
            <option value="">Sélectionner…</option>
            {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label style={labelSt}>PATIENT (optionnel)</label>
          <select value={admissionId} disabled={!!presetAdmissionId} onChange={e => setAdmissionId(e.target.value)} style={inputSt}>
            <option value="">Service entier</option>
            {admissionOptions.filter(o => !departmentId || !o.departmentId || o.departmentId === departmentId).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label style={labelSt}>PRIORITÉ</label>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['normale', 'urgente'] as TransmissionPriority[]).map(p => (
            <button key={p} onClick={() => setPriority(p)} style={{
              flex: 1, padding: '9px 12px', borderRadius: 9, cursor: 'pointer', fontSize: 13, fontWeight: 600,
              border: `1.5px solid ${priority === p ? (p === 'urgente' ? 'var(--danger-400)' : 'var(--primary-400)') : 'var(--neutral-200)'}`,
              background: priority === p ? (p === 'urgente' ? 'var(--danger-50)' : 'var(--primary-50)') : 'white',
              color: priority === p ? (p === 'urgente' ? 'var(--danger-700)' : 'var(--primary-700)') : 'var(--neutral-600)',
            }}>{PRIORITY_LABEL[p]}</button>
          ))}
        </div>
      </div>
      <div>
        <label style={labelSt}>CONTENU *</label>
        <textarea value={content} onChange={e => setContent(e.target.value)} rows={4} placeholder="Informations à transmettre à l'équipe suivante…" style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Card Transmission ─────────────────────────────────────────────────────────

function TransmissionCard({ t, canDelete, onDelete, showPatient = false }: {
  t: Transmission; canDelete: boolean; onDelete: () => void; showPatient?: boolean;
}) {
  return (
    <div style={{
      padding: '14px 16px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12,
      borderLeft: t.priority === 'urgente' ? '4px solid var(--danger-500)' : '4px solid var(--neutral-200)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Badge tone="neutral" size="xs" icon="building">{t.department?.name}</Badge>
          {t.priority === 'urgente' && <Badge tone="danger" size="xs" icon="alert">Urgente</Badge>}
          {showPatient && t.admission && (
            <Badge tone="primary" size="xs">{t.admission.patient?.user?.firstName} {t.admission.patient?.user?.lastName}</Badge>
          )}
        </div>
        <span style={{ fontSize: 11.5, color: 'var(--neutral-400)', whiteSpace: 'nowrap' }}>{timeAgo(t.createdAt)}</span>
      </div>
      <div style={{ fontSize: 13.5, color: 'var(--neutral-800)', lineHeight: 1.5 }}>{t.content}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
        <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{t.author?.firstName} {t.author?.lastName}</span>
        {canDelete && (
          <button onClick={onDelete} title="Supprimer" style={{ width: 26, height: 26, borderRadius: 7, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="trash" size={11} color="var(--neutral-500)"/>
          </button>
        )}
      </div>
    </div>
  );
}

// ── Modale Fiche de soins (patient) ───────────────────────────────────────────

function PatientCareModal({ patient, canEdit, isStaffOrAdmin, currentUserId, isAdmin, onClose, onChanged }: {
  patient: NursingPatient; canEdit: boolean; isStaffOrAdmin: boolean; currentUserId: string; isAdmin: boolean;
  onClose: () => void; onChanged: () => void;
}) {
  const admission = patient.admission;
  const [subTab, setSubTab] = useState<'constantes'|'soins'|'transmissions'>('constantes');
  const [vitals,        setVitals]        = useState<VitalSign[]>([]);
  const [tasks,         setTasks]         = useState<CareTask[]>([]);
  const [transmissions, setTransmissions] = useState<Transmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [addingVital,        setAddingVital]        = useState(false);
  const [addingTask,         setAddingTask]          = useState(false);
  const [addingTransmission, setAddingTransmission]  = useState(false);

  const loadAll = useCallback(() => {
    setLoading(true);
    Promise.all([
      getVitalSigns(admission._id),
      getCareTasksForAdmission(admission._id),
      getTransmissions({ admission: admission._id }),
    ]).then(([v, t, tr]) => { setVitals(v.vitals); setTasks(t.tasks); setTransmissions(tr.transmissions); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [admission._id]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleTaskStatus = async (task: CareTask, status: CareTaskStatus) => {
    try { await updateCareTask(task._id, { status }); loadAll(); onChanged(); } catch { alert('Erreur lors de la mise à jour.'); }
  };
  const handleDeleteTask = async (task: CareTask) => {
    if (!await confirmDelete(`Supprimer "${task.label}" ?`)) return;
    try { await deleteCareTask(task._id); loadAll(); onChanged(); } catch { alert('Erreur lors de la suppression.'); }
  };
  const handleDeleteTransmission = async (t: Transmission) => {
    if (!await confirmDelete('Supprimer cette transmission ?')) return;
    try { await deleteTransmission(t._id); loadAll(); onChanged(); } catch { alert('Erreur lors de la suppression.'); }
  };

  return (
    <ModalShell
      eyebrow={`${admission.department?.name ?? ''} · ${admission.room ?? ''}`}
      title={`${admission.patient?.user?.firstName ?? ''} ${admission.patient?.user?.lastName ?? ''}`}
      onClose={onClose} maxWidth={760}
      footer={<Button variant="secondary" size="md" onClick={onClose}>Fermer</Button>}
    >
      <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 12.5, color: 'var(--neutral-600)' }}>
        {admission.motif} · Entré le {fmtDate(admission.admissionDate, false)}
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1.5px solid var(--neutral-100)' }}>
        {[
          { id: 'constantes' as const,    label: 'Constantes',    icon: 'heart' },
          { id: 'soins' as const,         label: 'Soins',         icon: 'bandage' },
          { id: 'transmissions' as const, label: 'Transmissions', icon: 'notes' },
        ].map(t => (
          <button key={t.id} onClick={() => setSubTab(t.id)} style={{
            padding: '8px 14px', border: 'none', background: 'none', cursor: 'pointer',
            fontSize: 13, fontWeight: subTab === t.id ? 700 : 500,
            color: subTab === t.id ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: subTab === t.id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <Icon name={t.icon} size={14}/>{t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 50, borderRadius: 10 }}/>)}
        </div>
      ) : (
        <>
          {subTab === 'constantes' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {canEdit && <Button variant="soft" size="sm" icon="plus" onClick={() => setAddingVital(true)} style={{ alignSelf: 'flex-start' }}>Ajouter une constante</Button>}
              {vitals.length === 0 ? <EmptyHint icon="heart" text="Aucun relevé de constantes"/> : vitals.map(v => (
                <div key={v._id} style={{ padding: '12px 14px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{fmtDate(v.recordedAt)}</span>
                    <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{v.recordedBy?.firstName} {v.recordedBy?.lastName}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {v.bloodPressure && <Badge tone="neutral" size="xs">TA {v.bloodPressure}</Badge>}
                    {v.heartRate != null && <Badge tone={vitalTone('hr', v.heartRate)} size="xs">FC {v.heartRate} bpm</Badge>}
                    {v.temperature != null && <Badge tone={vitalTone('temp', v.temperature)} size="xs">T° {v.temperature}°C</Badge>}
                    {v.oxygenSaturation != null && <Badge tone={vitalTone('spo2', v.oxygenSaturation)} size="xs">SpO2 {v.oxygenSaturation}%</Badge>}
                    {v.respiratoryRate != null && <Badge tone="neutral" size="xs">FR {v.respiratoryRate}/min</Badge>}
                    {v.bloodGlucose != null && <Badge tone="neutral" size="xs">Glycémie {v.bloodGlucose}</Badge>}
                    {v.painLevel != null && <Badge tone={vitalTone('pain', v.painLevel)} size="xs">Douleur {v.painLevel}/10</Badge>}
                  </div>
                  {v.notes && <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--neutral-600)', fontStyle: 'italic' }}>{v.notes}</div>}
                </div>
              ))}
            </div>
          )}

          {subTab === 'soins' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {canEdit && <Button variant="soft" size="sm" icon="plus" onClick={() => setAddingTask(true)} style={{ alignSelf: 'flex-start' }}>Ajouter un soin</Button>}
              {tasks.length === 0 ? <EmptyHint icon="bandage" text="Aucun soin planifié"/> : tasks.map(t => (
                <div key={t._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 12 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={TASK_TYPE_ICON[t.type]} size={16} color="var(--primary-600)"/>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{t.label}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{TASK_TYPE_LABEL[t.type]} · {fmtDate(t.scheduledAt)}</div>
                  </div>
                  <Badge tone={TASK_STATUS_TONE[t.status]} size="xs">{TASK_STATUS_LABEL[t.status]}</Badge>
                  {(canEdit || isStaffOrAdmin) && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      {canEdit && t.status === 'planifie' && (
                        <>
                          <button onClick={() => handleTaskStatus(t, 'fait')} title="Marquer fait" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--success-200)', background: 'var(--success-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Icon name="check-circle" size={13} color="var(--success-700)"/>
                          </button>
                          <button onClick={() => handleTaskStatus(t, 'manque')} title="Marquer manqué" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Icon name="x-circle" size={13} color="var(--danger-700)"/>
                          </button>
                        </>
                      )}
                      {isStaffOrAdmin && (
                        <button onClick={() => handleDeleteTask(t)} title="Supprimer" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name="trash" size={12} color="var(--neutral-500)"/>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {subTab === 'transmissions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {canEdit && <Button variant="soft" size="sm" icon="plus" onClick={() => setAddingTransmission(true)} style={{ alignSelf: 'flex-start' }}>Ajouter une transmission</Button>}
              {transmissions.length === 0 ? <EmptyHint icon="notes" text="Aucune transmission pour ce patient"/> : transmissions.map(t => (
                <TransmissionCard key={t._id} t={t} canDelete={isStaffOrAdmin && (isAdmin || t.author._id === currentUserId)} onDelete={() => handleDeleteTransmission(t)}/>
              ))}
            </div>
          )}
        </>
      )}

      {addingVital && <VitalSignModal admissionId={admission._id} onClose={() => setAddingVital(false)} onSaved={() => { loadAll(); onChanged(); }}/>}
      {addingTask  && <CareTaskModal admissionId={admission._id} onClose={() => setAddingTask(false)} onSaved={() => { loadAll(); onChanged(); }}/>}
      {addingTransmission && (
        <TransmissionModal
          departments={[{ _id: admission.department._id, name: admission.department.name }]}
          admissionOptions={[]}
          presetAdmissionId={admission._id}
          presetDepartmentId={admission.department._id}
          onClose={() => setAddingTransmission(false)}
          onSaved={() => { loadAll(); onChanged(); }}
        />
      )}
    </ModalShell>
  );
}

// ── Ligne Patient ──────────────────────────────────────────────────────────────

function PatientRow({ p, onOpen }: { p: NursingPatient; onOpen: () => void }) {
  const a = p.admission;
  const v = p.lastVitals;
  const name = `${a.patient?.user?.firstName ?? ''} ${a.patient?.user?.lastName ?? ''}`.trim();
  return (
    <div onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 14, cursor: 'pointer' }}>
      <Avatar name={name || 'PT'} size={40} src={a.patient?.user?.avatar}/>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{name}</div>
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
          {a.department?.name} · {a.room ?? '—'}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', maxWidth: 280, justifyContent: 'flex-end' }}>
        {v ? (
          <>
            {v.oxygenSaturation != null && <Badge tone={vitalTone('spo2', v.oxygenSaturation)} size="xs">SpO2 {v.oxygenSaturation}%</Badge>}
            {v.temperature != null && <Badge tone={vitalTone('temp', v.temperature)} size="xs">T° {v.temperature}°C</Badge>}
          </>
        ) : (
          <Badge tone="neutral" size="xs">Pas de relevé</Badge>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, minWidth: 90 }}>
        {p.overdueTasks > 0 && <Badge tone="danger" size="xs" icon="alert">{p.overdueTasks} en retard</Badge>}
        {p.pendingTasks > 0 && <Badge tone="info" size="xs">{p.pendingTasks} à faire</Badge>}
      </div>
      <Icon name="chevron-right" size={16} color="var(--neutral-300)"/>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function SoinsInfirmiers() {
  const { user } = useAuth();
  const canManage     = ['admin', 'staff', 'doctor'].includes(user?.role ?? '');
  const isAdmin        = user?.role === 'admin';
  const isStaffOrAdmin = ['admin', 'staff'].includes(user?.role ?? '');
  const isDoctor        = user?.role === 'doctor';

  // Un médecin ne peut gérer que les soins de ses propres patients (les autres rôles voient/gèrent tout).
  const isOwnPatient = (admission: NursingPatient['admission']) =>
    !isDoctor || admission.doctor?.user?._id === user?._id;

  const [view, setView] = useState<View>('patients');
  const [stats, setStats] = useState<NursingStats | null>(null);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);

  const [patients,       setPatients]       = useState<NursingPatient[]>([]);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [patientSearch,  setPatientSearch]  = useState('');
  const [careModalPatient, setCareModalPatient] = useState<NursingPatient | null>(null);

  const [tasks, setTasks] = useState<CareTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

  const [transmissions, setTransmissions] = useState<Transmission[]>([]);
  const [loadingTransmissions, setLoadingTransmissions] = useState(false);
  const [transDeptFilter,     setTransDeptFilter]     = useState('');
  const [transPriorityFilter, setTransPriorityFilter] = useState('all');

  const [modal, setModal] = useState<'task'|'transmission'|null>(null);

  const loadStats       = useCallback(() => { getNursingStats().then(setStats).catch(() => {}); }, []);
  const loadDepartments = useCallback(() => { getDepartments().then(r => setDepartments(r.departments)).catch(() => {}); }, []);

  const loadPatients = useCallback(() => {
    setLoadingPatients(true);
    getActiveAdmissionsForNursing(patientSearch ? { search: patientSearch } : undefined)
      .then(r => setPatients(r.patients)).catch(() => {}).finally(() => setLoadingPatients(false));
  }, [patientSearch]);

  const loadTasks = useCallback(() => {
    setLoadingTasks(true);
    getCareTasks(taskStatusFilter !== 'all' ? { status: taskStatusFilter } : undefined)
      .then(r => setTasks(r.tasks)).catch(() => {}).finally(() => setLoadingTasks(false));
  }, [taskStatusFilter]);

  const loadTransmissions = useCallback(() => {
    setLoadingTransmissions(true);
    getTransmissions({
      department: transDeptFilter || undefined,
      priority: transPriorityFilter !== 'all' ? transPriorityFilter : undefined,
    }).then(r => setTransmissions(r.transmissions)).catch(() => {}).finally(() => setLoadingTransmissions(false));
  }, [transDeptFilter, transPriorityFilter]);

  useEffect(() => { loadStats(); loadDepartments(); }, []);
  useEffect(() => { const id = setTimeout(loadPatients, 300); return () => clearTimeout(id); }, [loadPatients]);
  useEffect(() => { if (view === 'taches') loadTasks(); }, [view, loadTasks]);
  useEffect(() => { if (view === 'transmissions') loadTransmissions(); }, [view, loadTransmissions]);

  const admissionOptions = useMemo(() => patients.filter(p => isOwnPatient(p.admission)).map(p => ({
    id: p.admission._id,
    label: `${p.admission.patient?.user?.firstName ?? ''} ${p.admission.patient?.user?.lastName ?? ''} — ${p.admission.room ?? p.admission.department?.name ?? ''}`,
    departmentId: p.admission.department?._id,
  })), [patients, isDoctor, user?._id]);

  const refreshAll = () => { loadStats(); loadPatients(); if (view === 'taches') loadTasks(); if (view === 'transmissions') loadTransmissions(); };

  const handleTaskStatus = async (task: CareTask, status: CareTaskStatus) => {
    try { await updateCareTask(task._id, { status }); loadTasks(); loadStats(); } catch { alert('Erreur lors de la mise à jour.'); }
  };
  const handleDeleteTask = async (task: CareTask) => {
    if (!await confirmDelete(`Supprimer "${task.label}" ?`)) return;
    try { await deleteCareTask(task._id); loadTasks(); loadStats(); } catch { alert('Erreur lors de la suppression.'); }
  };
  const handleDeleteTransmission = async (t: Transmission) => {
    if (!await confirmDelete('Supprimer cette transmission ?')) return;
    try { await deleteTransmission(t._id); loadTransmissions(); loadStats(); } catch { alert('Erreur lors de la suppression.'); }
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Topbar */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 4 }}>MODULE</div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Soins infirmiers</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {stats && stats.transmissionsUrgent > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 10, fontSize: 12.5, fontWeight: 600, color: 'var(--danger-700)' }}>
                <Icon name="alert" size={14} color="var(--danger-600)"/>
                {stats.transmissionsUrgent} transmission{stats.transmissionsUrgent > 1 ? 's' : ''} urgente{stats.transmissionsUrgent > 1 ? 's' : ''}
              </div>
            )}
            {canManage && view === 'taches' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => setModal('task')}>Nouveau soin</Button>
            )}
            {canManage && view === 'transmissions' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => setModal('transmission')}>Nouvelle transmission</Button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {[
            { id: 'patients'      as View, label: 'Patients',      icon: 'users' },
            { id: 'taches'        as View, label: 'Soins / Tâches', icon: 'bandage' },
            { id: 'transmissions' as View, label: 'Transmissions',  icon: 'notes' },
          ].map(t => (
            <button key={t.id} onClick={() => setView(t.id)} style={{
              padding: '10px 20px', border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: view === t.id ? 700 : 500,
              color: view === t.id ? 'var(--primary-700)' : 'var(--neutral-500)',
              borderBottom: view === t.id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
              display: 'flex', alignItems: 'center', gap: 7, transition: 'all 0.15s',
            }}>
              <Icon name={t.icon} size={15}/>{t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)', padding: 24 }}>

        {/* ── Patients ── */}
        {view === 'patients' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              {[
                { label: 'Patients hospitalisés', value: stats?.activePatients ?? '—',      color: 'var(--primary-700)', bg: 'var(--primary-50)' },
                { label: "Soins prévus aujourd'hui", value: stats?.tasksToday ?? '—',         color: 'var(--info-700)',    bg: 'var(--sky-100)' },
                { label: 'Soins en retard',        value: stats?.tasksOverdue ?? '—',         color: 'var(--warning-700)', bg: 'var(--warning-50)' },
                { label: 'Transmissions urgentes (24h)', value: stats?.transmissionsUrgent ?? '—', color: 'var(--danger-700)', bg: 'var(--danger-50)' },
              ].map(s => (
                <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px', maxWidth: 360 }}>
              <Icon name="search" size={14} color="var(--neutral-400)"/>
              <input value={patientSearch} onChange={e => setPatientSearch(e.target.value)} placeholder="Rechercher un patient, une chambre…"
                style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, fontFamily: 'inherit' }}/>
            </div>

            {loadingPatients ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 70, borderRadius: 14 }}/>)}
              </div>
            ) : patients.length === 0 ? (
              <EmptyHint icon="users" text="Aucun patient hospitalisé actuellement"/>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {patients.map(p => <PatientRow key={p.admission._id} p={p} onOpen={() => setCareModalPatient(p)}/>)}
              </div>
            )}
          </div>
        )}

        {/* ── Soins / Tâches ── */}
        {view === 'taches' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <select value={taskStatusFilter} onChange={e => setTaskStatusFilter(e.target.value)}
              style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit', maxWidth: 240 }}>
              <option value="all">Tous les statuts</option>
              {(Object.keys(TASK_STATUS_LABEL) as CareTaskStatus[]).map(s => <option key={s} value={s}>{TASK_STATUS_LABEL[s]}</option>)}
            </select>

            {loadingTasks ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : tasks.length === 0 ? (
              <EmptyHint icon="bandage" text="Aucun soin trouvé"/>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Patient', 'Type', 'Soin', 'Heure prévue', 'Statut', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((t, i) => {
                      const rowCanEdit = canManage && isOwnPatient(t.admission);
                      return (
                      <tr key={t._id} style={{ borderBottom: i < tasks.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>
                          {t.admission?.patient?.user?.firstName} {t.admission?.patient?.user?.lastName}
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)', fontWeight: 400 }}>{t.admission?.department?.name}</div>
                        </td>
                        <td style={{ padding: '10px 14px' }}><Badge tone="neutral" size="xs">{TASK_TYPE_LABEL[t.type]}</Badge></td>
                        <td style={{ padding: '10px 14px', fontSize: 13 }}>{t.label}</td>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>{fmtDate(t.scheduledAt)}</td>
                        <td style={{ padding: '10px 14px' }}><Badge tone={TASK_STATUS_TONE[t.status]} size="xs">{TASK_STATUS_LABEL[t.status]}</Badge></td>
                        <td style={{ padding: '10px 14px' }}>
                          {(rowCanEdit || isStaffOrAdmin) && (
                            <div style={{ display: 'flex', gap: 4 }}>
                              {rowCanEdit && t.status === 'planifie' && (
                                <>
                                  <button onClick={() => handleTaskStatus(t, 'fait')} title="Marquer fait" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--success-200)', background: 'var(--success-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Icon name="check-circle" size={13} color="var(--success-700)"/>
                                  </button>
                                  <button onClick={() => handleTaskStatus(t, 'manque')} title="Marquer manqué" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Icon name="x-circle" size={13} color="var(--danger-700)"/>
                                  </button>
                                </>
                              )}
                              {isStaffOrAdmin && (
                                <button onClick={() => handleDeleteTask(t)} title="Supprimer" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Icon name="trash" size={12} color="var(--neutral-500)"/>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ── Transmissions ── */}
        {view === 'transmissions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select value={transDeptFilter} onChange={e => setTransDeptFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="">Tous les services</option>
                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
              <select value={transPriorityFilter} onChange={e => setTransPriorityFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="all">Toutes priorités</option>
                <option value="urgente">Urgente</option>
                <option value="normale">Normale</option>
              </select>
            </div>

            {loadingTransmissions ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 12 }}/>)}
              </div>
            ) : transmissions.length === 0 ? (
              <EmptyHint icon="notes" text="Aucune transmission trouvée"/>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {transmissions.map(t => (
                  <TransmissionCard key={t._id} t={t} showPatient canDelete={isStaffOrAdmin && (isAdmin || t.author._id === user?._id)} onDelete={() => handleDeleteTransmission(t)}/>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modales */}
      {careModalPatient && (
        <PatientCareModal patient={careModalPatient} canEdit={canManage && isOwnPatient(careModalPatient.admission)} isStaffOrAdmin={isStaffOrAdmin} isAdmin={isAdmin} currentUserId={user?._id ?? ''}
          onClose={() => setCareModalPatient(null)} onChanged={refreshAll}/>
      )}
      {modal === 'task' && (
        <CareTaskModal admissionOptions={admissionOptions} onClose={() => setModal(null)} onSaved={refreshAll}/>
      )}
      {modal === 'transmission' && (
        <TransmissionModal departments={departments} admissionOptions={admissionOptions} onClose={() => setModal(null)} onSaved={refreshAll}/>
      )}
    </div>
  );
}
