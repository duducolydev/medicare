import React, { useState, useEffect } from 'react';
import {
  updateEmergency, type Emergency, type Orientation, type DepartmentItem,
} from '../../../services/emergency';
import { createAdmission } from '../../../services/hospitalisation';
import { getAvailableRooms, type RoomType } from '../../../services/rooms';
import { admitBody, type DeathCircumstance } from '../../../services/morgue';
import {
  ORIENTATIONS, CIRCUMSTANCES, ROOM_TYPE_CFG, formatDuration, toDatetimeLocal, inp,
} from '../shared';
import { Modal, Field } from '../ui';
import { TriageBadge } from '../badges';

const NEEDS_DESTINATION: Orientation[] = ['hospitalisation', 'transfert'];

type AvailRoom = { _id: string; number: string; floor?: string; type: RoomType };

const OrientModal: React.FC<{
  emergency: Emergency; departments: DepartmentItem[];
  onClose: () => void; onSaved: (e: Emergency) => void;
}> = ({ emergency, departments, onClose, onSaved }) => {
  const [orientation,   setOrientation]   = useState<Orientation | ''>('');
  const [diagnosis,     setDiagnosis]     = useState('');
  const [destDeptId,    setDestDeptId]    = useState('');
  const [roomRef,       setRoomRef]       = useState('');
  const [availRooms,    setAvailRooms]    = useState<AvailRoom[]>([]);
  const [loadingRooms,  setLoadingRooms]  = useState(false);
  const [dischargedAt,  setDischargedAt]  = useState(toDatetimeLocal(new Date()));
  const [ordonnance,    setOrdonnance]    = useState('');
  const [notes,         setNotes]         = useState(emergency.notes ?? '');
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState('');

  // Décès : enregistrement du corps à la morgue
  const [toMorgue,      setToMorgue]      = useState(true);
  const [slot,          setSlot]          = useState('');
  const [circumstance,  setCircumstance]  = useState<DeathCircumstance>('natural');
  const [certNumber,    setCertNumber]    = useState('');

  const needsDest = orientation !== '' && NEEDS_DESTINATION.includes(orientation as Orientation);
  const isHosp    = orientation === 'hospitalisation';
  const isDeath   = orientation === 'deces';
  const duration  = dischargedAt ? formatDuration(emergency.arrivalTime, dischargedAt) : '—';
  const inCareDuration = emergency.takenInChargeAt && dischargedAt
    ? formatDuration(emergency.takenInChargeAt, dischargedAt)
    : null;

  const doctor = emergency.assignedDoctor as any;

  // Charger les chambres disponibles quand service choisi pour une hosp
  useEffect(() => {
    setRoomRef('');
    if (!isHosp || !destDeptId) { setAvailRooms([]); return; }
    setLoadingRooms(true);
    getAvailableRooms(destDeptId)
      .then(r => setAvailRooms(r.rooms as AvailRoom[]))
      .catch(() => {})
      .finally(() => setLoadingRooms(false));
  }, [isHosp, destDeptId]);

  const handleSave = async () => {
    if (!orientation)             { setError('Veuillez choisir une orientation.'); return; }
    if (!diagnosis.trim())        { setError('Le diagnostic retenu est requis.'); return; }
    if (needsDest && !destDeptId) { setError('Le service de destination est requis.'); return; }
    if (!dischargedAt)            { setError("L'heure de sortie est requise."); return; }
    if (isDeath && toMorgue && !slot.trim()) {
      setError("L'emplacement (case) de la morgue est requis pour enregistrer le corps.");
      return;
    }

    // Une hospitalisation exige un dossier patient et un médecin référent.
    // Sans cela, l'admission était silencieusement ignorée : le patient sortait
    // des urgences sans jamais être hospitalisé.
    if (isHosp && !emergency.linkedPatient) {
      setError("Hospitalisation impossible : aucun dossier patient n'est lié à cette urgence. Créez ou liez le dossier, puis recommencez.");
      return;
    }
    if (isHosp && !doctor?._id) {
      setError("Hospitalisation impossible : aucun médecin n'est assigné à cette urgence. Assignez un médecin, puis recommencez.");
      return;
    }

    setSaving(true); setError('');
    try {
      // L'admission est créée AVANT la clôture de l'urgence : si elle échoue
      // (lit occupé, patient déjà hospitalisé…), l'urgence reste ouverte
      // plutôt que de laisser un patient sorti mais non hospitalisé.
      if (isHosp) {
        const selectedRoom = availRooms.find(r => r._id === roomRef);
        await createAdmission({
          patient:         emergency.linkedPatient!._id,
          doctor:          doctor._id,
          department:      destDeptId,
          room:            selectedRoom?.number,
          roomRef:         roomRef || undefined,
          motif:           emergency.motif,
          admissionSource: 'urgences' as const,
          vitals:          emergency.vitals as any,
          notes:           notes.trim() || undefined,
          admissionDate:   dischargedAt,
        } as any);
      }

      // Même principe que l'hospitalisation : le corps est enregistré AVANT la
      // clôture. Si la case est occupée, l'urgence reste ouverte plutôt que de
      // laisser un décès prononcé sans corps pris en charge.
      if (isDeath && toMorgue) {
        const parts = emergency.patientName.trim().split(/\s+/);
        await admitBody({
          firstName: emergency.linkedPatient?.user.firstName ?? parts[0],
          lastName:  emergency.linkedPatient?.user.lastName  ?? (parts.slice(1).join(' ') || parts[0]),
          gender:    emergency.patientGender ?? 'unknown',
          dateOfDeath: dischargedAt,
          circumstance,
          causeOfDeath: diagnosis.trim() || undefined,
          slot: slot.trim(),
          patientId:   emergency.linkedPatient?._id,
          emergencyId: emergency._id,
          deathCertificateNumber: certNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        });
      }

      const { emergency: updated } = await updateEmergency(emergency._id, {
        status:                'discharged',
        orientation:           orientation as Orientation,
        diagnosisRetenu:       diagnosis.trim(),
        departmentDestination: destDeptId || undefined,
        dischargedAt,
        ordonnanceSortie:      ordonnance.trim() || undefined,
        notes:                 notes.trim() || undefined,
      });

      onSaved(updated);
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Orienter le patient" onClose={onClose} width={580}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Résumé patient */}
        <div style={{ padding: '12px 16px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--neutral-900)' }}>
                {emergency.patientName}
                {emergency.patientAge && <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 8, fontSize: 13 }}>{emergency.patientAge} ans</span>}
              </div>
              <div style={{ fontSize: 13, color: 'var(--neutral-600)', marginTop: 2 }}>{emergency.motif}</div>
              <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <TriageBadge level={emergency.triageLevel} size="sm" />
                {doctor && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Dr. {doctor.user?.firstName} {doctor.user?.lastName}</span>}
                {emergency.department && <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{emergency.department.name}</span>}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 12 }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>Durée totale</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--neutral-900)' }}>{duration}</div>
              {inCareDuration && <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>dont {inCareDuration} en soins</div>}
            </div>
          </div>
        </div>

        {/* Orientation */}
        <Field label="Orientation" required>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {ORIENTATIONS.map(o => (
              <button key={o.value} onClick={() => { setOrientation(o.value); if (!NEEDS_DESTINATION.includes(o.value)) setDestDeptId(''); }} style={{
                padding: '10px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${orientation === o.value ? '#1E40AF' : 'var(--neutral-200)'}`,
                background: orientation === o.value ? '#EFF6FF' : 'white',
                transition: 'all .15s', display: 'flex', alignItems: 'center', gap: 10,
              }}>
                <span style={{ fontSize: 20 }}>{o.icon}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: orientation === o.value ? '#1E40AF' : 'var(--neutral-800)' }}>{o.label}</span>
              </button>
            ))}
          </div>
        </Field>

        {/* Diagnostic + Destination */}
        <div style={{ display: 'grid', gridTemplateColumns: needsDest ? '1fr 1fr' : '1fr', gap: 12 }}>
          <Field label="Diagnostic principal retenu" required>
            <input style={inp} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Ex : Infarctus du myocarde, appendicite aiguë…" autoFocus />
          </Field>
          {needsDest && (
            <Field label="Service de destination" required>
              <select style={inp} value={destDeptId} onChange={e => setDestDeptId(e.target.value)}>
                <option value="">— Sélectionner —</option>
                {departments.map(d => (
                  <option key={d._id} value={d._id}>{d.name}{d.floor ? ` (${d.floor})` : ''}</option>
                ))}
              </select>
            </Field>
          )}
        </div>

        {/* Sélection de chambre (uniquement si orientation = hospitalisation + service choisi) */}
        {isHosp && destDeptId && (
          <Field label="Chambre d'hospitalisation">
            {loadingRooms ? (
              <div style={{ fontSize: 13, color: 'var(--neutral-400)', padding: '8px 0' }}>Chargement des chambres…</div>
            ) : availRooms.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--neutral-500)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'var(--neutral-50)' }}>
                Aucune chambre disponible dans ce service — à attribuer depuis le module Hospitalisation.
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => setRoomRef('')} style={{
                  padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                  border: `2px solid ${roomRef === '' ? '#6B7280' : 'var(--neutral-200)'}`,
                  background: roomRef === '' ? '#F9FAFB' : 'white',
                  color: roomRef === '' ? '#374151' : 'var(--neutral-400)',
                }}>Sans chambre</button>
                {availRooms.map(r => {
                  const tc = ROOM_TYPE_CFG[r.type];
                  const active = roomRef === r._id;
                  return (
                    <button key={r._id} onClick={() => setRoomRef(r._id)} style={{
                      padding: '8px 14px', borderRadius: 8, cursor: 'pointer', textAlign: 'center', minWidth: 72,
                      border: `2px solid ${active ? tc.color : 'var(--neutral-200)'}`,
                      background: active ? tc.bg : 'white', transition: 'all .12s',
                    }}>
                      <div style={{ fontSize: 15, fontWeight: 800, color: active ? tc.color : 'var(--neutral-800)' }}>{r.number}</div>
                      <div style={{ fontSize: 10, fontWeight: 600, color: active ? tc.color : 'var(--neutral-400)', marginTop: 1 }}>{tc.label}</div>
                      {r.floor && <div style={{ fontSize: 10, color: 'var(--neutral-400)' }}>{r.floor}</div>}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
        )}

        {/* Décès : prise en charge du corps par la morgue */}
        {isDeath && (
          <div style={{ padding: '14px 16px', borderRadius: 10, background: '#F9FAFB', border: '1px solid var(--neutral-200)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={toMorgue} onChange={e => setToMorgue(e.target.checked)} style={{ width: 16, height: 16, cursor: 'pointer' }} />
              <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--neutral-800)' }}>Enregistrer le corps à la morgue</span>
            </label>

            {toMorgue ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <Field label="Emplacement / Case" required>
                    <input style={inp} value={slot} onChange={e => setSlot(e.target.value)} placeholder="Ex : A-01, B-03" />
                  </Field>
                  <Field label="Circonstances du décès">
                    <select style={inp} value={circumstance} onChange={e => setCircumstance(e.target.value as DeathCircumstance)}>
                      {CIRCUMSTANCES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="N° certificat de décès">
                  <input style={inp} value={certNumber} onChange={e => setCertNumber(e.target.value)} placeholder="DC-2026-XXXX" />
                </Field>
                <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', lineHeight: 1.5 }}>
                  Le diagnostic retenu servira de cause du décès. Le corps recevra un numéro
                  d'enregistrement visible dans le module Morgue.
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '10px 14px', lineHeight: 1.5 }}>
                Le décès sera déclaré sans enregistrement du corps. Il apparaîtra dans le module
                Morgue sous « Décès à enregistrer » jusqu'à sa prise en charge.
              </div>
            )}

            {emergency.linkedPatient ? (
              <div style={{ fontSize: 13, color: '#1E40AF', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '10px 14px', lineHeight: 1.5 }}>
                Le dossier de <strong>{emergency.linkedPatient.user.firstName} {emergency.linkedPatient.user.lastName}</strong> sera
                marqué décédé : ses rendez-vous à venir seront annulés et les rappels automatiques coupés.
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', lineHeight: 1.5 }}>
                Aucun dossier patient lié : seul l'enregistrement à la morgue sera créé.
              </div>
            )}
          </div>
        )}

        {/* Alerte si hosp sans dossier patient lie /}
        {isHosp && !emergency.linkedPatient && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: 13, color: '#92400E', lineHeight: 1.5 }}>
            <strong>Aucun dossier patient lié.</strong> L'hospitalisation devra être créée manuellement depuis le module Hospitalisation après avoir lié ce patient à un dossier.
          </div>
        )}

        {/* Info confirmation admission automatique */}
        {isHosp && emergency.linkedPatient && doctor?._id && (
          <div style={{ padding: '10px 14px', borderRadius: 8, background: '#EFF6FF', border: '1px solid #BFDBFE', fontSize: 13, color: '#1E40AF', lineHeight: 1.5 }}>
            ✓ Une admission sera automatiquement créée pour <strong>{emergency.linkedPatient.user.firstName} {emergency.linkedPatient.user.lastName}</strong> dans le module Hospitalisation.
          </div>
        )}

        {/* Heure de sortie */}
        <Field label="Heure de sortie effective" required>
          <input type="datetime-local" style={inp} value={dischargedAt} onChange={e => setDischargedAt(e.target.value)} />
        </Field>

        {/* Ordonnance */}
        <Field label="Ordonnance / Traitement de sortie">
          <textarea style={{ ...inp, height: 60, resize: 'vertical' }} value={ordonnance} onChange={e => setOrdonnance(e.target.value)} placeholder="Médicaments, posologie, durée…" />
        </Field>

        {/* Compte-rendu */}
        <Field label="Compte-rendu de sortie">
          <textarea style={{ ...inp, height: 60, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Évolution, observations finales…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#059669', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : "Valider l'orientation"}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default OrientModal;
