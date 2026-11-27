import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Badge, Avatar, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getLabTests, getLabRequests, createLabRequest, updateLabRequestStatus,
  saveTestResults, cancelLabRequest,
  createLabTest, updateLabTest,
  type LabTest, type LabRequest, type LabRequestStatus,
  type LabUrgency, type LabCategory, type TestResultInput,
} from '../services/laboratory';
import { adminGetAllPatients }     from '../services/patients';
import { api }                     from '../services/api';
import type { Patient, Doctor }    from '../types';

// ── Constantes ────────────────────────────────────────────────────────────────

const CATEGORY_LABEL: Record<LabCategory, string> = {
  hematologie:   'Hématologie',
  biochimie:     'Biochimie',
  microbiologie: 'Microbiologie',
  immunologie:   'Immunologie',
  hormonologie:  'Hormonologie',
  coagulation:   'Coagulation',
  urologie:      'Urologie',
  parasitologie: 'Parasitologie',
  autre:         'Autre',
};

const CATEGORY_ICON: Record<LabCategory, string> = {
  hematologie:   'activity',
  biochimie:     'flask',
  microbiologie: 'zap',
  immunologie:   'shield',
  hormonologie:  'trending-up',
  coagulation:   'droplet',
  urologie:      'filter',
  parasitologie: 'search',
  autre:         'more',
};

const CATEGORY_COLOR: Record<LabCategory, string> = {
  hematologie:   'danger',
  biochimie:     'primary',
  microbiologie: 'warning',
  immunologie:   'teal',
  hormonologie:  'info',
  coagulation:   'info',
  urologie:      'success',
  parasitologie: 'neutral',
  autre:         'neutral',
};

const STATUS_LABEL: Record<LabRequestStatus, string> = {
  'requested':        'Reçue',
  'sample-collected': 'Collecte faite',
  'in-progress':      'En cours',
  'completed':        'Terminée',
  'cancelled':        'Annulée',
};

const STATUS_TONE: Record<LabRequestStatus, string> = {
  'requested':        'info',
  'sample-collected': 'warning',
  'in-progress':      'primary',
  'completed':        'success',
  'cancelled':        'danger',
};

const URGENCY_LABEL: Record<LabUrgency, string> = {
  routine: 'Routine',
  urgent:  'Urgent',
  stat:    'STAT',
};

const URGENCY_TONE: Record<LabUrgency, string> = {
  routine: 'neutral',
  urgent:  'warning',
  stat:    'danger',
};

const STATUS_STEPS: LabRequestStatus[] = ['requested', 'sample-collected', 'in-progress', 'completed'];

const FLAG_COLOR: Record<string, string> = {
  H: 'var(--danger-600)', HH: 'var(--danger-700)',
  L: 'var(--info-600)',   LL: 'var(--info-700)',
  POS: 'var(--danger-600)', NEG: 'var(--success-600)',
};


// ── Carte demande (liste gauche) ──────────────────────────────────────────────

function RequestCard({
  request, selected, onClick,
}: { request: LabRequest; selected: boolean; onClick: () => void }) {
  const { fmtDate } = useDateFormatter();
  const patName = `${request.patient.user.firstName} ${request.patient.user.lastName}`;
  const abnormCount = request.tests.filter(t => t.result?.isAbnormal).length;

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', gap: 14, padding: '14px 16px', borderRadius: 12, textAlign: 'left', width: '100%',
        background: selected ? 'var(--primary-50)' : 'white',
        border: `1.5px solid ${selected ? 'var(--primary-300)' : 'var(--neutral-100)'}`,
        cursor: 'pointer', transition: 'border-color 0.15s, background 0.15s',
        boxShadow: selected ? '0 0 0 2px var(--primary-100)' : '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      {/* Urgency dot */}
      <div style={{
        width: 42, height: 42, borderRadius: 11, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `var(--${URGENCY_TONE[request.urgency]}-50)`,
        color: `var(--${URGENCY_TONE[request.urgency]}-600)`,
      }}>
        <Icon name="flask" size={18}/>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
          <span style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>{patName}</span>
          {request.urgency !== 'routine' && (
            <Badge tone={URGENCY_TONE[request.urgency] as never} size="xs">{URGENCY_LABEL[request.urgency]}</Badge>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {request.requestNumber} · {request.tests.length} analyse{request.tests.length > 1 ? 's' : ''}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <Badge tone={STATUS_TONE[request.status] as never} size="xs">{STATUS_LABEL[request.status]}</Badge>
          {abnormCount > 0 && (
            <Badge tone="danger" size="xs" icon="alert">{abnormCount} anormaux</Badge>
          )}
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'var(--neutral-400)', flexShrink: 0, alignSelf: 'flex-start', paddingTop: 2 }}>
        {fmtDate(request.createdAt)}
      </div>
    </button>
  );
}

// ── Panneau de détail ─────────────────────────────────────────────────────────

