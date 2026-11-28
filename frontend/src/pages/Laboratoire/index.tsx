import { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import {
  getLabTests, getLabRequests,
  type LabTest, type LabRequest, type LabUrgency,
} from '../../services/laboratory';
import { URGENCY_LABEL, URGENCY_TONE } from './shared';
import RequestCard from './RequestCard';
import RequestDetail from './RequestDetail';
import CatalogueTab from './CatalogueTab';
import EnterResultsModal from './modals/EnterResultsModal';
import NewRequestModal from './modals/NewRequestModal';

/**
 * Laboratoire : demandes d'analyses, saisie des résultats et catalogue.
 *
 * Le fichier unique de ~1 300 lignes a été découpé sans changer le
 * comportement ; les tests de rendu posés avant le découpage servent de
 * contrôle (`index.test.tsx`).
 */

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
