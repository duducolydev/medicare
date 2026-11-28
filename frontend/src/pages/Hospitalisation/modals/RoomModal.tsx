import React, { useState } from 'react';
import { createRoom, updateRoom, type Room, type RoomType, type RoomStatus } from '../../../services/rooms';
import { ROOM_TYPE_CFG, deptPrefix, floorDigit, inp } from '../shared';
import type { DeptOption } from '../types';
import { Modal, Field } from '../ui';

const RoomModal: React.FC<{
  room?: Room; departments: DeptOption[]; existingRooms: Room[];
  onClose: () => void; onSaved: (r: Room) => void;
}> = ({ room, departments, existingRooms, onClose, onSaved }) => {
  const isEdit    = !!room;
  const minBeds   = isEdit ? Math.max(1, (room?.beds ?? []).filter(b => b.status !== 'available').length) : 1;
  const [deptId,    setDeptId]    = useState(room?.department?._id ?? '');
  const [floor,     setFloor]     = useState(room?.floor ?? '');
  const [type,      setType]      = useState<RoomType>(room?.type ?? 'standard');
  const [status,    setStatus]    = useState<RoomStatus>(room?.status ?? 'available');
  const [totalBeds, setTotalBeds] = useState(room?.beds?.length ?? 1);
  const [dailyRate, setDailyRate] = useState(String(room?.dailyRate ?? ''));
  const [notes,     setNotes]     = useState(room?.notes ?? '');
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');
  const [numOverride, setNumOverride] = useState(room?.number ?? '');

  const autoNumber = React.useMemo(() => {
    if (!deptId) return '';
    const dept = departments.find(d => d._id === deptId);
    if (!dept) return '';
    const prefix   = deptPrefix(dept.name);
    const fDigit   = floor.trim() ? floorDigit(floor) : '1';
    const seq      = existingRooms.filter(r => (r.department as any)?._id === deptId || r.department?._id === deptId).length + 1;
    return `${prefix}-${fDigit}${String(seq).padStart(2, '0')}`;
  }, [deptId, floor, existingRooms, departments]);

  const displayNumber = isEdit ? numOverride : (numOverride || autoNumber);

  const handleSave = async () => {
    const num = displayNumber.trim();
    if (!num) { setError('Le numéro est requis.'); return; }
    if (!deptId && !isEdit) { setError('Le service est requis.'); return; }
    setSaving(true); setError('');
    try {
      if (isEdit) {
        const { room: updated } = await updateRoom(room!._id, {
          number: num, floor: floor.trim() || undefined, type, status, totalBeds,
          dailyRate: Number(dailyRate) || 0,
          notes: notes.trim() || undefined,
        });
        onSaved(updated);
      } else {
        const { room: created } = await createRoom({
          number: num, department: deptId, floor: floor.trim() || undefined,
          type, totalBeds, dailyRate: Number(dailyRate) || 0,
          notes: notes.trim() || undefined,
        });
        onSaved(created);
      }
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erreur.');
    } finally { setSaving(false); }
  };

  return (
    <Modal title={isEdit ? `Modifier chambre ${room!.number}` : 'Nouvelle chambre'} onClose={onClose} width={500}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

        {!isEdit && (
          <Field label="Service" required>
            <select style={inp} value={deptId} onChange={e => { setDeptId(e.target.value); setNumOverride(''); }} autoFocus>
              <option value="">— Sélectionner —</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
          </Field>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Numéro de chambre" required>
            <div style={{ position: 'relative' }}>
              <input style={inp} value={isEdit ? numOverride : (numOverride || '')}
                placeholder={autoNumber || 'Ex : CAR-101'}
                onChange={e => setNumOverride(e.target.value)} />
              {!isEdit && autoNumber && !numOverride && (
                <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', fontSize: 10.5, fontWeight: 600, color: '#1E40AF', background: '#EFF6FF', padding: '2px 6px', borderRadius: 4 }}>auto</div>
              )}
            </div>
            {!isEdit && autoNumber && !numOverride && (
              <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 3 }}>Suggéré : <b>{autoNumber}</b> · Modifiez pour personnaliser</div>
            )}
          </Field>
          <Field label="Étage">
            <input style={inp} value={floor} onChange={e => { setFloor(e.target.value); if (!isEdit) setNumOverride(''); }} placeholder="Ex : 1er étage" />
          </Field>
        </div>

        {/* Nombre de lits */}
        <Field label="Nombre de lits">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => setTotalBeds(n => Math.max(minBeds, n - 1))} disabled={totalBeds <= minBeds} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: totalBeds <= minBeds ? 'not-allowed' : 'pointer', fontSize: 18, fontWeight: 700, color: totalBeds <= minBeds ? 'var(--neutral-300)' : 'var(--neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
            <div style={{ minWidth: 40, textAlign: 'center', fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)' }}>{totalBeds}</div>
            <button onClick={() => setTotalBeds(n => Math.min(6, n + 1))} disabled={totalBeds >= 6} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: totalBeds >= 6 ? 'not-allowed' : 'pointer', fontSize: 18, fontWeight: 700, color: totalBeds >= 6 ? 'var(--neutral-300)' : 'var(--neutral-600)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
            <div style={{ display: 'flex', gap: 5, marginLeft: 6 }}>
              {Array.from({ length: totalBeds }, (_, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10B981', display: 'block' }} />
                  <span style={{ fontSize: 9, color: 'var(--neutral-400)', fontWeight: 600 }}>{'ABCDEF'[i]}</span>
                </div>
              ))}
            </div>
            {isEdit && totalBeds !== (room?.beds?.length ?? 1) && (
              <span style={{ fontSize: 11, color: '#D97706', marginLeft: 4 }}>
                {totalBeds > (room?.beds?.length ?? 1) ? `+${totalBeds - (room?.beds?.length ?? 1)} lit(s) ajouté(s)` : `−${(room?.beds?.length ?? 1) - totalBeds} lit(s) supprimé(s)`}
              </span>
            )}
            {isEdit && totalBeds <= minBeds && minBeds > 1 && (
              <span style={{ fontSize: 11, color: '#DC2626', marginLeft: 4 }}>Min. atteint ({minBeds} lit{minBeds > 1 ? 's' : ''} occupé/réservé)</span>
            )}
          </div>
        </Field>

        {/* Tarif du séjour — utilisé pour facturer l'hospitalisation */}
        <Field label="Tarif journalier">
          <input style={inp} type="number" min={0} value={dailyRate}
            onChange={e => setDailyRate(e.target.value)} placeholder="Ex : 15000" />
          <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>
            Prix d'une nuit dans cette chambre. Laisser vide ou à 0 si le séjour n'est pas facturé :
            la chambre n'apparaîtra alors pas dans la facturation.
          </div>
        </Field>

        <Field label="Type">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {(Object.entries(ROOM_TYPE_CFG) as [RoomType, typeof ROOM_TYPE_CFG[RoomType]][]).map(([key, cfg]) => (
              <button key={key} onClick={() => setType(key)} style={{
                padding: '9px 10px', borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${type === key ? cfg.color : 'var(--neutral-200)'}`,
                background: type === key ? cfg.bg : 'white', transition: 'all .12s',
                fontSize: 13, fontWeight: 700, color: type === key ? cfg.color : 'var(--neutral-600)',
              }}>{cfg.label}</button>
            ))}
          </div>
        </Field>

        {isEdit && room!.status !== 'full' && room!.status !== 'partial' && (
          <Field label="Statut global">
            <select style={inp} value={status} onChange={e => setStatus(e.target.value as RoomStatus)}>
              <option value="available">Disponible</option>
              <option value="reserved">Réservée</option>
              <option value="maintenance">En maintenance</option>
            </select>
          </Field>
        )}

        <Field label="Notes">
          <textarea style={{ ...inp, height: 56, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Informations complémentaires, équipements…" />
        </Field>

        {error && <div style={{ padding: '10px 14px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: 13 }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 4 }}>
          <button onClick={onClose} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>Annuler</button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '10px 24px', borderRadius: 8, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14, opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer la chambre'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default RoomModal;
