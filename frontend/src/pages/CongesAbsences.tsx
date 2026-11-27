import React, { useState, useEffect, useCallback } from 'react';
import { Badge, Button, Avatar } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { confirmAction, confirmDelete } from '../lib/confirm';
import { useDateFormatter } from '../context/SettingsContext';
import { api } from '../services/api';
import {
  getLeaveStats, getLeaveRequests, getLeaveBalances, getMyLeaveBalance,
  createLeaveRequest, updateLeaveRequest, updateLeaveStatus, deleteLeaveRequest,
  type LeaveStats, type LeaveRequest, type LeaveType, type LeaveStatus, type LeaveBalance, type LeaveBalanceEntry,
  type ShiftConflict,
} from '../services/leaves';

// ── Constantes ─────────────────────────────────────────────────────────────────

type View = 'demandes' | 'soldes';

const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  conge_paye: 'Congé payé', maladie: 'Maladie', sans_solde: 'Sans solde',
  maternite_paternite: 'Maternité / Paternité', formation: 'Formation', autre: 'Autre',
};
const LEAVE_TYPES = Object.keys(LEAVE_TYPE_LABEL) as LeaveType[];

const STATUS_LABEL: Record<LeaveStatus, string> = { en_attente: 'En attente', approuve: 'Approuvé', refuse: 'Refusé', annule: 'Annulé' };
const STATUS_TONE: Record<LeaveStatus, 'warning'|'success'|'danger'|'neutral'> = { en_attente: 'warning', approuve: 'success', refuse: 'danger', annule: 'neutral' };

function computeDays(start: string, end: string): number | null {
  if (!start || !end || end < start) return null;
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1;
}

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};

