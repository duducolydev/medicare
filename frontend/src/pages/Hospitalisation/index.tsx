import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getAdmissions, getAdmissionStats, deleteAdmission,
  type Admission, type AdmissionStatus,
} from '../../services/hospitalisation';
import { getRooms } from '../../services/rooms';
import { adminGetAllDoctors } from '../../services/staff';
import { usePermissions } from '../../hooks/usePermissions';
import { confirmDelete } from '../../lib/confirm';
import { useDateFormatter } from '../../context/SettingsContext';
import { stayDuration, inp } from './shared';
import type { DeptOption } from './types';

import { StatusBadge, SourceBadge } from './badges';
import RoomsView from './RoomsView';
import NewAdmissionModal from './modals/NewAdmissionModal';
import UpdateModal from './modals/UpdateModal';
import DischargeModal from './modals/DischargeModal';

/**
 * Hospitalisation : séjours en cours, sorties et occupation des chambres.
 *
 * Le fichier unique de ~1 220 lignes a été découpé sans changer le
 * comportement ; les tests de rendu posés avant le découpage servent de
 * contrôle (`index.test.tsx`).
 */

type TabStatus = 'all' | AdmissionStatus;
type PageView  = 'admissions' | 'rooms';

const Hospitalisation: React.FC = () => {
  const { isAdmin } = usePermissions();
  const navigate    = useNavigate();
  const { fmtDate } = useDateFormatter();

  const [view,        setView]        = useState<PageView>('admissions');
  const [admissions,  setAdmissions]  = useState<Admission[]>([]);
  const [doctors,     setDoctors]     = useState<{ _id: string; specialty: string; user: { firstName: string; lastName: string } }[]>([]);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [stats,       setStats]       = useState({ admitted: 0, inCare: 0, dischargedToday: 0, totalActive: 0, avgStayDays: 0 });
  const [loading,     setLoading]     = useState(true);
  const [toast,       setToast]       = useState('');

  const [activeTab,    setActiveTab]    = useState<TabStatus>('all');
  const [filterDept,   setFilterDept]   = useState('');
  const [filterDoctor, setFilterDoctor] = useState('');
  const [search,       setSearch]       = useState('');

  const [showNew,    setShowNew]    = useState(false);
  const [editModal,  setEditModal]  = useState<Admission | null>(null);
  const [dischargeM, setDischargeM] = useState<Admission | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (activeTab !== 'all') params.status = activeTab;
      if (filterDept)   params.department = filterDept;
      if (filterDoctor) params.doctor     = filterDoctor;
      if (search)       params.search     = search;

      const [admsRes, docRes, statsRes] = await Promise.all([
        getAdmissions(params),
        adminGetAllDoctors({ limit: 100 }),
        getAdmissionStats().catch(() => ({ admitted: 0, inCare: 0, dischargedToday: 0, totalActive: 0, avgStayDays: 0 })),
      ]);
      setAdmissions(admsRes.admissions);
      setDoctors(docRes.doctors ?? []);
      setStats(statsRes);

      const deptSet = new Map<string, DeptOption>();
      admsRes.admissions.forEach(a => {
        const d = a.department as any;
        if (d?._id) deptSet.set(d._id, { _id: d._id, name: d.name, floor: d.floor });
      });
      if (deptSet.size > 0) setDepartments(Array.from(deptSet.values()));
      else {
        // Fallback: load from rooms if no admissions yet
        getRooms().then(({ rooms }) => {
          const ds = new Map<string, DeptOption>();
          rooms.forEach(r => { if (r.department?._id) ds.set(r.department._id, { _id: r.department._id, name: r.department.name }); });
          if (ds.size > 0) setDepartments(Array.from(ds.values()));
        }).catch(() => {});
      }
    } catch { } finally { setLoading(false); }
  }, [activeTab, filterDept, filterDoctor, search]);

  useEffect(() => { load(); }, [load]);

  const upsert = (updated: Admission) =>
    setAdmissions(prev => prev.map(a => a._id === updated._id ? updated : a));

  const handleDelete = async (id: string) => {
    if (!await confirmDelete('Supprimer cette admission ?')) return;
    await deleteAdmission(id);
    setAdmissions(prev => prev.filter(a => a._id !== id));
    showToast('Admission supprimée.');
  };

  const TABS: { key: TabStatus; label: string; count?: number }[] = [
    { key: 'all',        label: 'Toutes',   count: stats.totalActive + stats.dischargedToday },
    { key: 'admitted',   label: 'Admis',    count: stats.admitted     },
    { key: 'in-care',    label: 'En soins', count: stats.inCare       },
    { key: 'discharged', label: 'Sortis'                              },
  ];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* Header */}
      <div style={{ padding: '20px 28px 0', background: 'white', borderBottom: '1px solid var(--neutral-100)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--neutral-900)' }}>Hospitalisation</h1>
            <p style={{ margin: '3px 0 0', fontSize: 13.5, color: 'var(--neutral-500)' }}>Gestion des patients hospitalisés et des chambres</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {view === 'admissions' && (
              <button onClick={() => setShowNew(true)} style={{ padding: '10px 20px', borderRadius: 10, background: '#1E40AF', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
                + Admettre un patient
              </button>
            )}
          </div>
        </div>

        {/* KPIs */}
        <div style={{ display: 'flex', gap: 24, marginBottom: 14, flexWrap: 'wrap' }}>
          {[
            { label: 'Patients actifs',     value: stats.totalActive,     color: '#1E40AF' },
            { label: 'Admis',               value: stats.admitted,        color: '#7C3AED' },
            { label: 'En soins actifs',     value: stats.inCare,          color: '#059669' },
            { label: 'Sorties aujourd\'hui',value: stats.dischargedToday, color: '#6B7280' },
            { label: 'Durée moy.',          value: `${stats.avgStayDays}j`,color: '#0D9488' },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 22, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.value}</span>
              <span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Navigation principale */}
        <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--neutral-100)', marginBottom: -1 }}>
          {([
            { key: 'admissions', label: 'Admissions' },
            { key: 'rooms',      label: 'Chambres'   },
          ] as { key: PageView; label: string }[]).map(v => (
            <button key={v.key} onClick={() => setView(v.key)} style={{
              padding: '10px 20px', border: 'none', background: 'none', cursor: 'pointer',
              fontSize: 14, fontWeight: view === v.key ? 700 : 500,
              color: view === v.key ? '#1E40AF' : 'var(--neutral-500)',
              borderBottom: view === v.key ? '2px solid #1E40AF' : '2px solid transparent',
              transition: 'all .15s',
            }}>{v.label}</button>
          ))}

          {/* Onglets de statut (seulement si vue Admissions) */}
          {view === 'admissions' && (
            <div style={{ display: 'flex', marginLeft: 20, borderLeft: '1px solid var(--neutral-200)', paddingLeft: 20 }}>
              {TABS.map(t => (
                <button key={t.key} onClick={() => setActiveTab(t.key)} style={{
                  padding: '10px 14px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 13, fontWeight: activeTab === t.key ? 700 : 500,
                  color: activeTab === t.key ? '#1E40AF' : 'var(--neutral-500)',
                  borderBottom: activeTab === t.key ? '2px solid #1E40AF' : '2px solid transparent',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}>
                  {t.label}
                  {t.count !== undefined && (
                    <span style={{ minWidth: 18, height: 18, borderRadius: 9, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px', background: activeTab === t.key ? '#EFF6FF' : 'var(--neutral-100)', color: activeTab === t.key ? '#1E40AF' : 'var(--neutral-500)' }}>
                      {t.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Contenu : Admissions */}
      {view === 'admissions' && (
        <>
          {/* Filtres */}
          <div style={{ padding: '12px 28px', background: 'white', borderBottom: '1px solid var(--neutral-100)', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher par nom, motif, chambre…" style={{ ...inp, width: 260 }} />
            <select value={filterDept} onChange={e => setFilterDept(e.target.value)} style={{ ...inp, width: 180 }}>
              <option value="">Tous les services</option>
              {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
            </select>
            <select value={filterDoctor} onChange={e => setFilterDoctor(e.target.value)} style={{ ...inp, width: 220 }}>
              <option value="">Tous les médecins</option>
              {doctors.map(d => <option key={d._id} value={d._id}>Dr. {d.user.firstName} {d.user.lastName}</option>)}
            </select>
            {(search || filterDept || filterDoctor) && (
              <button onClick={() => { setSearch(''); setFilterDept(''); setFilterDoctor(''); }}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-500)', whiteSpace: 'nowrap' }}>
                Réinitialiser
              </button>
            )}
            <button onClick={() => load()} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12.5, color: 'var(--neutral-600)', marginLeft: 'auto' }}>↻ Actualiser</button>
          </div>

          {/* Table */}
          <div style={{ flex: 1, overflow: 'auto', padding: '16px 28px' }}>
            {loading ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--neutral-400)' }}>Chargement…</div>
            ) : admissions.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 240, gap: 12 }}>
                <div style={{ fontSize: 40 }}>🏥</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--neutral-700)' }}>Aucune hospitalisation</div>
                <div style={{ fontSize: 13.5, color: 'var(--neutral-400)' }}>
                  {search || filterDept || filterDoctor || activeTab !== 'all' ? 'Aucun résultat pour ces filtres.' : 'Cliquez sur "+ Admettre un patient" pour commencer.'}
                </div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 12, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.4fr 1.2fr 90px 70px 90px 130px', padding: '11px 18px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
                  <span>Patient</span><span>Médecin · Service</span><span>Motif</span><span>Chambre</span><span>Séjour</span><span>Statut</span><span style={{ textAlign: 'right' }}>Actions</span>
                </div>
                {admissions.map(a => {
                  const p    = a.patient  as any;
                  const doc  = a.doctor   as any;
                  const dept = a.department as any;
                  const isDischarged = a.status === 'discharged';
                  return (
                    <div key={a._id} style={{ display: 'grid', gridTemplateColumns: '2fr 1.4fr 1.2fr 90px 70px 90px 130px', padding: '14px 18px', borderBottom: '1px solid var(--neutral-50)', alignItems: 'center', opacity: isDischarged ? 0.7 : 1 }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--neutral-50)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, background: '#EFF6FF', color: '#1E40AF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800 }}>
                          {p?.user?.firstName?.[0]}{p?.user?.lastName?.[0]}
                        </div>
                        <div>
                          <button onClick={() => navigate('/patients', { state: { openPatientId: a.patient._id } })} style={{ display: 'block', fontWeight: 700, fontSize: 13.5, color: '#1E40AF', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
                            {p?.user?.firstName} {p?.user?.lastName}
                          </button>
                          <div style={{ display: 'flex', gap: 6, marginTop: 2, alignItems: 'center' }}>
                            <span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'monospace' }}>{p?.patientId}</span>
                            <SourceBadge source={a.admissionSource} />
                          </div>
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-800)' }}>Dr. {doc?.user?.firstName} {doc?.user?.lastName}</div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>{dept?.name}</div>
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--neutral-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={a.motif}>{a.motif}</div>

                      <div>
                        {a.room
                          ? <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: 'var(--neutral-800)', background: 'var(--neutral-100)', padding: '3px 8px', borderRadius: 6 }}>{a.room}</span>
                          : <span style={{ fontSize: 12, color: 'var(--neutral-300)' }}>—</span>
                        }
                      </div>

                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-700)' }}>
                        {stayDuration(a.admissionDate, a.dischargeDate ?? undefined)}
                      </div>

                      <div><StatusBadge status={a.status} /></div>

                      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                        {!isDischarged && (
                          <>
                            <button onClick={() => setEditModal(a)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--neutral-600)', whiteSpace: 'nowrap' }}>Suivi</button>
                            <button onClick={() => setDischargeM(a)} style={{ padding: '5px 10px', borderRadius: 6, border: '1px solid #BBF7D0', background: '#F0FDF4', cursor: 'pointer', fontSize: 12, fontWeight: 700, color: '#059669', whiteSpace: 'nowrap' }}>Sortie →</button>
                          </>
                        )}
                        {isDischarged && <span style={{ fontSize: 12, color: 'var(--neutral-400)', fontStyle: 'italic' }}>Sorti {a.dischargeDate ? fmtDate(a.dischargeDate) : ''}</span>}
                        {isAdmin && (
                          <button onClick={() => handleDelete(a._id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-300)', fontSize: 14, padding: '3px 5px' }}
                            onMouseEnter={e => e.currentTarget.style.color = '#DC2626'}
                            onMouseLeave={e => e.currentTarget.style.color = 'var(--neutral-300)'}
                            title="Supprimer">✕</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Contenu : Chambres */}
      {view === 'rooms' && <RoomsView departments={departments} isAdmin={isAdmin} />}

      {/* Modals */}
      {showNew && (
        <NewAdmissionModal doctors={doctors} departments={departments} onClose={() => setShowNew(false)}
          onSaved={a => { setAdmissions(prev => [a, ...prev]); setShowNew(false); showToast('Patient hospitalisé avec succès.'); }} />
      )}
      {editModal && (
        <UpdateModal admission={editModal} doctors={doctors} departments={departments} onClose={() => setEditModal(null)}
          onSaved={a => { upsert(a); setEditModal(null); showToast('Dossier mis à jour.'); }} />
      )}
      {dischargeM && (
        <DischargeModal admission={dischargeM} onClose={() => setDischargeM(null)}
          onSaved={a => { upsert(a); setDischargeM(null); showToast('Sortie enregistrée.'); load(); }} />
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 2000, padding: '12px 20px', borderRadius: 10, background: '#0F172A', color: 'white', fontSize: 14, fontWeight: 600, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>{toast}</div>
      )}
    </div>
  );
};

export default Hospitalisation;
