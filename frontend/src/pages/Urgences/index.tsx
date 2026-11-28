import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getEmergencies, deleteEmergency, getDepartments,
  type Emergency, type TriageLevel, type DepartmentItem,
} from '../../services/emergency';
import { adminGetAllDoctors } from '../../services/staff';
import { Doctor } from '../../types';
import { usePermissions } from '../../hooks/usePermissions';
import { confirmDelete } from '../../lib/confirm';
import { useDateFormatter } from '../../context/SettingsContext';
import { TRIAGE, inp } from './shared';

import EmergencyCard from './EmergencyCard';
import NewPatientModal from './modals/NewPatientModal';
import TakeChargeModal from './modals/TakeChargeModal';
import OrientModal from './modals/OrientModal';

/**
 * Urgences : tri des passages, prise en charge et orientation.
 *
 * Le fichier unique de ~1 240 lignes a été découpé sans changer le
 * comportement ; les tests de rendu posés avant le découpage servent de
 * contrôle (`index.test.tsx`).
 */

const COLUMNS = [
  { status: 'waiting',     label: 'En attente',    color: '#DC2626', bg: '#FEF2F2' },
  { status: 'in-progress', label: 'En cours',      color: '#1E40AF', bg: '#EFF6FF' },
  { status: 'discharged',  label: 'Orientés',      color: '#059669', bg: '#F0FDF4' },
] as const;

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

const ALL_LEVELS = new Set<TriageLevel>([1, 2, 3, 4, 5]);