function ModalShell({ title, eyebrow, onClose, maxWidth = 480, children, footer }: {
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

// ── Modale Demande ────────────────────────────────────────────────────────────

function LeaveRequestModal({ request, staffOptions, onClose, onSaved }: {
  request: LeaveRequest | null; staffOptions?: { id: string; label: string }[];
  onClose: () => void; onSaved: () => void;
}) {
  const [staffId,   setStaffId]   = useState('');
  const [type,      setType]      = useState<LeaveType>(request?.type ?? 'conge_paye');
  const [startDate, setStartDate] = useState(request?.startDate.slice(0, 10) ?? '');
  const [endDate,   setEndDate]   = useState(request?.endDate.slice(0, 10) ?? '');
  const [reason,    setReason]    = useState(request?.reason ?? '');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const days = computeDays(startDate, endDate);

  const handleSave = async () => {
    if (!startDate || !endDate) { setError('Les dates de début et de fin sont requises.'); return; }
    if (days == null) { setError('La date de fin doit être après la date de début.'); return; }
    setSaving(true); setError('');
    try {
      if (request) {
        await updateLeaveRequest(request._id, { type, startDate, endDate, reason: reason || undefined });
      } else {
        await createLeaveRequest({ type, startDate, endDate, reason: reason || undefined, staffId: staffId || undefined });
      }
      onSaved(); onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? "Erreur lors de l'enregistrement.");
    } finally { setSaving(false); }
  };

  return (
    <ModalShell eyebrow="CONGÉS & ABSENCES" title={request ? 'Modifier la demande' : 'Nouvelle demande de congé'} onClose={onClose}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
      </>}
    >
      {!request && staffOptions && (
        <div>
          <label style={labelSt}>POUR <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(vous-même par défaut)</span></label>
          <select value={staffId} onChange={e => setStaffId(e.target.value)} style={inputSt}>
            <option value="">Moi-même</option>
            {staffOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </div>
      )}
      <div>
        <label style={labelSt}>TYPE *</label>
        <select value={type} onChange={e => setType(e.target.value as LeaveType)} style={inputSt}>
          {LEAVE_TYPES.map(t => <option key={t} value={t}>{LEAVE_TYPE_LABEL[t]}</option>)}
        </select>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><label style={labelSt}>DU *</label><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={inputSt}/></div>
        <div><label style={labelSt}>AU *</label><input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={inputSt}/></div>
      </div>
      {days != null && <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>{days} jour{days > 1 ? 's' : ''}</div>}
      <div>
        <label style={labelSt}>MOTIF <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(optionnel)</span></label>
        <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Modale Validation ──────────────────────────────────────────────────────────

function ReviewModal({ request, action, onClose, onSaved }: {
  request: LeaveRequest; action: 'approuve' | 'refuse'; onClose: () => void; onSaved: () => void;
}) {
  const { fmtDate } = useDateFormatter();
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const [conflicts, setConflicts] = useState<ShiftConflict[] | null>(null);

  const handleSave = async () => {
    setSaving(true); setError('');
    try {
      const { shiftConflicts } = await updateLeaveStatus(request._id, action, note || undefined);
      onSaved();
      // Le congé est validé : on signale les gardes restées planifiées
      // sur la période, qui doivent être réaffectées dans le Planning.
      if (shiftConflicts && shiftConflicts.length > 0) {
        setConflicts(shiftConflicts);
        return;   // la fenêtre reste ouverte pour afficher l'avertissement
      }
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors de la validation.');
    } finally { setSaving(false); }
  };

  // Congé approuvé, mais des gardes restent planifiées sur la période
  if (conflicts) {
    return (
      <ModalShell eyebrow="CONGÉ APPROUVÉ" title="Gardes à réaffecter" onClose={onClose} maxWidth={460}
        footer={<Button variant="primary" size="md" onClick={onClose}>J'ai compris</Button>}
      >
        <div style={{ padding: '10px 14px', background: 'var(--success-50)', color: 'var(--success-700)', borderRadius: 8, fontSize: 13 }}>
          Le congé de <strong>{request.staff.firstName} {request.staff.lastName}</strong> a bien été approuvé.
        </div>
        <div style={{ padding: '12px 14px', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: 10, fontSize: 13, color: '#92400E' }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>
            {conflicts.length === 1 ? '1 garde reste planifiée' : `${conflicts.length} gardes restent planifiées`} pendant ce congé :
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            {conflicts.map((c, i) => (
              <li key={i}>{c.date} — {c.type} ({c.startTime}–{c.endTime})</li>
            ))}
          </ul>
          <div style={{ marginTop: 8 }}>Réaffectez-les depuis le module Planning.</div>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell eyebrow="VALIDATION" title={action === 'approuve' ? 'Approuver la demande' : 'Refuser la demande'} onClose={onClose} maxWidth={440}
      footer={<>
        <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
        <Button variant={action === 'approuve' ? 'primary' : 'danger'} size="md" loading={saving} onClick={handleSave}>
          {action === 'approuve' ? 'Approuver' : 'Refuser'}
        </Button>
      </>}
    >
      <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, fontSize: 13 }}>
        <strong>{request.staff.firstName} {request.staff.lastName}</strong> · {LEAVE_TYPE_LABEL[request.type]} · {fmtDate(request.startDate)} → {fmtDate(request.endDate)} ({request.days}j)
      </div>
      <div>
        <label style={labelSt}>NOTE {action === 'refuse' ? '(motif du refus)' : '(optionnel)'}</label>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} style={{ ...inputSt, resize: 'vertical' }}/>
      </div>
      {error && <div style={{ padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}
    </ModalShell>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function CongesAbsences() {
  const { user } = useAuth();
  const { fmtDate } = useDateFormatter();
  const isAdmin        = user?.role === 'admin';
  const isStaffOrAdmin = ['admin', 'staff'].includes(user?.role ?? '');

  const [view, setView] = useState<View>('demandes');
  const [stats, setStats] = useState<LeaveStats | null>(null);

  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter,   setTypeFilter]   = useState('all');

  const [balances, setBalances] = useState<LeaveBalanceEntry[]>([]);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [myBalance, setMyBalance] = useState<LeaveBalance | null>(null);

  const [staffOptions, setStaffOptions] = useState<{ id: string; label: string }[]>([]);

  const [modal, setModal] = useState<'request' | null>(null);
  const [editTarget,   setEditTarget]   = useState<LeaveRequest | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{ request: LeaveRequest; action: 'approuve' | 'refuse' } | null>(null);

  const loadStats = useCallback(() => { getLeaveStats().then(setStats).catch(() => {}); }, []);

  const loadRequests = useCallback(() => {
    setLoadingRequests(true);
    getLeaveRequests({ status: statusFilter !== 'all' ? statusFilter : undefined, type: typeFilter !== 'all' ? typeFilter : undefined })
      .then(r => setRequests(r.requests)).catch(() => {}).finally(() => setLoadingRequests(false));
  }, [statusFilter, typeFilter]);

  const loadBalances  = useCallback(() => { setLoadingBalances(true); getLeaveBalances().then(r => setBalances(r.balances)).catch(() => {}).finally(() => setLoadingBalances(false)); }, []);
  const loadMyBalance = useCallback(() => { getMyLeaveBalance().then(setMyBalance).catch(() => {}); }, []);

  useEffect(() => { loadStats(); loadMyBalance(); }, []);
  useEffect(() => { loadRequests(); }, [loadRequests]);
  useEffect(() => { if (view === 'soldes' && isStaffOrAdmin && balances.length === 0) loadBalances(); }, [view]);
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/planning/staff').then(r => {
      const opts = [
        ...r.data.doctors.map((d: any) => ({ id: d._id, label: `Dr ${d.firstName} ${d.lastName}` })),
        ...r.data.staff.map((s: any) => ({ id: s._id, label: `${s.firstName} ${s.lastName}` })),
      ];
      setStaffOptions(opts);
    }).catch(() => {});
  }, [isAdmin]);

  const refreshAll = () => { loadStats(); loadRequests(); loadMyBalance(); if (view === 'soldes') loadBalances(); };

  const handleCancel = async (r: LeaveRequest) => {
    if (!await confirmAction({ title: `Annuler la demande de ${r.staff.firstName} ${r.staff.lastName} ?`, confirmLabel: 'Annuler la demande', danger: true })) return;
    try { await updateLeaveRequest(r._id, { status: 'annule' }); refreshAll(); }
    catch (e: any) { alert(e?.response?.data?.message ?? "Erreur lors de l'annulation."); }
  };
  const handleDelete = async (r: LeaveRequest) => {
    if (!await confirmDelete('Supprimer définitivement cette demande ?')) return;
    try { await deleteLeaveRequest(r._id); refreshAll(); } catch { alert('Erreur lors de la suppression.'); }
  };

  const today = new Date(); today.setHours(0, 0, 0, 0);

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* Topbar */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 4 }}>MODULE</div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Congés & Absences</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {stats && stats.pending > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: 'var(--warning-50)', border: '1px solid var(--warning-200)', borderRadius: 10, fontSize: 12.5, fontWeight: 600, color: 'var(--warning-700)' }}>
                <Icon name="clock" size={14} color="var(--warning-600)"/>
                {stats.pending} demande{stats.pending > 1 ? 's' : ''} en attente
              </div>
            )}
            {view === 'demandes' && (
              <Button variant="primary" size="md" icon="plus" onClick={() => { setEditTarget(null); setModal('request'); }}>Nouvelle demande</Button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0 }}>
          {[
            { id: 'demandes' as View, label: 'Demandes', icon: 'clock' },
            { id: 'soldes'   as View, label: 'Soldes',   icon: 'chart-bar' },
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

        {/* ── Demandes ── */}
        {view === 'demandes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 12 }}>
              {[
                { label: 'Demandes en attente',     value: stats?.pending ?? '—',           color: 'var(--warning-700)', bg: 'var(--warning-50)' },
                { label: "En congé aujourd'hui",     value: stats?.onLeaveToday ?? '—',      color: 'var(--primary-700)', bg: 'var(--primary-50)' },
                { label: 'Approuvés ce mois',        value: stats?.approvedThisMonth ?? '—', color: 'var(--success-700)', bg: 'var(--success-50)' },
              ].map(s => (
                <div key={s.label} style={{ flex: 1, padding: '14px 18px', background: s.bg, borderRadius: 12 }}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="all">Tous les statuts</option>
                {(Object.keys(STATUS_LABEL) as LeaveStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
                style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white', fontFamily: 'inherit' }}>
                <option value="all">Tous les types</option>
                {LEAVE_TYPES.map(t => <option key={t} value={t}>{LEAVE_TYPE_LABEL[t]}</option>)}
              </select>
            </div>

            {loadingRequests ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : requests.length === 0 ? (
              <EmptyHint icon="clock" text="Aucune demande de congé trouvée"/>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Employé', 'Type', 'Période', 'Jours', 'Statut', 'Actions'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((r, i) => {
                      const isOwner    = r.staff._id === user?._id;
                      const canEditRow = (isOwner || isAdmin) && r.status === 'en_attente';
                      const canCancel  = (isOwner || isAdmin) && (r.status === 'en_attente' || (r.status === 'approuve' && new Date(r.endDate) >= today));
                      const canReview  = isAdmin && r.status === 'en_attente';
                      return (
                        <tr key={r._id} style={{ borderBottom: i < requests.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <Avatar name={`${r.staff.firstName} ${r.staff.lastName}`} size={28}/>
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 600 }}>{r.staff.firstName} {r.staff.lastName}</div>
                                <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{r.staff.role === 'doctor' ? 'Médecin' : 'Personnel'}</div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px' }}><Badge tone="neutral" size="xs">{LEAVE_TYPE_LABEL[r.type]}</Badge></td>
                          <td style={{ padding: '10px 14px', fontSize: 12.5, whiteSpace: 'nowrap' }}>{fmtDate(r.startDate)} → {fmtDate(r.endDate)}</td>
                          <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 700 }}>{r.days}j</td>
                          <td style={{ padding: '10px 14px' }}>
                            <Badge tone={STATUS_TONE[r.status]} size="xs">{STATUS_LABEL[r.status]}</Badge>
                            {r.status !== 'en_attente' && r.reviewNote && (
                              <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', marginTop: 3, maxWidth: 180 }}>{r.reviewNote}</div>
                            )}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {canReview && (
                                <>
                                  <button onClick={() => setReviewTarget({ request: r, action: 'approuve' })} title="Approuver" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--success-200)', background: 'var(--success-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Icon name="check-circle" size={13} color="var(--success-700)"/>
                                  </button>
                                  <button onClick={() => setReviewTarget({ request: r, action: 'refuse' })} title="Refuser" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--danger-200)', background: 'var(--danger-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <Icon name="x-circle" size={13} color="var(--danger-700)"/>
                                  </button>
                                </>
                              )}
                              {canEditRow && (
                                <button onClick={() => { setEditTarget(r); setModal('request'); }} title="Modifier" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Icon name="edit" size={12} color="var(--neutral-600)"/>
                                </button>
                              )}
                              {canCancel && (
                                <button onClick={() => handleCancel(r)} title="Annuler la demande" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--warning-200)', background: 'var(--warning-50)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Icon name="x" size={12} color="var(--warning-700)"/>
                                </button>
                              )}
                              {isAdmin && (
                                <button onClick={() => handleDelete(r)} title="Supprimer" style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Icon name="trash" size={12} color="var(--neutral-500)"/>
                                </button>
                              )}
                            </div>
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

        {/* ── Soldes ── */}
        {view === 'soldes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: '10px 14px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 10, fontSize: 12.5, color: 'var(--neutral-500)' }}>
              Quota annuel de congé payé : <strong>30 jours/an</strong> par employé. Les autres types de congé (maladie, sans solde, formation, maternité/paternité) ne sont pas décomptés d'un quota.
            </div>

            {!isStaffOrAdmin ? (
              myBalance ? (
                <div style={{ maxWidth: 360, padding: '18px 20px', background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 14 }}>
                  <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginBottom: 6 }}>Mon solde {myBalance.year}</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary-700)' }}>{myBalance.remaining}<span style={{ fontSize: 14, color: 'var(--neutral-400)', fontWeight: 500 }}> / {myBalance.quota} jours restants</span></div>
                  <div style={{ height: 8, background: 'var(--neutral-100)', borderRadius: 4, marginTop: 12, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(100, (myBalance.used / myBalance.quota) * 100)}%`, background: 'var(--primary-500)' }}/>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 6 }}>{myBalance.used} jour{myBalance.used > 1 ? 's' : ''} pris cette année</div>
                </div>
              ) : <EmptyHint icon="chart-bar" text="Solde indisponible"/>
            ) : loadingBalances ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10 }}/>)}
              </div>
            ) : balances.length === 0 ? (
              <EmptyHint icon="chart-bar" text="Aucun membre du personnel trouvé"/>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)', borderBottom: '1.5px solid var(--neutral-100)' }}>
                      {['Employé', 'Pris', 'Restant', 'Quota'].map(h => (
                        <th key={h} style={{ padding: '11px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em' }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {balances.map((b, i) => (
                      <tr key={b.staff._id} style={{ borderBottom: i < balances.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                        <td style={{ padding: '10px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Avatar name={`${b.staff.firstName} ${b.staff.lastName}`} size={28}/>
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 600 }}>{b.staff.firstName} {b.staff.lastName}</div>
                              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{b.staff.role === 'doctor' ? 'Médecin' : 'Personnel'}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: 13 }}>{b.used}j</td>
                        <td style={{ padding: '10px 14px', fontSize: 14, fontWeight: 800, color: b.remaining === 0 ? 'var(--danger-700)' : 'var(--primary-700)' }}>{b.remaining}j</td>
                        <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)' }}>{b.quota}j</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modales */}
      {modal === 'request' && (
        <LeaveRequestModal request={editTarget} staffOptions={!editTarget ? staffOptions : undefined}
          onClose={() => { setModal(null); setEditTarget(null); }} onSaved={refreshAll}/>
      )}
      {reviewTarget && (
        <ReviewModal request={reviewTarget.request} action={reviewTarget.action} onClose={() => setReviewTarget(null)} onSaved={refreshAll}/>
      )}
    </div>
  );
}
