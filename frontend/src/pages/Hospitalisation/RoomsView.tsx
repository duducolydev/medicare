import React, { useState, useEffect, useCallback } from 'react';
import { getRooms, deleteRoom, type Room, type RoomStats } from '../../services/rooms';
import { confirmDelete } from '../../lib/confirm';
import { ROOM_TYPE_CFG, ROOM_STATUS_CFG, BED_STATUS_COLOR, inp } from './shared';
import type { DeptOption } from './types';

import RoomModal from './modals/RoomModal';

const RoomsView: React.FC<{ departments: DeptOption[]; isAdmin: boolean }> = ({ departments, isAdmin }) => {
  const [rooms,      setRooms]      = useState<Room[]>([]);
  const [stats,      setStats]      = useState<RoomStats>({ total: 0, available: 0, partial: 0, full: 0, maintenance: 0, reserved: 0, totalBeds: 0, availableBeds: 0, occupiedBeds: 0, reservedBeds: 0 });
  const [loading,    setLoading]    = useState(true);
  const [filterDept, setFilterDept] = useState('');
  const [filterSt,   setFilterSt]   = useState('');
  const [editRoom,   setEditRoom]   = useState<Room | null | undefined>(undefined); // undefined=closed, null=new
  const [toast,      setToast]      = useState('');

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (filterDept) params.department = filterDept;
      if (filterSt)   params.status     = filterSt;
      const { rooms: r, stats: s } = await getRooms(params);
      setRooms(r); setStats(s);
    } catch { } finally { setLoading(false); }
  }, [filterDept, filterSt]);

  useEffect(() => { load(); }, [load]);

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette chambre ?', 'Cette action est irréversible.')) return;
    try { await deleteRoom(id); setRooms(prev => prev.filter(r => r._id !== id)); showToast('Chambre supprimée.'); }
    catch (e: any) { showToast(e.response?.data?.message ?? 'Impossible de supprimer.'); }
  };

  const ST_FILTERS = [
    { value: '',            label: 'Tous statuts' },
    { value: 'available',   label: 'Disponibles'  },
    { value: 'partial',     label: 'Partielles'   },
    { value: 'full',        label: 'Complètes'    },
    { value: 'maintenance', label: 'Maintenance'  },
    { value: 'reserved',    label: 'Réservées'    },
  ];

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '16px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Stats chambres */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {[
          { label: 'Chambres',    value: stats.total,       color: 'var(--neutral-700)', bg: 'var(--neutral-100)' },
          { label: 'Disponibles', value: stats.available,   color: '#059669',            bg: '#F0FDF4' },
          { label: 'Partielles',  value: stats.partial,     color: '#D97706',            bg: '#FFFBEB' },
          { label: 'Complètes',   value: stats.full,        color: '#DC2626',            bg: '#FEF2F2' },
          { label: 'Maintenance', value: stats.maintenance, color: '#6B7280',            bg: '#F9FAFB' },
          { label: 'Réservées',   value: stats.reserved,    color: '#7C3AED',            bg: '#F5F3FF' },
        ].map(s => (
          <div key={s.label} style={{ padding: '10px 16px', borderRadius: 10, background: s.bg, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</span>
            <span style={{ fontSize: 11.5, color: s.color, fontWeight: 600 }}>{s.label}</span>
          </div>
        ))}
      </div>
      {/* Stats lits */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '8px 12px', borderRadius: 10, background: 'var(--neutral-50)', border: '1px solid var(--neutral-100)' }}>
        {[
          { label: 'Lits total', value: stats.totalBeds,     color: 'var(--neutral-700)' },
          { label: 'Disponibles', value: stats.availableBeds, color: '#059669' },
          { label: 'Occupés',     value: stats.occupiedBeds,  color: '#DC2626' },
          { label: 'Réservés',    value: stats.reservedBeds,  color: '#7C3AED' },
        ].map(s => (
          <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6, paddingRight: 12, borderRight: '1px solid var(--neutral-200)' }}>
            <span style={{ fontSize: 16, fontWeight: 800, color: s.color }}>{s.value}</span>
            <span style={{ fontSize: 11, color: s.color, fontWeight: 600 }}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Filtres + bouton add */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ ...inp, width: 200 }}>
          <option value="">Tous les services</option>
          {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 6 }}>
          {ST_FILTERS.map(f => (
            <button key={f.value} onClick={() => setFilterSt(f.value)} style={{
              padding: '7px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 600,
              border: `1.5px solid ${filterSt === f.value ? '#1E40AF' : 'var(--neutral-200)'}`,
              background: filterSt === f.value ? '#EFF6FF' : 'white',
              color: filterSt === f.value ? '#1E40AF' : 'var(--neutral-500)',
            }}>{f.label}</button>
          ))}
        </div>
        <button onClick={() => load()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)' }}>↻</button>
        {isAdmin && (
          <button onClick={() => setEditRoom(null)} style={{ marginLeft: 'auto', padding: '9px 18px', borderRadius: 10, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
            + Nouvelle chambre
          </button>
        )}
      </div>

      {/* Grille */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--neutral-400)' }}>Chargement…</div>
      ) : rooms.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 10 }}>
          <div style={{ fontSize: 36 }}>🛏</div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neutral-700)' }}>Aucune chambre</div>
          <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Cliquez sur "+ Nouvelle chambre" pour commencer.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
          {rooms.map(r => {
            const sc  = ROOM_STATUS_CFG[r.status];
            const tc  = ROOM_TYPE_CFG[r.type];
            const hasOccupied = r.beds.some(b => b.status === 'occupied');
            return (
              <div key={r._id} style={{
                background: 'white', borderRadius: 12,
                border: `1.5px solid ${sc.border}`,
                borderTop: `4px solid ${sc.color}`,
                padding: '16px 16px 14px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
                display: 'flex', flexDirection: 'column', gap: 10,
              }}>
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--neutral-900)', letterSpacing: '-0.03em' }}>{r.number}</div>
                    {r.floor && <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 1 }}>{r.floor}</div>}
                  </div>
                  <span style={{ padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, color: tc.color, background: tc.bg }}>{tc.label}</span>
                </div>

                {/* Service + statut */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 12, color: 'var(--neutral-600)', fontWeight: 500 }}>{r.department?.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: sc.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: sc.color }}>{sc.label}</span>
                  </div>
                </div>

                {/* Grille des lits */}
                {r.beds.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      {r.beds.map(bed => {
                        const bColor  = BED_STATUS_COLOR[bed.status] ?? '#9CA3AF';
                        const patient = bed.currentAdmission?.patient?.user;
                        const tooltip = `Lit ${bed.number} — ${patient ? `${patient.firstName} ${patient.lastName}` : bed.status === 'available' ? 'Disponible' : bed.status === 'reserved' ? 'Réservé' : ''}`;
                        return (
                          <div key={bed.number} title={tooltip} style={{
                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                            padding: '5px 7px', borderRadius: 6, background: bColor + '18', border: `1px solid ${bColor}40`,
                          }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: bColor }} />
                            <span style={{ fontSize: 9, fontWeight: 700, color: bColor }}>Lit {bed.number}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>
                      {r.beds.filter(b => b.status === 'available').length}/{r.beds.length} lit{r.beds.length !== 1 ? 's' : ''} disponible{r.beds.filter(b => b.status === 'available').length !== 1 ? 's' : ''}
                    </div>
                  </div>
                )}

                {/* Patients occupants */}
                {r.beds.filter(b => b.status === 'occupied' && b.currentAdmission?.patient?.user).map(b => (
                  <div key={b.number} style={{ padding: '6px 10px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', fontSize: 12, fontWeight: 600, color: '#DC2626', display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, background: '#DC2626', color: 'white', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>Lit {b.number}</span>
                    {b.currentAdmission!.patient.user.firstName} {b.currentAdmission!.patient.user.lastName}
                  </div>
                ))}

                {/* Notes */}
                {r.notes && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', fontStyle: 'italic', lineHeight: 1.4 }}>{r.notes}</div>}

                {/* Actions */}
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, paddingTop: 4, borderTop: '1px solid var(--neutral-100)', marginTop: 2 }}>
                    <button onClick={() => setEditRoom(r)} style={{
                      flex: 1, padding: '6px', borderRadius: 6, border: '1px solid var(--neutral-200)',
                      background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)',
                    }}>Modifier</button>
                    {!hasOccupied && (
                      <button onClick={() => handleDelete(r._id)} style={{
                        padding: '6px 10px', borderRadius: 6, border: '1px solid #FECACA',
                        background: '#FEF2F2', cursor: 'pointer', fontSize: 12, color: '#DC2626',
                      }}>✕</button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editRoom !== undefined && (
        <RoomModal
          room={editRoom ?? undefined}
          departments={departments}
          existingRooms={rooms}
          onClose={() => setEditRoom(undefined)}
          onSaved={r => {
            setRooms(prev => {
              const idx = prev.findIndex(x => x._id === r._id);
              return idx >= 0 ? prev.map(x => x._id === r._id ? r : x) : [r, ...prev];
            });
            setEditRoom(undefined);
            showToast(editRoom ? 'Chambre mise à jour.' : 'Chambre créée.');
            load();
          }}
        />
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000, padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white', fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>{toast}</div>
      )}
    </div>
  );
};

export default RoomsView;
