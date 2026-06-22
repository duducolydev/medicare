import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Badge, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import {
  getIncidents, createIncident, updateIncident, addAction, updateAction, deleteAction, getStats,
  type Incident, type IncidentType, type IncidentCategory, type IncidentSeverity,
  type IncidentStatus, type ActionStatus, type IncidentStats,
} from '../services/quality';
import { api } from '../services/api';
import type { Doctor } from '../types';

// ── Constantes ────────────────────────────────────────────────────────────────

const TYPE_LABEL: Record<IncidentType, string> = {
  'ei':        'Événement indésirable (EI)',
  'eig':       'EI Grave (EIG)',
  'epr':       'Événement porteur de risque',
  'near-miss': 'Presqu\'accident',
  'autre':     'Autre',
};
const TYPE_TONE: Record<IncidentType, string> = {
  'ei': 'warning', 'eig': 'danger', 'epr': 'info', 'near-miss': 'teal', 'autre': 'neutral',
};

const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  chute:          'Chute',
  medicament:     'Médicament',
  infection:      'Infection',
  materiel:       'Matériel / équipement',
  identification: 'Identitovigilance',
  communication:  'Communication',
  procedure:      'Procédure / protocole',
  autre:          'Autre',
};
const CATEGORY_ICON: Record<IncidentCategory, string> = {
  chute: 'alert', medicament: 'pill', infection: 'shield', materiel: 'settings',
  identification: 'user', communication: 'message', procedure: 'file', autre: 'more',
};

const SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  mineure:    'Mineure',
  moderee:    'Modérée',
  majeure:    'Majeure',
  critique:   'Critique',
  sentinelle: 'Sentinelle',
};
const SEVERITY_TONE: Record<IncidentSeverity, string> = {
  mineure: 'success', moderee: 'warning', majeure: 'danger', critique: 'danger', sentinelle: 'danger',
};
const SEVERITY_COLOR: Record<IncidentSeverity, string> = {
  mineure:    '#16a34a',
  moderee:    '#d97706',
  majeure:    '#dc2626',
  critique:   '#991b1b',
  sentinelle: '#4c0519',
};

const STATUS_LABEL: Record<IncidentStatus, string> = {
  'declared':       'Déclaré',
  'under-analysis': 'En analyse',
  'action-plan':    'Plan d\'action',
  'closed':         'Clôturé',
  'cancelled':      'Annulé',
};
const STATUS_TONE: Record<IncidentStatus, string> = {
  'declared': 'info', 'under-analysis': 'warning', 'action-plan': 'primary', 'closed': 'success', 'cancelled': 'neutral',
};

const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  pending:     'À faire', 'in-progress': 'En cours', completed: 'Terminé',
};
const ACTION_STATUS_TONE: Record<ActionStatus, string> = {
  pending: 'neutral', 'in-progress': 'primary', completed: 'success',
};

function fmtDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtShort(d: string | Date): string {
  return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: { label: string; value: number; icon: string; color: string; sub?: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '18px 22px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 140 }}>
      <div style={{ width: 42, height: 42, borderRadius: 11, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={19} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 3, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color, marginTop: 1, fontWeight: 600 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── Modale Nouvelle déclaration ───────────────────────────────────────────────

function NewIncidentModal({ onClose, onCreated }: { onClose: () => void; onCreated: (i: Incident) => void }) {
  const [title, setTitle]           = useState('');
  const [type, setType]             = useState<IncidentType>('ei');
  const [category, setCategory]     = useState<IncidentCategory>('chute');
  const [severity, setSeverity]     = useState<IncidentSeverity>('moderee');
  const [description, setDescription] = useState('');
  const [location, setLocation]     = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [categoryOther, setCategoryOther] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const submit = async () => {
    if (!title || !description || !location || !occurredAt) { setError('Tous les champs obligatoires doivent être renseignés.'); return; }
    if (category === 'autre' && !categoryOther.trim()) { setError('Veuillez préciser la catégorie.'); return; }
    setLoading(true); setError('');
    try {
      const i = await createIncident({ title, type, category, categoryOther: category === 'autre' ? categoryOther.trim() : undefined, severity, description, location, occurredAt, isAnonymous });
      onCreated(i);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inputSt: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 600, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '22px 26px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Déclarer un incident / événement indésirable</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={15}/>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Avertissement EIG */}
          {(type === 'eig' || severity === 'critique' || severity === 'sentinelle') && (
            <div style={{ padding: '12px 16px', background: '#fef2f2', borderRadius: 10, border: '1.5px solid #fca5a5', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <Icon name="alert" size={16} color="#dc2626"/>
              <div style={{ fontSize: 13, color: '#991b1b', lineHeight: 1.5 }}>
                <strong>Événement grave détecté.</strong> Cet incident sera signalé immédiatement à l'administration et au responsable qualité.
              </div>
            </div>
          )}

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Titre de l'incident *</label>
            <input value={title} onChange={e => setTitle(e.target.value)} style={inputSt} placeholder="Ex : Chute patient en chambre 212"/>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Type d'événement *</label>
              <select value={type} onChange={e => setType(e.target.value as IncidentType)} style={{ ...inputSt, background: 'white' }}>
                {(Object.keys(TYPE_LABEL) as IncidentType[]).map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Catégorie *</label>
              <select value={category} onChange={e => { setCategory(e.target.value as IncidentCategory); setCategoryOther(''); }} style={{ ...inputSt, background: 'white' }}>
                {(Object.keys(CATEGORY_LABEL) as IncidentCategory[]).map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </div>
          </div>

          {category === 'autre' && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Préciser la catégorie *</label>
              <input value={categoryOther} onChange={e => setCategoryOther(e.target.value)} style={inputSt} placeholder="Ex : Hygiène des mains, Violence, Gestion des déchets…" autoFocus/>
            </div>
          )}

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 8 }}>Sévérité *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(Object.keys(SEVERITY_LABEL) as IncidentSeverity[]).map(s => (
                <button key={s} onClick={() => setSeverity(s)} style={{ flex: 1, padding: '7px 6px', borderRadius: 8, border: `2px solid ${severity === s ? SEVERITY_COLOR[s] : 'var(--neutral-200)'}`, background: severity === s ? `${SEVERITY_COLOR[s]}14` : 'white', color: severity === s ? SEVERITY_COLOR[s] : 'var(--neutral-500)', fontWeight: severity === s ? 700 : 500, fontSize: 11.5, cursor: 'pointer', transition: 'all 0.15s' }}>
                  {SEVERITY_LABEL[s]}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Lieu / Service *</label>
              <input value={location} onChange={e => setLocation(e.target.value)} style={inputSt} placeholder="Ex : Chambre 214 — Cardiologie"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date & heure *</label>
              <input type="datetime-local" value={occurredAt} onChange={e => setOccurredAt(e.target.value)} style={inputSt}/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Description des faits *</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={5}
              placeholder="Décrivez les faits de manière précise et factuelle : quoi, qui, comment, conséquences observées…"
              style={{ ...inputSt, resize: 'vertical' }}/>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={isAnonymous} onChange={e => setIsAnonymous(e.target.checked)} style={{ width: 16, height: 16 }}/>
            <span style={{ fontSize: 13, color: 'var(--neutral-700)' }}>Déclaration anonyme (mon identité ne sera pas transmise)</span>
          </label>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>

        <div style={{ padding: '14px 26px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} disabled={!title || !description || !location || !occurredAt} onClick={submit}>
            Déclarer l'incident
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Ajouter action ─────────────────────────────────────────────────────

function AddActionModal({
  incidentId, staff, onClose, onSaved,
}: { incidentId: string; staff: { _id: string; firstName: string; lastName: string }[]; onClose: () => void; onSaved: (i: Incident) => void }) {
  const [description, setDescription] = useState('');
  const [responsible, setResponsible] = useState(staff[0]?._id ?? '');
  const [dueDate, setDueDate]         = useState('');
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  const submit = async () => {
    if (!description || !responsible || !dueDate) { setError('Tous les champs sont requis.'); return; }
    setLoading(true); setError('');
    try {
      const i = await addAction(incidentId, { description, responsible, dueDate });
      onSaved(i);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inputSt: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 500, boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Ajouter une action corrective</h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Action *</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} style={{ ...inputSt, resize: 'vertical' }} placeholder="Décrivez l'action corrective à mettre en œuvre…"/>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Responsable *</label>
              <select value={responsible} onChange={e => setResponsible(e.target.value)} style={{ ...inputSt, background: 'white' }}>
                {staff.map(s => <option key={s._id} value={s._id}>{s.firstName} {s.lastName}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Échéance *</label>
              <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} style={inputSt}/>
            </div>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 22px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>Ajouter</Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte incident ────────────────────────────────────────────────────────────

function IncidentCard({
  incident, isAdmin, staff, onUpdate,
}: {
  incident: Incident;
  isAdmin:  boolean;
  staff:    { _id: string; firstName: string; lastName: string }[];
  onUpdate: (updated: Incident) => void;
}) {
  const [expanded, setExpanded]     = useState(false);
  const [showActionModal, setShowActionModal] = useState(false);
  const [updatingStatus, setUpdatingStatus]   = useState(false);
  const [analysisNotes, setAnalysisNotes]     = useState(incident.analysisNotes ?? '');
  const [closureNotes, setClosureNotes]       = useState(incident.closureNotes ?? '');
  const [saving, setSaving]                   = useState(false);

  const nextStatus: Record<IncidentStatus, IncidentStatus | null> = {
    'declared':       'under-analysis',
    'under-analysis': 'action-plan',
    'action-plan':    'closed',
    'closed':         null,
    'cancelled':      null,
  };
  const nextLabel: Record<IncidentStatus, string> = {
    'declared':       'Prendre en charge',
    'under-analysis': 'Passer au plan d\'action',
    'action-plan':    'Clôturer',
    'closed':         '',
    'cancelled':      '',
  };

  const handleStatusChange = async (newStatus: IncidentStatus) => {
    setUpdatingStatus(true);
    try {
      const updated = await updateIncident(incident._id, {
        status: newStatus,
        closureNotes: newStatus === 'closed' ? closureNotes : undefined,
      });
      onUpdate(updated);
    } finally { setUpdatingStatus(false); }
  };

  const handleSaveNotes = async () => {
    setSaving(true);
    try {
      const updated = await updateIncident(incident._id, { analysisNotes });
      onUpdate(updated);
    } finally { setSaving(false); }
  };

  const handleActionStatus = async (actionId: string, status: ActionStatus) => {
    const updated = await updateAction(incident._id, actionId, { status });
    onUpdate(updated);
  };

  const handleDeleteAction = async (actionId: string) => {
    if (!window.confirm('Supprimer cette action ?')) return;
    const updated = await deleteAction(incident._id, actionId);
    onUpdate(updated);
  };

  const isCritical = incident.severity === 'critique' || incident.severity === 'sentinelle';

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${isCritical ? '#fca5a5' : 'var(--neutral-100)'}`, overflow: 'hidden', marginBottom: 10 }}>
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', background: isCritical ? '#fef2f2' : 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ width: 42, height: 42, borderRadius: 10, background: `${SEVERITY_COLOR[incident.severity]}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={CATEGORY_ICON[incident.category]} size={19} color={SEVERITY_COLOR[incident.severity]}/>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--primary-700)' }}>{incident.incidentNumber}</span>
            <Badge tone={STATUS_TONE[incident.status] as never} size="sm">{STATUS_LABEL[incident.status]}</Badge>
            <Badge tone={SEVERITY_TONE[incident.severity] as never} size="sm">{SEVERITY_LABEL[incident.severity]}</Badge>
            <Badge tone={TYPE_TONE[incident.type] as never} size="sm">{incident.type.toUpperCase()}</Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 3 }}>{incident.title}</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>
              {CATEGORY_LABEL[incident.category]}{incident.category === 'autre' && incident.categoryOther ? ` — ${incident.categoryOther}` : ''}
            </span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{incident.location}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{fmtShort(incident.occurredAt)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {incident.actions.length > 0 && (
            <span style={{ fontSize: 11.5, background: 'var(--primary-50)', color: 'var(--primary-700)', borderRadius: 6, padding: '3px 8px', fontWeight: 600 }}>
              {incident.actions.filter(a => a.status === 'completed').length}/{incident.actions.length} action{incident.actions.length > 1 ? 's' : ''}
            </span>
          )}
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="var(--neutral-400)"/>
        </div>
      </button>

      {expanded && (
        <div style={{ borderTop: `1px solid ${isCritical ? '#fecaca' : 'var(--neutral-100)'}`, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Description */}
          <div style={{ padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Description des faits</div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.7 }}>{incident.description}</p>
          </div>

          {/* Méta-infos */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {incident.patient && (
              <div style={{ padding: '6px 12px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 12.5, color: 'var(--primary-700)', fontWeight: 600 }}>
                <Icon name="user" size={12} color="var(--primary-600)"/> Patient : {incident.patient.user.firstName} {incident.patient.user.lastName}
              </div>
            )}
            {!incident.isAnonymous && (
              <div style={{ padding: '6px 12px', background: 'var(--neutral-100)', borderRadius: 8, fontSize: 12.5, color: 'var(--neutral-600)' }}>
                Déclaré par : {incident.declaredBy.firstName} {incident.declaredBy.lastName}
              </div>
            )}
            {incident.isAnonymous && (
              <div style={{ padding: '6px 12px', background: 'var(--neutral-100)', borderRadius: 8, fontSize: 12.5, color: 'var(--neutral-400)', fontStyle: 'italic' }}>
                Déclaration anonyme
              </div>
            )}
          </div>

          {/* Notes d'analyse (admin) */}
          {isAdmin && incident.status !== 'declared' && incident.status !== 'closed' && incident.status !== 'cancelled' && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>
                <Icon name="activity" size={13}/> Analyse des causes (racines)
              </label>
              <textarea value={analysisNotes} onChange={e => setAnalysisNotes(e.target.value)} rows={3}
                placeholder="Causes directes, facteurs contributifs, barrières défaillantes…"
                style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}/>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
                <Button variant="secondary" size="sm" loading={saving} onClick={handleSaveNotes}>Enregistrer l'analyse</Button>
              </div>
            </div>
          )}

          {incident.analysisNotes && (incident.status === 'closed' || !isAdmin) && (
            <div style={{ padding: '10px 14px', background: 'var(--info-50)', borderRadius: 10, border: '1px solid var(--info-200)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--info-700)', marginBottom: 5 }}>Analyse des causes</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.6 }}>{incident.analysisNotes}</p>
            </div>
          )}

          {/* Actions correctives */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="check-circle" size={14} color="var(--primary-600)"/> Actions correctives
              </div>
              {isAdmin && incident.status !== 'closed' && incident.status !== 'cancelled' && (
                <button onClick={() => setShowActionModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 7, background: 'var(--primary-50)', border: '1px solid var(--primary-200)', color: 'var(--primary-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                  <Icon name="plus" size={11}/> Ajouter
                </button>
              )}
            </div>

            {incident.actions.length === 0 ? (
              <p style={{ fontSize: 12.5, color: 'var(--neutral-400)', fontStyle: 'italic', margin: 0 }}>Aucune action corrective définie.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {incident.actions.map(action => {
                  const responsible = typeof action.responsible === 'object' ? `${action.responsible.firstName} ${action.responsible.lastName}` : '—';
                  const overdue = action.status !== 'completed' && new Date(action.dueDate) < new Date();
                  return (
                    <div key={action._id} style={{ display: 'flex', gap: 10, padding: '10px 12px', borderRadius: 9, background: action.status === 'completed' ? 'var(--success-50)' : overdue ? '#fef2f2' : 'var(--neutral-50)', border: `1px solid ${action.status === 'completed' ? 'var(--success-200)' : overdue ? '#fca5a5' : 'var(--neutral-200)'}` }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)', marginBottom: 3 }}>{action.description}</div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>👤 {responsible}</span>
                          <span style={{ fontSize: 11.5, color: overdue ? '#dc2626' : 'var(--neutral-500)', fontWeight: overdue ? 700 : 400 }}>
                            📅 {fmtShort(action.dueDate)}{overdue ? ' ⚠ dépassé' : ''}
                          </span>
                          {action.completedAt && <span style={{ fontSize: 11.5, color: 'var(--success-600)' }}>✓ {fmtShort(action.completedAt)}</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-end', flexShrink: 0 }}>
                        <Badge tone={ACTION_STATUS_TONE[action.status] as never} size="sm">{ACTION_STATUS_LABEL[action.status]}</Badge>
                        {isAdmin && action.status !== 'completed' && (
                          <button onClick={() => handleActionStatus(action._id, action.status === 'pending' ? 'in-progress' : 'completed')}
                            style={{ fontSize: 11, padding: '3px 8px', borderRadius: 5, background: 'var(--primary-600)', border: 'none', color: 'white', cursor: 'pointer', fontWeight: 600 }}>
                            {action.status === 'pending' ? 'Démarrer' : 'Terminer'}
                          </button>
                        )}
                        {isAdmin && incident.status !== 'closed' && (
                          <button onClick={() => handleDeleteAction(action._id)} style={{ fontSize: 11, padding: '3px 6px', borderRadius: 5, background: 'var(--danger-50)', border: '1px solid var(--danger-200)', color: 'var(--danger-600)', cursor: 'pointer' }}>
                            <Icon name="trash" size={10}/>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes de clôture */}
          {incident.closureNotes && (
            <div style={{ padding: '10px 14px', background: 'var(--success-50)', borderRadius: 10, border: '1px solid var(--success-200)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--success-700)', marginBottom: 4 }}>✓ Clôture — {incident.closedAt ? fmtShort(incident.closedAt) : ''}</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-700)' }}>{incident.closureNotes}</p>
            </div>
          )}

          {/* Notes de clôture (saisie admin) */}
          {isAdmin && incident.status === 'action-plan' && (
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes de clôture</label>
              <textarea value={closureNotes} onChange={e => setClosureNotes(e.target.value)} rows={2} placeholder="Synthèse des enseignements, conformité des actions…"
                style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}/>
            </div>
          )}

          {/* Bouton avancement */}
          {isAdmin && nextStatus[incident.status] && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="primary" loading={updatingStatus} icon="arrow-right"
                onClick={() => handleStatusChange(nextStatus[incident.status]!)}>
                {nextLabel[incident.status]}
              </Button>
            </div>
          )}
        </div>
      )}

      {showActionModal && (
        <AddActionModal
          incidentId={incident._id}
          staff={staff}
          onClose={() => setShowActionModal(false)}
          onSaved={updated => { onUpdate(updated); setShowActionModal(false); }}
        />
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Qualite() {
  const { user } = useAuth();
  const isAdmin  = user?.role === 'admin';

  const [tab, setTab]             = useState<'incidents' | 'dashboard'>('incidents');
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [stats, setStats]         = useState<IncidentStats | null>(null);
  const [staff, setStaff]         = useState<{ _id: string; firstName: string; lastName: string }[]>([]);
  const [loading, setLoading]     = useState(true);
  const [showNew, setShowNew]     = useState(false);
  const [filterStatus, setFilterStatus]     = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [search, setSearch]       = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getIncidents();
      setIncidents(result.incidents);
      if (isAdmin) {
        const s = await getStats();
        setStats(s);
      }
    } finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => {
    load();
    api.get('/staff').then((r: { data: { staff?: { _id: string; user: { _id: string; firstName: string; lastName: string } }[] } }) => {
      const staffData = (r.data.staff ?? []).map((s) => ({
        _id: s.user._id, firstName: s.user.firstName, lastName: s.user.lastName,
      }));
      setStaff(staffData);
    }).catch(() => {});
    // Also include doctors
    api.get('/doctors').then((r: { data: { doctors?: Doctor[] } }) => {
      setStaff(prev => {
        const docs = (r.data.doctors ?? []).map((d: Doctor) => ({
          _id: d.user._id, firstName: d.user.firstName, lastName: d.user.lastName,
        }));
        const ids = new Set(prev.map(s => s._id));
        return [...prev, ...docs.filter(d => !ids.has(d._id))];
      });
    }).catch(() => {});
  }, [load]);

  const filtered = useMemo(() => {
    let list = incidents;
    if (filterStatus)   list = list.filter(i => i.status === filterStatus);
    if (filterSeverity) list = list.filter(i => i.severity === filterSeverity);
    if (filterCategory) list = list.filter(i => i.category === filterCategory);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(i => i.title.toLowerCase().includes(q) || i.incidentNumber.toLowerCase().includes(q) || i.location.toLowerCase().includes(q));
    }
    return list;
  }, [incidents, filterStatus, filterSeverity, filterCategory, search]);

  const handleUpdate = (updated: Incident) => {
    setIncidents(prev => prev.map(i => i._id === updated._id ? updated : i));
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Topbar */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Qualité & Incidents</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Déclaration et suivi des événements indésirables</p>
        </div>
        <Button variant="primary" icon="alert" onClick={() => setShowNew(true)}>Déclarer un incident</Button>
      </div>

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', flexShrink: 0 }}>
        {(['incidents', 'dashboard'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '13px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
            fontSize: 14, fontWeight: tab === t ? 700 : 500,
            color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
          }}>
            {t === 'incidents' ? `Incidents (${incidents.length})` : 'Tableau de bord qualité'}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
        {tab === 'incidents' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Stats rapides */}
            {stats && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <StatCard label="Total" value={stats.total} icon="shield" color="var(--primary-600)"/>
                <StatCard label="À traiter" value={stats.declared} icon="inbox" color="var(--info-600)"/>
                <StatCard label="En cours" value={stats.underAnalysis + stats.actionPlan} icon="loader" color="var(--warning-600)"/>
                <StatCard label="Clôturés" value={stats.closed} icon="check-circle" color="var(--success-600)"/>
                <StatCard label="Ce mois" value={stats.last30} icon="calendar" color="var(--teal-600)"/>
              </div>
            )}

            {/* Filtres */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}/>
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher par titre, N°, lieu…"
                  style={{ width: '100%', padding: '9px 12px 9px 36px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const }}/>
              </div>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
                <option value="">Tous statuts</option>
                {(Object.keys(STATUS_LABEL) as IncidentStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)} style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
                <option value="">Toutes sévérités</option>
                {(Object.keys(SEVERITY_LABEL) as IncidentSeverity[]).map(s => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
              </select>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
                <option value="">Toutes catégories</option>
                {(Object.keys(CATEGORY_LABEL) as IncidentCategory[]).map(c => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
                <Icon name="shield" size={36} color="var(--neutral-200)"/>
                <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucun incident trouvé</p>
              </div>
            ) : (
              <div>
                {filtered.map(incident => (
                  <IncidentCard key={incident._id} incident={incident} isAdmin={isAdmin} staff={staff} onUpdate={handleUpdate}/>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'dashboard' && stats && <QualityDashboard stats={stats} incidents={incidents}/>}
        {tab === 'dashboard' && !stats && (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)', fontSize: 14 }}>
            Tableau de bord disponible pour les administrateurs uniquement.
          </div>
        )}
      </div>

      {showNew && (
        <NewIncidentModal
          onClose={() => setShowNew(false)}
          onCreated={i => { setIncidents(prev => [i, ...prev]); }}
        />
      )}
    </div>
  );
}

// ── Tableau de bord qualité ───────────────────────────────────────────────────

function QualityDashboard({ stats, incidents }: { stats: IncidentStats; incidents: Incident[] }) {
  const pendingActions = incidents.reduce((acc, i) =>
    acc + i.actions.filter(a => a.status !== 'completed').length, 0
  );
  const overdueActions = incidents.reduce((acc, i) =>
    acc + i.actions.filter(a => a.status !== 'completed' && new Date(a.dueDate) < new Date()).length, 0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Alertes prioritaires */}
      {(stats.bySeverity['critique'] > 0 || stats.bySeverity['sentinelle'] > 0 || overdueActions > 0) && (
        <div style={{ padding: '14px 18px', background: '#fef2f2', borderRadius: 12, border: '1.5px solid #fca5a5', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Icon name="alert" size={18} color="#dc2626"/>
          <div style={{ fontSize: 13.5, color: '#991b1b', lineHeight: 1.6 }}>
            <strong>Points d'attention :</strong>
            {stats.bySeverity['critique'] > 0 && <span> · {stats.bySeverity['critique']} incident(s) critique(s)</span>}
            {stats.bySeverity['sentinelle'] > 0 && <span> · {stats.bySeverity['sentinelle']} événement(s) sentinelle</span>}
            {overdueActions > 0 && <span> · {overdueActions} action(s) en retard</span>}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 18 }}>
        {/* Répartition par sévérité */}
        <Card padding={20}>
          <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700 }}>Répartition par sévérité</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(Object.keys(SEVERITY_LABEL) as IncidentSeverity[]).map(sev => {
              const count = stats.bySeverity[sev] ?? 0;
              const pct   = stats.total > 0 ? Math.round(count / stats.total * 100) : 0;
              return (
                <div key={sev} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: SEVERITY_COLOR[sev], flexShrink: 0 }}/>
                  <span style={{ fontSize: 13, flex: 1, color: 'var(--neutral-700)' }}>{SEVERITY_LABEL[sev]}</span>
                  <div style={{ flex: 2, height: 7, background: 'var(--neutral-100)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: SEVERITY_COLOR[sev], borderRadius: 4, transition: 'width 0.4s' }}/>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, minWidth: 28, textAlign: 'right', color: 'var(--neutral-800)' }}>{count}</span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Répartition par catégorie */}
        <Card padding={20}>
          <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700 }}>Répartition par catégorie</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(Object.keys(CATEGORY_LABEL) as IncidentCategory[]).filter(c => stats.byCategory[c] > 0).sort((a, b) => (stats.byCategory[b] ?? 0) - (stats.byCategory[a] ?? 0)).map(cat => {
              const count = stats.byCategory[cat] ?? 0;
              const pct   = stats.total > 0 ? Math.round(count / stats.total * 100) : 0;
              return (
                <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Icon name={CATEGORY_ICON[cat]} size={13} color="var(--primary-600)"/>
                  <span style={{ fontSize: 13, flex: 1, color: 'var(--neutral-700)' }}>{CATEGORY_LABEL[cat]}</span>
                  <div style={{ flex: 2, height: 7, background: 'var(--neutral-100)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'var(--primary-500)', borderRadius: 4 }}/>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 700, minWidth: 28, textAlign: 'right' }}>{count}</span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Statut du pipeline */}
        <Card padding={20}>
          <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700 }}>Pipeline de traitement</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Déclarés (à prendre en charge)', value: stats.declared,      color: 'var(--info-600)',    tone: 'info' as const },
              { label: 'En analyse',                    value: stats.underAnalysis,  color: 'var(--warning-600)',tone: 'warning' as const },
              { label: 'Plan d\'action en cours',       value: stats.actionPlan,     color: 'var(--primary-600)',tone: 'primary' as const },
              { label: 'Clôturés',                      value: stats.closed,         color: 'var(--success-600)',tone: 'success' as const },
            ].map(s => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 9, background: 'var(--neutral-50)' }}>
                <span style={{ width: 32, height: 32, borderRadius: 8, background: `${s.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: s.color }}>{s.value}</span>
                </span>
                <span style={{ fontSize: 13, color: 'var(--neutral-600)' }}>{s.label}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Actions correctives */}
        <Card padding={20}>
          <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700 }}>Actions correctives</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--neutral-600)' }}>Total actions</span>
              <span style={{ fontSize: 17, fontWeight: 800 }}>{incidents.reduce((acc, i) => acc + i.actions.length, 0)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--warning-50)', borderRadius: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--warning-700)' }}>En attente / en cours</span>
              <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--warning-700)' }}>{pendingActions}</span>
            </div>
            {overdueActions > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#fef2f2', borderRadius: 8, border: '1px solid #fca5a5' }}>
                <span style={{ fontSize: 13, color: '#dc2626' }}>⚠ En retard</span>
                <span style={{ fontSize: 17, fontWeight: 800, color: '#dc2626' }}>{overdueActions}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--success-50)', borderRadius: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--success-700)' }}>Terminées</span>
              <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--success-700)' }}>{incidents.reduce((acc, i) => acc + i.actions.filter(a => a.status === 'completed').length, 0)}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