function RequestDetail({
  request,
  onClose,
  onUpdate,
  onEnterResults,
}: {
  request:        LabRequest;
  onClose:        () => void;
  onUpdate:       (r: LabRequest) => void;
  onEnterResults: () => void;
}) {
  const { fmtDateTime: fmtDatetime } = useDateFormatter();
  const { user } = useAuth();
  const { canEdit } = usePermissions();
  const isAdmin  = user?.role === 'admin';
  const isStaff  = user?.role === 'staff';
  // Avancer une demande dépend du droit de modification sur le Laboratoire
  const canUpdateStatus = canEdit('laboratoire');
  const canEnterResults = isAdmin || isStaff;

  const [actioning, setActioning] = useState(false);

  const patName = `${request.patient.user.firstName} ${request.patient.user.lastName}`;
  const drName  = `Dr. ${request.doctor.user.firstName} ${request.doctor.user.lastName}`;
  const completedCount = request.tests.filter(t => t.status === 'completed').length;

  const handleStatusChange = async (newStatus: string) => {
    setActioning(true);
    try {
      const r = await updateLabRequestStatus(request._id, { status: newStatus });
      onUpdate(r.request);
    } catch { /* toast? */ }
    finally { setActioning(false); }
  };

  const handleCancel = async () => {
    if (!confirm('Annuler cette demande ?')) return;
    setActioning(true);
    try {
      await cancelLabRequest(request._id);
      onUpdate({ ...request, status: 'cancelled' });
    } catch { }
    finally { setActioning(false); }
  };

  const stepIndex = STATUS_STEPS.indexOf(request.status as any);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'white', borderLeft: '1px solid var(--neutral-100)' }}>

      {/* Header */}
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 3 }}>DEMANDE D'ANALYSES</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 800, color: 'var(--primary-700)' }}>{request.requestNumber}</span>
              <Badge tone={URGENCY_TONE[request.urgency] as never} size="sm">{URGENCY_LABEL[request.urgency]}</Badge>
              <Badge tone={STATUS_TONE[request.status] as never} size="sm">{STATUS_LABEL[request.status]}</Badge>
            </div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        {/* Patient + Doctor */}
        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          <div style={{ flex: 1, display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
            <Avatar name={patName} size={36}/>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{patName}</div>
              {request.patient.patientId && (
                <div style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'var(--font-mono)' }}>{request.patient.patientId}</div>
              )}
            </div>
          </div>
          <div style={{ flex: 1, display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', background: 'var(--primary-50)', borderRadius: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 9, background: 'var(--primary-100)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="stethoscope" size={16} color="var(--primary-700)"/>
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-800)' }}>{drName}</div>
              <div style={{ fontSize: 11, color: 'var(--primary-500)' }}>{request.doctor.specialty}</div>
            </div>
          </div>
        </div>

        {/* Timeline statut */}
        {request.status !== 'cancelled' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 14 }}>
            {STATUS_STEPS.map((s, i) => {
              const done   = i <= stepIndex;
              const active = i === stepIndex;
              return (
                <React.Fragment key={s}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 1 }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: done ? (active ? 'var(--primary-600)' : 'var(--success-500)') : 'var(--neutral-100)',
                      border: active ? '2px solid var(--primary-400)' : 'none',
                      boxShadow: active ? '0 0 0 3px var(--primary-100)' : 'none',
                    }}>
                      {done && !active
                        ? <Icon name="check" size={13} color="white"/>
                        : <Icon name="circle" size={8} color={active ? 'white' : 'var(--neutral-300)'}/>
                      }
                    </div>
                    <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, color: active ? 'var(--primary-700)' : (done ? 'var(--success-600)' : 'var(--neutral-400)'), textAlign: 'center', lineHeight: 1.2 }}>
                      {STATUS_LABEL[s]}
                    </span>
                  </div>
                  {i < STATUS_STEPS.length - 1 && (
                    <div style={{ height: 2, flex: 1, marginBottom: 18, background: i < stepIndex ? 'var(--success-300)' : 'var(--neutral-100)' }}/>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* Actions */}
        {request.status !== 'cancelled' && request.status !== 'completed' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {request.status === 'requested' && canUpdateStatus && (
              <Button variant="secondary" size="sm" onClick={() => handleStatusChange('sample-collected')} loading={actioning}>
                Marquer collecte faite
              </Button>
            )}
            {request.status === 'sample-collected' && canEnterResults && (
              <Button variant="primary" size="sm" onClick={onEnterResults} icon="edit">
                Saisir résultats
              </Button>
            )}
            {request.status === 'in-progress' && canEnterResults && (
              <Button variant="primary" size="sm" onClick={onEnterResults} icon="edit">
                Saisir résultats
              </Button>
            )}
            {request.status === 'in-progress' && completedCount === request.tests.length && canUpdateStatus && (
              <Button variant="primary" size="sm" onClick={() => handleStatusChange('completed')}>
                Marquer terminée
              </Button>
            )}
            {isAdmin && (
              <Button variant="danger" size="sm" onClick={handleCancel} loading={actioning}>
                Annuler
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Corps */}
      <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>

        {/* Info clinique */}
        {request.clinicalInfo && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>CONTEXTE CLINIQUE</div>
            <div style={{ fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.6, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
              {request.clinicalInfo}
            </div>
          </div>
        )}

        {/* Liste des tests */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 10 }}>
            ANALYSES PRESCRITES — {completedCount}/{request.tests.length} terminées
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {request.tests.map((item, i) => {
              const t = item.test;
              const r = item.result;
              return (
                <div key={i} style={{
                  borderRadius: 12, border: `1.5px solid ${r?.isAbnormal ? 'var(--danger-200)' : (item.status === 'completed' ? 'var(--success-200)' : 'var(--neutral-150)')}`,
                  background: r?.isAbnormal ? 'var(--danger-50)' : (item.status === 'completed' ? 'var(--success-50)' : 'var(--neutral-50)'),
                  overflow: 'hidden',
                }}>
                  {/* En-tête test */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}>
                    <div style={{
                      width: 34, height: 34, borderRadius: 9, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-100)`,
                      color: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-600)`,
                    }}>
                      <Icon name={CATEGORY_ICON[t?.category ?? 'autre']} size={15}/>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700 }}>{t?.name ?? '—'}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, padding: '1px 6px', borderRadius: 5, background: 'rgba(0,0,0,0.06)', color: 'var(--neutral-600)' }}>{t?.code}</span>
                      </div>
                      {t?.normalRange?.text && (
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 2 }}>
                          Réf : {t.normalRange.text}
                        </div>
                      )}
                    </div>
                    <div>
                      {item.status === 'completed'
                        ? <Badge tone={r?.isAbnormal ? 'danger' : 'success'} size="xs">{r?.isAbnormal ? 'Anormal' : 'Normal'}</Badge>
                        : <Badge tone="neutral" size="xs">En attente</Badge>
                      }
                    </div>
                  </div>

                  {/* Résultat */}
                  {r && (
                    <div style={{ borderTop: `1px solid ${r.isAbnormal ? 'var(--danger-200)' : 'var(--success-200)'}`, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em' }}>RÉSULTAT</span>
                        {r.flag && (
                          <span style={{ fontSize: 12, fontWeight: 800, color: FLAG_COLOR[r.flag] ?? 'var(--neutral-700)', padding: '1px 7px', borderRadius: 5, background: `${FLAG_COLOR[r.flag]}18` }}>
                            {r.flag}
                          </span>
                        )}
                        <span style={{ fontSize: 15, fontWeight: 800, color: r.isAbnormal ? 'var(--danger-700)' : 'var(--success-700)', flex: 1 }}>
                          {r.value} {t?.unit && !r.value.includes(t.unit) ? <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--neutral-500)' }}>{t.unit}</span> : null}
                        </span>
                      </div>
                      {r.comment && (
                        <div style={{ fontSize: 12, color: 'var(--neutral-600)', fontStyle: 'italic', paddingLeft: 2 }}>
                          💬 {r.comment}
                        </div>
                      )}
                      {r.enteredBy && (
                        <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>
                          Saisi par {r.enteredBy.firstName} {r.enteredBy.lastName} · {r.enteredAt ? fmtDatetime(r.enteredAt) : '—'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Méta */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--neutral-500)', borderTop: '1px solid var(--neutral-100)', paddingTop: 14 }}>
          <div><span style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>Prescrit par :</span> {request.requestedBy?.firstName} {request.requestedBy?.lastName} · {fmtDatetime(request.createdAt)}</div>
          {request.sampleCollectedAt && (
            <div><span style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>Collecte :</span> {fmtDatetime(request.sampleCollectedAt)}</div>
          )}
          {request.completedAt && (
            <div><span style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>Terminé :</span> {fmtDatetime(request.completedAt)}</div>
          )}
          {request.notes && (
            <div><span style={{ fontWeight: 600, color: 'var(--neutral-700)' }}>Notes :</span> {request.notes}</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modal : Saisie des résultats ──────────────────────────────────────────────

function EnterResultsModal({
  request,
  onClose,
  onSaved,
}: {
  request:  LabRequest;
  onClose:  () => void;
  onSaved:  (r: LabRequest) => void;
}) {
  const pendingTests = request.tests.map((t, i) => ({ ...t, index: i })).filter(t => t.status === 'pending');

  const [rows, setRows] = useState<Record<number, {
    value: string; numericValue: string; isAbnormal: boolean; flag: string; comment: string;
  }>>(
    Object.fromEntries(pendingTests.map(t => [t.index, { value: '', numericValue: '', isAbnormal: false, flag: '', comment: '' }]))
  );
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const handleSave = async () => {
    const results: TestResultInput[] = pendingTests
      .filter(t => rows[t.index]?.value?.trim())
      .map(t => ({
        testIndex:    t.index,
        value:        rows[t.index].value.trim(),
        numericValue: rows[t.index].numericValue ? parseFloat(rows[t.index].numericValue) : undefined,
        isAbnormal:   rows[t.index].isAbnormal,
        flag:         (rows[t.index].flag || undefined) as any,
        comment:      rows[t.index].comment.trim() || undefined,
      }));

    if (results.length === 0) { setError('Saisir au moins un résultat.'); return; }

    setSaving(true);
    try {
      const saved = await saveTestResults(request._id, results);
      onSaved(saved.request);
      onClose();
    } catch { setError('Erreur lors de la sauvegarde.'); }
    finally  { setSaving(false); }
  };

  const FLAGS = ['', 'H', 'HH', 'L', 'LL', 'POS', 'NEG'];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 640, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>

        {/* Header modal */}
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em' }}>SAISIE DES RÉSULTATS</div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{request.requestNumber}</div>
            </div>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14}/>
            </button>
          </div>
        </div>

        {/* Tests */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
          {pendingTests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--neutral-500)' }}>
              Tous les résultats ont déjà été saisis.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {pendingTests.map(item => {
                const t   = item.test;
                const row = rows[item.index] ?? { value: '', numericValue: '', isAbnormal: false, flag: '', comment: '' };
                const set = (k: keyof typeof row, v: string | boolean) =>
                  setRows(prev => ({ ...prev, [item.index]: { ...prev[item.index], [k]: v } }));

                return (
                  <div key={item.index} style={{ border: '1.5px solid var(--neutral-150)', borderRadius: 12, overflow: 'hidden' }}>
                    {/* Test header */}
                    <div style={{ padding: '12px 14px', background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-100)`,
                        color: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-600)`,
                      }}>
                        <Icon name="flask" size={14}/>
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{t?.name}</div>
                        {t?.normalRange?.text && (
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Réf : {t.normalRange.text}</div>
                        )}
                      </div>
                      {t?.unit && (
                        <span style={{ marginLeft: 'auto', fontSize: 12, fontFamily: 'var(--font-mono)', background: 'var(--neutral-150)', padding: '3px 8px', borderRadius: 6, color: 'var(--neutral-600)' }}>
                          {t.unit}
                        </span>
                      )}
                    </div>

                    {/* Inputs */}
                    <div style={{ padding: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEUR DU RÉSULTAT *</label>
                        <input
                          value={row.value}
                          onChange={e => set('value', e.target.value)}
                          placeholder={`ex. 14.2 ${t?.unit ?? ''}`}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEUR NUMÉRIQUE</label>
                        <input
                          type="number" value={row.numericValue}
                          onChange={e => set('numericValue', e.target.value)}
                          placeholder="optionnel"
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>FLAG</label>
                        <select
                          value={row.flag}
                          onChange={e => { set('flag', e.target.value); if (e.target.value && e.target.value !== '') set('isAbnormal', true); }}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: 'white' }}
                        >
                          {FLAGS.map(f => <option key={f} value={f}>{f || '— Aucun —'}</option>)}
                        </select>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 22 }}>
                        <input
                          type="checkbox" id={`abn-${item.index}`}
                          checked={row.isAbnormal}
                          onChange={e => set('isAbnormal', e.target.checked)}
                          style={{ width: 16, height: 16 }}
                        />
                        <label htmlFor={`abn-${item.index}`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger-600)', cursor: 'pointer' }}>Anormal</label>
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>COMMENTAIRE</label>
                        <textarea
                          value={row.comment}
                          onChange={e => set('comment', e.target.value)}
                          rows={2}
                          placeholder="Observations, interprétation…"
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {error && <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" onClick={onClose} size="md">Annuler</Button>
          {pendingTests.length > 0 && (
            <Button variant="primary" onClick={handleSave} loading={saving} size="md">
              Enregistrer les résultats
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modal : Nouvelle demande ──────────────────────────────────────────────────

function NewRequestModal({
  labTests,
  prefill,
  onClose,
  onCreated,
}: {
  labTests:  LabTest[];
  prefill?:  { patientId?: string; patientName?: string; doctorId?: string; consultationId?: string };
  onClose:   () => void;
  onCreated: (r: LabRequest) => void;
}) {
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const [step,         setStep]         = useState(0);
  const [patientQuery, setPatientQuery] = useState(prefill?.patientName ?? '');
  const [patients,     setPatients]     = useState<Patient[]>([]);
  const [selPatient,   setSelPatient]   = useState<Patient | null>(null);
  const [doctors,      setDoctors]      = useState<Doctor[]>([]);
  const [selDoctorId,  setSelDoctorId]  = useState(prefill?.doctorId ?? '');
  const [urgency,      setUrgency]      = useState<LabUrgency>('routine');
  const [clinicalInfo, setClinicalInfo] = useState('');
  const [selTests,     setSelTests]     = useState<Set<string>>(new Set());
  const [catFilter,    setCatFilter]    = useState('');
  const [testSearch,   setTestSearch]   = useState('');
  const [saving,       setSaving]       = useState(false);
  const [error,        setError]        = useState('');

  // Pré-sélection patient via prefill
  useEffect(() => {
    if (prefill?.patientId) {
      api.get(`/patients/${prefill.patientId}`).then(r => {
        setSelPatient(r.data.patient);
        setStep(1);
      }).catch(() => {});
    }
  }, [prefill?.patientId]);

  // Recherche patients
  useEffect(() => {
    if (patientQuery.length < 2) { setPatients([]); return; }
    const t = setTimeout(() => {
      adminGetAllPatients({ search: patientQuery, limit: 8 }).then(r => setPatients(r.patients));
    }, 300);
    return () => clearTimeout(t);
  }, [patientQuery]);

  // Charger les médecins
  useEffect(() => {
    api.get('/doctors').then(r => setDoctors(r.data.doctors ?? [])).catch(() => {});
  }, []);

  const filteredTests = useMemo(() => {
    let list = labTests.filter(t => t.isActive);
    if (catFilter) list = list.filter(t => t.category === catFilter);
    if (testSearch) {
      const s = testSearch.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s));
    }
    return list;
  }, [labTests, catFilter, testSearch]);

  const selectedCost = useMemo(() =>
    labTests.filter(t => selTests.has(t._id)).reduce((acc, t) => acc + t.price, 0),
  [labTests, selTests]);

  const toggleTest = (id: string) =>
    setSelTests(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const handleCreate = async () => {
    if (!selPatient) { setError('Sélectionner un patient.'); return; }
    if (!selDoctorId) { setError('Sélectionner un médecin.'); return; }
    if (selTests.size === 0) { setError('Sélectionner au moins une analyse.'); return; }
    setSaving(true);
    setError('');
    try {
      const r = await createLabRequest({
        patientId:       selPatient._id,
        doctorId:        selDoctorId,
        testIds:         Array.from(selTests),
        urgency,
        clinicalInfo:    clinicalInfo.trim() || undefined,
        consultationId:  prefill?.consultationId,
      });
      onCreated(r.request);
      onClose();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur lors de la création.');
    } finally {
      setSaving(false);
    }
  };

  const STEPS = ['Patient', 'Analyses', 'Confirmer'];
  const patName = selPatient ? `${(selPatient.user as any).firstName} ${(selPatient.user as any).lastName}` : '';

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 680, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>

        {/* Header */}
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>Nouvelle demande d'analyses</div>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14}/>
            </button>
          </div>
          {/* Steps */}
          <div style={{ display: 'flex', gap: 6 }}>
            {STEPS.map((s, i) => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700,
                  background: i < step ? 'var(--success-500)' : (i === step ? 'var(--primary-600)' : 'var(--neutral-100)'),
                  color: i <= step ? 'white' : 'var(--neutral-400)',
                }}>
                  {i < step ? <Icon name="check" size={12} color="white"/> : i + 1}
                </div>
                <span style={{ fontSize: 12.5, fontWeight: i === step ? 700 : 500, color: i === step ? 'var(--primary-700)' : 'var(--neutral-500)' }}>{s}</span>
                {i < STEPS.length - 1 && <span style={{ color: 'var(--neutral-300)', marginLeft: 2 }}>›</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>

          {/* Step 0 : Patient + Médecin + Urgence */}
          {step === 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>PATIENT *</label>
                {selPatient ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 10, border: '1.5px solid var(--primary-200)' }}>
                    <Avatar name={patName} size={36}/>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{patName}</div>
                      {selPatient.patientId && <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{selPatient.patientId}</div>}
                    </div>
                    <button onClick={() => setSelPatient(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)' }}>
                      <Icon name="x" size={14}/>
                    </button>
                  </div>
                ) : (
                  <div style={{ position: 'relative' }}>
                    <input
                      value={patientQuery}
                      onChange={e => setPatientQuery(e.target.value)}
                      placeholder="Rechercher par nom…"
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}
                    />
                    {patients.length > 0 && (
                      <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', borderRadius: 10, border: '1px solid var(--neutral-200)', boxShadow: '0 8px 32px rgba(0,0,0,0.12)', zIndex: 10, marginTop: 4 }}>
                        {patients.map(p => {
                          const n = `${(p.user as any).firstName} ${(p.user as any).lastName}`;
                          return (
                            <button key={p._id} onClick={() => { setSelPatient(p); setPatients([]); setPatientQuery(n); }}
                              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                              <Avatar name={n} size={30}/>
                              <div><div style={{ fontSize: 13, fontWeight: 600 }}>{n}</div><div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{p.patientId}</div></div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>MÉDECIN PRESCRIPTEUR *</label>
                <select
                  value={selDoctorId}
                  onChange={e => setSelDoctorId(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}
                >
                  <option value="">Sélectionner un médecin…</option>
                  {doctors.map((d: any) => (
                    <option key={d._id} value={d._id}>
                      Dr. {d.user?.firstName} {d.user?.lastName} · {d.specialty}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 8, display: 'block' }}>URGENCE</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['routine', 'urgent', 'stat'] as LabUrgency[]).map(u => (
                    <button key={u} onClick={() => setUrgency(u)} style={{
                      flex: 1, padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${urgency === u ? `var(--${URGENCY_TONE[u]}-400)` : 'var(--neutral-200)'}`,
                      background: urgency === u ? `var(--${URGENCY_TONE[u]}-50)` : 'white',
                      cursor: 'pointer', fontSize: 13, fontWeight: urgency === u ? 700 : 500,
                      color: urgency === u ? `var(--${URGENCY_TONE[u]}-700)` : 'var(--neutral-600)',
                    }}>
                      {URGENCY_LABEL[u]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 6, display: 'block' }}>CONTEXTE CLINIQUE</label>
                <textarea
                  value={clinicalInfo}
                  onChange={e => setClinicalInfo(e.target.value)}
                  rows={3}
                  placeholder="Motif, diagnostic suspecté, informations pertinentes pour le laboratoire…"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                />
              </div>
            </div>
          )}

          {/* Step 1 : Sélection analyses */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={testSearch}
                  onChange={e => setTestSearch(e.target.value)}
                  placeholder="Rechercher une analyse (NFS, Glycémie…)"
                  style={{ flex: 1, padding: '9px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none' }}
                />
                <select
                  value={catFilter}
                  onChange={e => setCatFilter(e.target.value)}
                  style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}
                >
                  <option value="">Toutes catégories</option>
                  {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>

              {selTests.size > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'var(--primary-50)', borderRadius: 8, border: '1px solid var(--primary-200)' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-700)' }}>
                    {selTests.size} analyse{selTests.size > 1 ? 's' : ''} sélectionnée{selTests.size > 1 ? 's' : ''}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-800)' }}>{fmtPrice(selectedCost)}</span>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 380, overflowY: 'auto' }}>
                {filteredTests.map(t => {
                  const checked = selTests.has(t._id);
                  return (
                    <button key={t._id} onClick={() => toggleTest(t._id)} style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10,
                      border: `1.5px solid ${checked ? 'var(--primary-300)' : 'var(--neutral-150)'}`,
                      background: checked ? 'var(--primary-50)' : 'var(--neutral-25, white)', cursor: 'pointer', textAlign: 'left',
                    }}>
                      <div style={{
                        width: 20, height: 20, borderRadius: 6, border: `2px solid ${checked ? 'var(--primary-500)' : 'var(--neutral-300)'}`,
                        background: checked ? 'var(--primary-500)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                      }}>
                        {checked && <Icon name="check" size={11} color="white"/>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600 }}>{t.name}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, background: 'var(--neutral-100)', padding: '1px 5px', borderRadius: 4 }}>{t.code}</span>
                          <Badge tone={CATEGORY_COLOR[t.category] as never} size="xs">{CATEGORY_LABEL[t.category]}</Badge>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', marginTop: 2 }}>
                          Délai {t.turnaroundHours}h{t.unit ? ` · ${t.unit}` : ''}{t.normalRange?.text ? ` · Réf: ${t.normalRange.text}` : ''}
                        </div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-700)', flexShrink: 0 }}>
                        {fmtPrice(t.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 2 : Confirmation */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', marginBottom: 8 }}>RÉCAPITULATIF</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <div><span style={{ fontWeight: 600 }}>Patient :</span> {patName}</div>
                  <div><span style={{ fontWeight: 600 }}>Médecin :</span> {doctors.find((d: any) => d._id === selDoctorId) ? `Dr. ${(doctors.find((d: any) => d._id === selDoctorId) as any)?.user?.firstName} ${(doctors.find((d: any) => d._id === selDoctorId) as any)?.user?.lastName}` : '—'}</div>
                  <div><span style={{ fontWeight: 600 }}>Urgence :</span> {URGENCY_LABEL[urgency]}</div>
                  {clinicalInfo && <div><span style={{ fontWeight: 600 }}>Contexte :</span> {clinicalInfo}</div>}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', marginBottom: 8 }}>ANALYSES ({selTests.size})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {labTests.filter(t => selTests.has(t._id)).map(t => (
                    <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 9 }}>
                      <div>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{t.name}</span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, marginLeft: 8, color: 'var(--neutral-500)' }}>{t.code}</span>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>{fmtPrice(t.price)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderTop: '2px solid var(--neutral-200)', fontWeight: 800, fontSize: 14 }}>
                    <span>Total estimé</span>
                    <span style={{ color: 'var(--primary-700)' }}>{fmtPrice(selectedCost)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {error && <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <Button variant="secondary" onClick={step === 0 ? onClose : () => setStep(s => s - 1)} size="md">
            {step === 0 ? 'Annuler' : '← Retour'}
          </Button>
          {step < 2
            ? <Button variant="primary" onClick={() => { setError(''); setStep(s => s + 1); }} size="md" iconRight="arrow-right">Suivant</Button>
            : <Button variant="primary" onClick={handleCreate} loading={saving} size="md">Créer la demande</Button>
          }
        </div>
      </div>
    </div>
  );
}

// ── Onglet Catalogue ──────────────────────────────────────────────────────────

function CatalogueTab({ labTests, onRefresh }: { labTests: LabTest[]; onRefresh: () => void }) {
  const { user } = useAuth();
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const isAdmin  = user?.role === 'admin';
  const [search,  setSearch]  = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editTest,  setEditTest]  = useState<LabTest | null>(null);
  const [saving,    setSaving]    = useState(false);
  const [form,      setForm]      = useState<Partial<LabTest>>({});

  const filtered = useMemo(() => {
    let list = labTests;
    if (catFilter) list = list.filter(t => t.category === catFilter);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(t => t.name.toLowerCase().includes(s) || t.code.toLowerCase().includes(s));
    }
    return list;
  }, [labTests, catFilter, search]);

  const openCreate = () => { setForm({ isActive: true, turnaroundHours: 24, price: 0 }); setEditTest(null); setShowModal(true); };
  const openEdit   = (t: LabTest) => { setForm({ ...t }); setEditTest(t); setShowModal(true); };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editTest) { await updateLabTest(editTest._id, form); }
      else          { await createLabTest(form); }
      onRefresh();
      setShowModal(false);
    } catch { }
    finally { setSaving(false); }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '20px 28px', flex: 1, overflow: 'auto' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Rechercher analyse…"
          style={{ flex: 1, padding: '9px 14px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none' }}
        />
        <select value={catFilter} onChange={e => setCatFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}>
          <option value="">Toutes catégories</option>
          {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        {isAdmin && (
          <Button variant="primary" size="sm" onClick={openCreate} icon="plus">Ajouter</Button>
        )}
      </div>

      {/* Table */}
      <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)' }}>
              {['Code', 'Analyse', 'Catégorie', 'Unité', 'Valeurs réf.', 'Délai', 'Tarif', ''].map(h => (
                <th key={h} style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textAlign: 'left', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((t, i) => (
              <tr key={t._id} style={{ borderBottom: i < filtered.length - 1 ? '1px solid var(--neutral-50)' : 'none' }}>
                <td style={{ padding: '10px 14px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, background: 'var(--neutral-100)', padding: '2px 7px', borderRadius: 5 }}>{t.code}</span>
                </td>
                <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>{t.name}</td>
                <td style={{ padding: '10px 14px' }}>
                  <Badge tone={CATEGORY_COLOR[t.category] as never} size="xs">{CATEGORY_LABEL[t.category]}</Badge>
                </td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{t.unit || '—'}</td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-600)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.normalRange?.text || '—'}
                </td>
                <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-600)', whiteSpace: 'nowrap' }}>{t.turnaroundHours}h</td>
                <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtPrice(t.price)}</td>
                <td style={{ padding: '10px 14px' }}>
                  {isAdmin && (
                    <button onClick={() => openEdit(t)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 4 }}>
                      <Icon name="edit" size={14}/>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal create/edit test */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 520, boxShadow: '0 24px 80px rgba(0,0,0,0.15)', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{editTest ? 'Modifier l\'analyse' : 'Nouvelle analyse'}</div>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><Icon name="x" size={16}/></button>
            </div>
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(['name', 'code', 'unit'] as const).map(field => (
                <div key={field}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.06em', marginBottom: 5, display: 'block' }}>{field.toUpperCase()}</label>
                  <input value={(form as any)[field] ?? ''} onChange={e => setForm(p => ({ ...p, [field]: e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>CATÉGORIE</label>
                  <select value={form.category ?? ''} onChange={e => setForm(p => ({ ...p, category: e.target.value as LabCategory }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', background: 'white' }}>
                    <option value="">…</option>
                    {(Object.entries(CATEGORY_LABEL) as [LabCategory, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>TARIF (XOF)</label>
                  <input type="number" value={form.price ?? 0} onChange={e => setForm(p => ({ ...p, price: +e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>DÉLAI (h)</label>
                  <input type="number" value={form.turnaroundHours ?? 24} onChange={e => setForm(p => ({ ...p, turnaroundHours: +e.target.value }))}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEURS DE RÉFÉRENCE</label>
                <input value={form.normalRange?.text ?? ''} onChange={e => setForm(p => ({ ...p, normalRange: { ...p.normalRange, text: e.target.value } }))}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}/>
              </div>
            </div>
            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="secondary" size="md" onClick={() => setShowModal(false)}>Annuler</Button>
              <Button variant="primary" size="md" loading={saving} onClick={handleSave}>Enregistrer</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Laboratoire() {
  const location    = useLocation();

  const [view,         setView]         = useState<'requests' | 'catalogue'>('requests');
  const [requests,     setRequests]     = useState<LabRequest[]>([]);
  const [labTests,     setLabTests]     = useState<LabTest[]>([]);
  const [selectedId,   setSelectedId]   = useState<string | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [showCreate,   setShowCreate]   = useState(false);
  const [showResults,  setShowResults]  = useState(false);
  const [prefill,      setPrefill]      = useState<{ patientId?: string; patientName?: string; doctorId?: string; consultationId?: string } | undefined>();

  const [filterStatus,  setFilterStatus]  = useState('');
  const [filterUrgency, setFilterUrgency] = useState('');
  const [search,        setSearch]        = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, testRes] = await Promise.all([
        getLabRequests({ limit: 100 }),
        getLabTests(),
      ]);
      setRequests(reqRes.requests);
      setLabTests(testRes.tests);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Navigation croisée depuis Consultations
  useEffect(() => {
    const state = location.state as { prescribeFor?: { patientId?: string; patientName?: string; doctorId?: string; consultationId?: string } } | null;
    if (state?.prescribeFor) {
      setPrefill(state.prescribeFor);
      setShowCreate(true);
      window.history.replaceState({}, '', location.pathname);
    }
  }, [location.state, location.pathname]);

  const selected = requests.find(r => r._id === selectedId) ?? null;

  const filtered = useMemo(() => {
    let list = requests;
    if (filterStatus)  list = list.filter(r => r.status  === filterStatus);
    if (filterUrgency) list = list.filter(r => r.urgency === filterUrgency);
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(r => {
        const pat = `${r.patient.user.firstName} ${r.patient.user.lastName}`.toLowerCase();
        return pat.includes(s) || r.requestNumber.toLowerCase().includes(s);
      });
    }
    return list;
  }, [requests, filterStatus, filterUrgency, search]);

  const handleUpdateRequest = (updated: LabRequest) => {
    setRequests(prev => prev.map(r => r._id === updated._id ? updated : r));
  };

  const handleCreated = (created: LabRequest) => {
    setRequests(prev => [created, ...prev]);
    setSelectedId(created._id);
  };

  const STATUS_FILTERS: { value: string; label: string }[] = [
    { value: '', label: 'Toutes' },
    { value: 'requested',        label: 'Reçues' },
    { value: 'sample-collected', label: 'Collecte' },
    { value: 'in-progress',      label: 'En cours' },
    { value: 'completed',        label: 'Terminées' },
    { value: 'cancelled',        label: 'Annulées' },
  ];

  const abnormTotal = requests.filter(r => r.tests.some(t => t.result?.isAbnormal)).length;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* ── En-tête ── */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="flask" size={22} color="var(--primary-600)"/>
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.025em' }}>Laboratoire</h1>
              <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginTop: 2 }}>
                {requests.length} demande{requests.length !== 1 ? 's' : ''}
                {abnormTotal > 0 && (
                  <span style={{ marginLeft: 8, color: 'var(--danger-600)', fontWeight: 600 }}>
                    · {abnormTotal} avec résultats anormaux
                  </span>
                )}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {/* Vue tabs */}
            <div style={{ display: 'flex', background: 'var(--neutral-100)', borderRadius: 9, padding: 3, gap: 2 }}>
              {[{ id: 'requests', label: 'Demandes', icon: 'flask' }, { id: 'catalogue', label: 'Catalogue', icon: 'list' }].map(v => (
                <button key={v.id} onClick={() => setView(v.id as any)} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 7, border: 'none', cursor: 'pointer',
                  background: view === v.id ? 'white' : 'transparent',
                  color: view === v.id ? 'var(--neutral-900)' : 'var(--neutral-500)',
                  fontWeight: view === v.id ? 700 : 500, fontSize: 13,
                  boxShadow: view === v.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}>
                  <Icon name={v.icon} size={13}/> {v.label}
                </button>
              ))}
            </div>
            <Button variant="primary" size="md" onClick={() => { setPrefill(undefined); setShowCreate(true); }} icon="plus">
              Nouvelle demande
            </Button>
          </div>
        </div>

        {/* Filtres (seulement dans vue demandes) */}
        {view === 'requests' && (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 12px', flex: 1, minWidth: 200 }}>
              <Icon name="search" size={14} color="var(--neutral-400)"/>
              <input
                value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher patient, numéro…"
                style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 13, flex: 1, fontFamily: 'inherit' }}
              />
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {STATUS_FILTERS.map(f => (
                <button key={f.value} onClick={() => setFilterStatus(f.value)} style={{
                  padding: '6px 13px', borderRadius: 8, border: `1.5px solid ${filterStatus === f.value ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
                  background: filterStatus === f.value ? 'var(--primary-50)' : 'white',
                  color: filterStatus === f.value ? 'var(--primary-700)' : 'var(--neutral-600)',
                  cursor: 'pointer', fontSize: 12.5, fontWeight: filterStatus === f.value ? 700 : 500,
                }}>
                  {f.label}
                </button>
              ))}
            </div>
            {(['routine', 'urgent', 'stat'] as LabUrgency[]).map(u => (
              <button key={u} onClick={() => setFilterUrgency(prev => prev === u ? '' : u)} style={{
                padding: '6px 13px', borderRadius: 8,
                border: `1.5px solid ${filterUrgency === u ? `var(--${URGENCY_TONE[u]}-400)` : 'var(--neutral-200)'}`,
                background: filterUrgency === u ? `var(--${URGENCY_TONE[u]}-50)` : 'white',
                color: filterUrgency === u ? `var(--${URGENCY_TONE[u]}-700)` : 'var(--neutral-500)',
                cursor: 'pointer', fontSize: 12.5, fontWeight: filterUrgency === u ? 700 : 500,
              }}>
                {URGENCY_LABEL[u]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Corps ── */}
      {view === 'catalogue' ? (
        <CatalogueTab labTests={labTests} onRefresh={() => getLabTests().then(r => setLabTests(r.tests))}/>
      ) : (
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

          {/* Liste */}
          <div style={{ width: 340, flexShrink: 0, borderRight: '1px solid var(--neutral-100)', overflow: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 80, borderRadius: 12 }}/>
              ))
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                <Icon name="flask" size={32} color="var(--neutral-300)"/>
                <div style={{ marginTop: 12, fontSize: 14, fontWeight: 600 }}>Aucune demande</div>
                <div style={{ marginTop: 4, fontSize: 12 }}>Modifiez les filtres ou créez une nouvelle demande.</div>
              </div>
            ) : (
              filtered.map(r => (
                <RequestCard
                  key={r._id}
                  request={r}
                  selected={selectedId === r._id}
                  onClick={() => setSelectedId(r._id)}
                />
              ))
            )}
          </div>

          {/* Détail */}
          {selected ? (
            <RequestDetail
              request={selected}
              onClose={() => setSelectedId(null)}
              onUpdate={handleUpdateRequest}
              onEnterResults={() => setShowResults(true)}
            />
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'white' }}>
              <div style={{ textAlign: 'center', padding: 40 }}>
                <div style={{ width: 64, height: 64, borderRadius: 18, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <Icon name="flask" size={28} color="var(--primary-400)"/>
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--neutral-700)', marginBottom: 6 }}>Sélectionner une demande</div>
                <div style={{ fontSize: 13, color: 'var(--neutral-400)', marginBottom: 20 }}>Cliquez sur une demande pour voir le détail et saisir les résultats.</div>
                <Button variant="primary" size="md" onClick={() => { setPrefill(undefined); setShowCreate(true); }} icon="plus">
                  Nouvelle demande
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showCreate && (
        <NewRequestModal
          labTests={labTests}
          prefill={prefill}
          onClose={() => { setShowCreate(false); setPrefill(undefined); }}
          onCreated={handleCreated}
        />
      )}
      {showResults && selected && (
        <EnterResultsModal
          request={selected}
          onClose={() => setShowResults(false)}
          onSaved={r => { handleUpdateRequest(r); setShowResults(false); }}
        />
      )}
    </div>
  );
}
