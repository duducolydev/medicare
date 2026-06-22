import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api';
import Badge from '../../../components/ui/Badge';
import Icon from '../../../components/ui/Icon';
import Button from '../../../components/ui/Button';

interface AuditEntry {
  _id: string;
  userId?:    string;
  userEmail:  string;
  role:       string;
  action:     string;
  resource:   string;
  resourceId?: string;
  details?:   string;
  ip:         string;
  userAgent?: string;
  success:    boolean;
  timestamp:  string;
}

const ACTION_TONE: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  LOGIN:          'success',
  LOGIN_FAILED:   'danger',
  LOGOUT:         'neutral',
  VIEW:           'neutral',
  CREATE:         'primary',
  UPDATE:         'warning',
  DELETE:         'danger',
  DOWNLOAD:       'primary',
  '2FA_ENABLED':  'success',
  '2FA_DISABLED': 'warning',
  PASSWORD_RESET: 'warning',
};

const ROLE_TONE: Record<string, 'primary' | 'danger' | 'warning' | 'neutral'> = {
  admin:   'danger',
  doctor:  'primary',
  staff:   'warning',
  patient: 'neutral',
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function TabAuditLog() {
  const [logs,       setLogs]       = useState<AuditEntry[]>([]);
  const [total,      setTotal]      = useState(0);
  const [page,       setPage]       = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading,    setLoading]    = useState(false);

  const [filters, setFilters] = useState({ action: '', resource: '', success: '', dateFrom: '', dateTo: '' });

  const fetchLogs = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(p), limit: '50' });
      if (filters.action)   params.set('action',   filters.action);
      if (filters.resource) params.set('resource', filters.resource);
      if (filters.success !== '') params.set('success', filters.success);
      if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters.dateTo)   params.set('dateTo',   filters.dateTo);

      const { data } = await api.get(`/audit?${params}`);
      setLogs(data.logs);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      setPage(p);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchLogs(1); }, [fetchLogs]);

  const setFilter = (key: string, val: string) => setFilters(f => ({ ...f, [key]: val }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Stats rapides ── */}
      <div style={{ display: 'flex', gap: 12 }}>
        {[
          { label: 'Total événements', value: total, icon: 'clock', color: 'var(--primary-700)', bg: 'var(--primary-50)' },
        ].map(s => (
          <div key={s.label} style={{ background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 12, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={s.icon} size={18} color={s.color}/>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)', fontFamily: 'var(--font-mono)' }}>{s.value}</div>
              <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{s.label}</div>
            </div>
          </div>
        ))}
        <div style={{ marginLeft: 'auto' }}>
          <Button variant="ghost" size="sm" icon="refresh-cw" onClick={() => fetchLogs(1)} loading={loading}>
            Actualiser
          </Button>
        </div>
      </div>

      {/* ── Filtres ── */}
      <div style={{ background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 12, padding: '16px 20px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Action</label>
          <select value={filters.action} onChange={e => setFilter('action', e.target.value)} style={{ height: 34, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'white' }}>
            <option value="">Toutes</option>
            {['LOGIN','LOGIN_FAILED','LOGOUT','VIEW','CREATE','UPDATE','DELETE','DOWNLOAD','2FA_ENABLED','2FA_DISABLED','PASSWORD_RESET'].map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ressource</label>
          <select value={filters.resource} onChange={e => setFilter('resource', e.target.value)} style={{ height: 34, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'white' }}>
            <option value="">Toutes</option>
            {['auth','patient','appointment','consultation','invoice','document','settings','user','lab','pharmacy'].map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Statut</label>
          <select value={filters.success} onChange={e => setFilter('success', e.target.value)} style={{ height: 34, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'white' }}>
            <option value="">Tous</option>
            <option value="true">Succès</option>
            <option value="false">Échec</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Du</label>
          <input type="date" value={filters.dateFrom} onChange={e => setFilter('dateFrom', e.target.value)} style={{ height: 34, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'white' }}/>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Au</label>
          <input type="date" value={filters.dateTo} onChange={e => setFilter('dateTo', e.target.value)} style={{ height: 34, border: '1px solid var(--neutral-200)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'white' }}/>
        </div>

        <Button variant="ghost" size="sm" icon="x" onClick={() => setFilters({ action: '', resource: '', success: '', dateFrom: '', dateTo: '' })}>
          Réinitialiser
        </Button>
      </div>

      {/* ── Table ── */}
      <div style={{ background: 'white', border: '1px solid var(--neutral-200)', borderRadius: 12, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--neutral-400)' }}>
            <Icon name="loader" size={24} color="var(--neutral-300)"/>
            <div style={{ fontSize: 13, marginTop: 8 }}>Chargement…</div>
          </div>
        ) : logs.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--neutral-400)' }}>
            <Icon name="clock" size={32} color="var(--neutral-200)"/>
            <div style={{ fontSize: 14, marginTop: 12, fontWeight: 600 }}>Aucun événement</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Ajustez les filtres ou revenez plus tard.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-200)' }}>
                {['Horodatage', 'Utilisateur', 'Action', 'Ressource', 'IP', 'Statut'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map((log, i) => (
                <tr key={log._id} style={{ borderBottom: '1px solid var(--neutral-100)', background: i % 2 === 0 ? 'white' : 'var(--neutral-50)' }}>
                  <td style={{ padding: '10px 16px', whiteSpace: 'nowrap', color: 'var(--neutral-600)', fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                    {fmtDate(log.timestamp)}
                  </td>
                  <td style={{ padding: '10px 16px', maxWidth: 180 }}>
                    <div style={{ fontWeight: 600, color: 'var(--neutral-800)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.userEmail}</div>
                    <Badge tone={ROLE_TONE[log.role] ?? 'neutral'} size="xs">{log.role}</Badge>
                  </td>
                  <td style={{ padding: '10px 16px' }}>
                    <Badge tone={ACTION_TONE[log.action] ?? 'neutral'} size="xs">{log.action}</Badge>
                  </td>
                  <td style={{ padding: '10px 16px', color: 'var(--neutral-600)' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{log.resource}</span>
                    {log.details && <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 2 }}>{log.details}</div>}
                  </td>
                  <td style={{ padding: '10px 16px', color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)', fontSize: 11, whiteSpace: 'nowrap' }}>
                    {log.ip}
                  </td>
                  <td style={{ padding: '10px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: log.success ? 'var(--success-500)' : 'var(--danger-500)' }}/>
                      <span style={{ color: log.success ? 'var(--success-700)' : 'var(--danger-700)', fontWeight: 600, fontSize: 11.5 }}>
                        {log.success ? 'Succès' : 'Échec'}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Pagination ── */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <Button variant="ghost" size="sm" icon="chevron-left" disabled={page <= 1} onClick={() => fetchLogs(page - 1)}>
            Précédent
          </Button>
          <span style={{ fontSize: 13, color: 'var(--neutral-500)' }}>Page {page} / {totalPages}</span>
          <Button variant="ghost" size="sm" iconRight="chevron-right" disabled={page >= totalPages} onClick={() => fetchLogs(page + 1)}>
            Suivant
          </Button>
        </div>
      )}
    </div>
  );
}
