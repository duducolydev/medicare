import React, { useState } from 'react';
import { Badge, Avatar, Button } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useDateFormatter } from '../../context/SettingsContext';
import {
  updateLabRequestStatus, cancelLabRequest,
  type LabRequest,
} from '../../services/laboratory';
import {
  CATEGORY_ICON, CATEGORY_COLOR, FLAG_COLOR,
  STATUS_LABEL, STATUS_TONE, STATUS_STEPS, URGENCY_LABEL, URGENCY_TONE,
} from './shared';

export default function RequestDetail({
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