const Urgences: React.FC = () => {
  const { isAdmin } = usePermissions();
  const navigate    = useNavigate();
  const { fmtDate } = useDateFormatter();
  const [items,       setItems]       = useState<Emergency[]>([]);
  const [doctors,     setDoctors]     = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [toast,       setToast]       = useState('');

  // ── Filtres ──────────────────────────────────────────────────────────────────
  const [search,        setSearch]        = useState('');
  const [filterDate,    setFilterDate]    = useState(todayStr());
  const [filterLevels,  setFilterLevels]  = useState<Set<TriageLevel>>(new Set(ALL_LEVELS));
  const [filterDoctor,  setFilterDoctor]  = useState('');
  const [hideOriente,   setHideOriente]   = useState(false);

  // ── Modals ───────────────────────────────────────────────────────────────────
  const [showNew, setShowNew]         = useState(false);
  const [takeCharge, setTakeCharge]   = useState<Emergency | null>(null);
  const [orientModal, setOrientModal] = useState<Emergency | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async (date: string) => {
    setLoading(true);
    try {
      const [{ emergencies }, docRes, deptRes] = await Promise.all([
        getEmergencies({ dateFrom: date, dateTo: date }),
        adminGetAllDoctors({ limit: 100 }),
        getDepartments(),
      ]);
      setItems(emergencies);
      setDoctors(docRes.doctors ?? []);
      setDepartments(deptRes.departments ?? []);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(filterDate); }, [load, filterDate]);

  // Rafraîchissement auto toutes les 30 s (uniquement si on regarde aujourd'hui)
  useEffect(() => {
    if (filterDate !== todayStr()) return;
    const id = setInterval(() => load(filterDate), 30_000);
    return () => clearInterval(id);
  }, [load, filterDate]);

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette entrée ?')) return;
    await deleteEmergency(id);
    setItems(prev => prev.filter(e => e._id !== id));
    showToast('Entrée supprimée.');
  };

  const upsert = (updated: Emergency) =>
    setItems(prev => prev.map(e => e._id === updated._id ? updated : e));

  const toggleLevel = (n: TriageLevel) =>
    setFilterLevels(prev => {
      const next = new Set(prev);
      next.has(n) ? next.delete(n) : next.add(n);
      return next;
    });

  // Application des filtres client-side
  const filtered = items.filter(e => {
    if (!filterLevels.has(e.triageLevel)) return false;
    if (filterDoctor) {
      const docId = (e.assignedDoctor as any)?._id ?? e.assignedDoctor;
      if (docId !== filterDoctor) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      if (!e.patientName.toLowerCase().includes(q) && !e.motif.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const visibleColumns = hideOriente
    ? COLUMNS.filter(c => c.status !== 'discharged')
    : COLUMNS;

  const byStatus = (status: string) => filtered.filter(e => e.status === status);

  // Stats (toujours sur items non filtrés)
  const total      = items.length;
  const waiting    = items.filter(e => e.status === 'waiting').length;
  const inProgress = items.filter(e => e.status === 'in-progress').length;
  const discharged = items.filter(e => e.status === 'discharged').length;

  const criticalWaiting = items.filter(e => e.status === 'waiting' && e.triageLevel <= 2).length;

  const isToday = filterDate === todayStr();
  const dateLabel = isToday
    ? fmtDate(new Date())
    : fmtDate(new Date(filterDate + 'T12:00:00'));

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>

        {/* Titre + bouton */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>
                Urgences
              </h1>
              {criticalWaiting > 0 && isToday && (
                <span style={{ padding: '3px 10px', borderRadius: 20, background: '#FEF2F2', border: '1px solid #FECACA', fontSize: 12, fontWeight: 700, color: '#DC2626' }}>
                  ⚠ {criticalWaiting} critique{criticalWaiting > 1 ? 's' : ''} en attente
                </span>
              )}
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--neutral-500)' }}>
              {isToday ? 'Aujourd\'hui · ' : ''}{dateLabel}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* Toggle masquer orientés */}
            <button
              onClick={() => setHideOriente(v => !v)}
              title={hideOriente ? 'Afficher les orientés' : 'Masquer les orientés'}
              style={{
                padding: '9px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                border: `1px solid ${hideOriente ? '#1E40AF' : 'var(--neutral-200)'}`,
                background: hideOriente ? '#EFF6FF' : 'white',
                color: hideOriente ? '#1E40AF' : 'var(--neutral-500)',
                transition: 'all .15s',
              }}
            >
              {hideOriente ? '⊕ Afficher orientés' : '⊖ Masquer orientés'}
            </button>
            <button onClick={() => setShowNew(true)} style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '10px 20px',
              borderRadius: 10, background: '#DC2626', color: 'white', border: 'none',
              cursor: 'pointer', fontWeight: 700, fontSize: 14,
            }}>
              + Nouveau patient
            </button>
          </div>
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 28, marginBottom: 14, alignItems: 'center' }}>
          {[
            { label: 'Total',      value: total,      color: 'var(--neutral-700)' },
            { label: 'En attente', value: waiting,    color: '#DC2626'            },
            { label: 'En cours',   value: inProgress, color: '#1E40AF'            },
            { label: 'Orientés',   value: discharged, color: '#059669'            },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: s.color }}>{s.value}</span>
              <span style={{ fontSize: 12.5, color: 'var(--neutral-500)', lineHeight: 1.2 }}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Barre de filtres */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', paddingBottom: 14 }}>

          {/* Date */}
          <input
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
            style={{ ...inp, width: 160, cursor: 'pointer' }}
          />

          {/* Niveaux de triage — toggles */}
          <div style={{ display: 'flex', gap: 5 }}>
            {([1, 2, 3, 4, 5] as TriageLevel[]).map(n => {
              const t = TRIAGE[n];
              const active = filterLevels.has(n);
              return (
                <button key={n} onClick={() => toggleLevel(n)} style={{
                  padding: '5px 10px', borderRadius: 20, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                  border: `1.5px solid ${active ? t.color : 'var(--neutral-200)'}`,
                  background: active ? t.bg : 'white',
                  color: active ? t.color : 'var(--neutral-400)',
                  transition: 'all .12s',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: active ? t.color : 'var(--neutral-300)', flexShrink: 0 }} />
                  N{n}
                </button>
              );
            })}
          </div>

          {/* Médecin */}
          <select
            value={filterDoctor}
            onChange={e => setFilterDoctor(e.target.value)}
            style={{ ...inp, width: 220 }}
          >
            <option value="">Tous les médecins</option>
            {doctors.map(d => (
              <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>
            ))}
          </select>

          {/* Recherche */}
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher un patient…"
            style={{ ...inp, width: 210 }}
          />

          {/* Reset filtres */}
          {(filterDate !== todayStr() || filterLevels.size < 5 || filterDoctor || search) && (
            <button onClick={() => { setFilterDate(todayStr()); setFilterLevels(new Set(ALL_LEVELS)); setFilterDoctor(''); setSearch(''); }}
              style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {/* Kanban */}
      {loading ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--neutral-400)' }}>Chargement…</div>
      ) : (
        <div style={{
          flex: 1, display: 'grid',
          gridTemplateColumns: visibleColumns.length === 2 ? '1fr 1fr' : '1fr 1fr 1fr',
          gap: 1, overflow: 'hidden', background: 'var(--neutral-200)',
        }}>
          {visibleColumns.map(col => {
            const colItems = byStatus(col.status);
            return (
              <div key={col.status} style={{ background: 'var(--neutral-50)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Column header */}
                <div style={{ padding: '14px 16px 10px', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: col.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)' }}>{col.label}</span>
                    <span style={{
                      marginLeft: 'auto', minWidth: 22, height: 22, borderRadius: 11,
                      background: colItems.length > 0 ? col.bg : 'var(--neutral-100)',
                      border: `1px solid ${colItems.length > 0 ? col.color + '40' : 'var(--neutral-200)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 700, color: colItems.length > 0 ? col.color : 'var(--neutral-400)',
                      padding: '0 6px',
                    }}>{colItems.length}</span>
                  </div>
                </div>

                {/* Cards */}
                <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {colItems.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--neutral-400)', fontSize: 13 }}>
                      {col.status === 'waiting' ? 'Aucun patient en attente' : col.status === 'in-progress' ? 'Aucune prise en charge en cours' : 'Aucune sortie ce jour'}
                    </div>
                  ) : (
                    colItems.map(item => (
                      <EmergencyCard
                        key={item._id}
                        item={item}
                        isAdmin={isAdmin}
                        onTakeCharge={() => setTakeCharge(item)}
                        onOrient={() => setOrientModal(item)}
                        onDelete={() => handleDelete(item._id)}
                        onViewDossier={id => navigate('/patients', { state: { openPatientId: id } })}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      {showNew && (
        <NewPatientModal
          onClose={() => setShowNew(false)}
          onSaved={e => { setItems(prev => [e, ...prev]); setShowNew(false); showToast('Patient admis aux urgences.'); }}
        />
      )}
      {takeCharge && (
        <TakeChargeModal
          emergency={takeCharge} doctors={doctors} departments={departments}
          onClose={() => setTakeCharge(null)}
          onSaved={e => { upsert(e); setTakeCharge(null); showToast('Prise en charge enregistrée.'); }}
        />
      )}
      {orientModal && (
        <OrientModal
          emergency={orientModal} departments={departments}
          onClose={() => setOrientModal(null)}
          onSaved={e => { upsert(e); setOrientModal(null); showToast('Patient orienté.'); }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 2000,
          padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white',
          fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
        }}>{toast}</div>
      )}
    </div>
  );
};

export default Urgences;
