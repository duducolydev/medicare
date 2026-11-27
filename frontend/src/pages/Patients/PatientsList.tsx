import { useState, useEffect, useCallback } from 'react';
import { Badge, Avatar, Button } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useDateFormatter } from '../../context/SettingsContext';
import { adminGetAllPatients } from '../../services/patients';
import { calcAge } from '../../services/dashboard';
import { getActiveLinkedPatients, type ActiveEmergencyInfo } from '../../services/emergency';
import type { Patient } from '../../types';
import { exportCSV, csvFilename } from '../../utils/csv';
import { BLOOD_GROUPS } from './shared';
import CreatePatientModal from './modals/CreatePatientModal';

export default function PatientsList({ onSelect }: { onSelect: (id: string) => void }) {
  const { user: authUser } = useAuth();
  const { fmtDate } = useDateFormatter();
  const [patients,          setPatients]          = useState<Patient[]>([]);
  const [total,             setTotal]             = useState(0);
  const [page,              setPage]              = useState(1);
  const [search,            setSearch]            = useState('');
  const [filter,            setFilter]            = useState({ gender: '', bloodGroup: '' });
  const [loading,           setLoading]           = useState(true);
  const [showCreate,        setShowCreate]        = useState(false);
  const [myPatients,        setMyPatients]        = useState(false);
  const [exporting,         setExporting]         = useState(false);
  const [activeEmergencies, setActiveEmergencies] = useState<Map<string, ActiveEmergencyInfo>>(new Map());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, aer] = await Promise.all([
        adminGetAllPatients({ page, limit: 15, search: search || undefined, ...filter, myPatients: myPatients || undefined }),
        getActiveLinkedPatients().catch(() => ({ activeEmergencies: [] })),
      ]);
      setPatients(r.patients);
      setTotal(r.total);
      setActiveEmergencies(new Map(aer.activeEmergencies.map((e: ActiveEmergencyInfo) => [e.patientId, e])));
    } finally {
      setLoading(false);
    }
  }, [page, search, filter, myPatients]);

  useEffect(() => { load(); }, [load]);

  const handleExportPatients = async () => {
    setExporting(true);
    try {
      const r = await adminGetAllPatients({ limit: 999, search: search || undefined, ...filter, myPatients: myPatients || undefined });
      exportCSV(csvFilename('patients'), [
        'Prénom', 'Nom', 'Email', 'Téléphone', 'Date de naissance', 'Genre',
        'Groupe sanguin', 'Allergies', 'Pathologies chroniques',
        'Assureur', 'N° membre', 'Couverture %', 'VIP',
      ], r.patients.map((p: Patient) => [
        p.user.firstName,
        p.user.lastName,
        p.user.email,
        p.user.phone ?? '',
        p.dateOfBirth ? fmtDate(p.dateOfBirth) : '',
        p.gender === 'M' ? 'Homme' : p.gender === 'F' ? 'Femme' : 'Autre',
        p.bloodGroup ?? '',
        (p.allergies ?? []).join(', '),
        (p.chronicConditions ?? []).join(', '),
        p.insurance?.provider ?? '',
        p.insurance?.memberId ?? '',
        p.insurance?.coverage ?? 0,
        p.isVip ? 'Oui' : 'Non',
      ]));
    } catch { /* silent */ }
    finally { setExporting(false); }
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '20px 28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>Patients · DPE</h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
              {total} patient{total > 1 ? 's' : ''} enregistré{total > 1 ? 's' : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {authUser?.role === 'doctor' && (
              <button
                onClick={() => { setMyPatients(v => !v); setPage(1); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '8px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600,
                  border: `1.5px solid ${myPatients ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
                  background: myPatients ? 'var(--primary-50)' : 'white',
                  color: myPatients ? 'var(--primary-700)' : 'var(--neutral-600)',
                }}
              >
                <Icon name="user" size={13}/>
                Mes patients
              </button>
            )}
            <button
              onClick={handleExportPatients}
              disabled={exporting}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, cursor: exporting ? 'default' : 'pointer', fontSize: 13, fontWeight: 600, border: '1.5px solid var(--neutral-200)', background: 'white', color: 'var(--neutral-600)', opacity: exporting ? 0.6 : 1 }}
            >
              <Icon name={exporting ? 'loader' : 'download'} size={13}/>
              {exporting ? 'Export…' : 'Exporter CSV'}
            </button>
            {authUser?.role === 'admin' && (
              <Button variant="primary" icon="plus" onClick={() => setShowCreate(true)}>Nouveau patient</Button>
            )}
          </div>
        </div>

        {/* Barre de recherche & filtres */}
        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--neutral-50)', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 14px', height: 40 }}>
            <Icon name="search" size={15} color="var(--neutral-400)"/>
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Rechercher par nom, prénom, email..."
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13.5, background: 'transparent', fontFamily: 'inherit' }}
            />
            {search && <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', fontSize: 16, lineHeight: 1 }}>×</button>}
          </div>
          <select value={filter.gender} onChange={e => { setFilter(f => ({ ...f, gender: e.target.value })); setPage(1); }}
            style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13, height: 40, background: 'white', outline: 'none' }}>
            <option value="">Genre — tous</option>
            <option value="M">Homme</option>
            <option value="F">Femme</option>
          </select>
          <select value={filter.bloodGroup} onChange={e => { setFilter(f => ({ ...f, bloodGroup: e.target.value })); setPage(1); }}
            style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '0 12px', fontSize: 13, height: 40, background: 'white', outline: 'none' }}>
            <option value="">Groupe sg. — tous</option>
            {BLOOD_GROUPS.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
        </div>
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--neutral-50)', padding: '16px 28px' }}>
        {loading
          ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[...Array(6)].map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10 }}/>
              ))}
            </div>
          : patients.length === 0
            ? <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--neutral-400)' }}>
                <div style={{ fontSize: 40, marginBottom: 16 }}>🩺</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>Aucun patient trouvé</div>
                <div style={{ fontSize: 13 }}>Modifiez votre recherche ou créez un nouveau patient.</div>
              </div>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {patients.map(p => {
                  const u   = p.user;
                  const age = calcAge(p.dateOfBirth);
                  const activeEmg = activeEmergencies.get(p._id);
                  const urgColors = activeEmg ? ['#DC2626','#EA580C','#CA8A04','#16A34A','#2563EB'][activeEmg.triageLevel - 1] : null;
                  return (
                    <button key={p._id} onClick={() => onSelect(p._id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 14,
                        padding: '14px 18px', background: 'white', borderRadius: 12,
                        border: `1px solid ${activeEmg ? '#FECACA' : 'var(--neutral-100)'}`,
                        borderLeft: activeEmg ? `4px solid ${urgColors}` : undefined,
                        cursor: 'pointer', textAlign: 'left',
                        transition: 'box-shadow 0.15s', boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.08)')}
                      onMouseLeave={e => (e.currentTarget.style.boxShadow = '0 1px 2px rgba(0,0,0,0.03)')}
                    >
                      <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatar} size={40}/>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>
                            {u.firstName} {u.lastName}
                          </span>
                          {activeEmg && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 20, background: '#FEF2F2', border: `1px solid #FECACA`, fontSize: 11, fontWeight: 800, color: urgColors! }}>
                              ⚡ URGENT · N{activeEmg.triageLevel}
                            </span>
                          )}
                          {p.deceased?.date && <Badge tone="neutral" size="xs">✝ Décédé(e)</Badge>}
                          {p.isVip && <Badge tone="primary" size="xs">VIP</Badge>}
                          {!u.isActive && <Badge tone="danger" size="xs">Désactivé</Badge>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', display: 'flex', gap: 10 }}>
                          <span style={{ fontFamily: 'var(--font-mono)' }}>{p.patientId}</span>
                          <span>·</span>
                          <span>{age > 0 ? `${age} ans` : '—'}</span>
                          <span>·</span>
                          <span>{u.email}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        {p.bloodGroup && <Badge tone="neutral" size="xs">Gr. {p.bloodGroup}</Badge>}
                        {p.chronicConditions?.slice(0, 2).map(c => <Badge key={c} tone="warning" size="xs">{c}</Badge>)}
                        {(p.chronicConditions?.length ?? 0) > 2 && <Badge tone="neutral" size="xs">+{(p.chronicConditions?.length ?? 0) - 2}</Badge>}
                      </div>
                      <Icon name="chevron-right" size={14} color="var(--neutral-300)"/>
                    </button>
                  );
                })}

                {/* Pagination */}
                {total > 15 && (
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, paddingTop: 16 }}>
                    <Button variant="secondary" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      Précédent
                    </Button>
                    <span style={{ padding: '8px 14px', fontSize: 13, color: 'var(--neutral-600)' }}>
                      Page {page} / {Math.ceil(total / 15)}
                    </span>
                    <Button variant="secondary" size="sm" onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 15)}>
                      Suivant
                    </Button>
                  </div>
                )}
              </div>
            )
        }
      </div>

      {showCreate && (
        <CreatePatientModal
          onClose={() => setShowCreate(false)}
          onSuccess={p => { setShowCreate(false); load(); onSelect(p._id); }}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// PAGE PRINCIPALE
// ════════════════════════════════════════════════════════════════════════
