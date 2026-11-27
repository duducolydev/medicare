import { useState, useEffect } from 'react';
import Icon from '../../../components/ui/Icon';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter } from '../../../context/SettingsContext';
import { getPatientDocuments, downloadDocumentFile } from '../../../services/patients';
import type { PatientDocument } from '../../../types';
import { DOC_TYPE_LABELS, DOC_TYPE_ICON, DOC_TYPE_COLOR, fmtBytes } from '../shared';

export default function DocumentsSection() {
  const { fmtDate } = useDateFormatter();
  const { profile } = usePatientAuth();
  const [docs,    setDocs]    = useState<PatientDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState<string>('all');
  const [dlId,    setDlId]    = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setLoading(true);
    getPatientDocuments(profile._id)
      .then(r => setDocs(r.documents))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  }, [profile]);

  const types = ['all', ...Array.from(new Set(docs.map(d => d.type)))];
  const filtered = filter === 'all' ? docs : docs.filter(d => d.type === filter);

  const handleDownload = async (doc: PatientDocument) => {
    setDlId(doc._id);
    try { await downloadDocumentFile(doc); }
    finally { setDlId(null); }
  };

  return (
    <div style={{ padding: '28px 32px 40px', maxWidth: 960 }}>

      {/* Filtres par type */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 24 }}>
        {types.map(t => (
          <button key={t} onClick={() => setFilter(t)} style={{
            padding: '6px 14px', borderRadius: 99, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
            background: filter === t ? 'var(--primary-700)' : 'white',
            color: filter === t ? 'white' : 'var(--neutral-600)',
            border: filter === t ? 'none' : '1px solid var(--neutral-200)',
          }}>
            {t === 'all' ? `Tous (${docs.length})` : `${DOC_TYPE_LABELS[t] ?? t} (${docs.filter(d => d.type === t).length})`}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 76, borderRadius: 14 }}/>)}
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '64px 0', color: 'var(--neutral-400)' }}>
          <div style={{ fontSize: 40, marginBottom: 14 }}>📂</div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun document disponible</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>Vos ordonnances et résultats apparaîtront ici.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map(doc => {
            const colors = DOC_TYPE_COLOR[doc.type] ?? DOC_TYPE_COLOR['autre'];
            const icon   = DOC_TYPE_ICON[doc.type] ?? '📎';
            const date   = fmtDate(doc.createdAt);
            const byName = doc.uploadedBy ? `${doc.uploadedBy.firstName} ${doc.uploadedBy.lastName}` : '';
            return (
              <div key={doc._id} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px', background: 'white', borderRadius: 16, border: '1px solid #f3f4f6', boxShadow: '0 1px 6px rgba(0,0,0,0.04)' }}>
                {/* Icône type */}
                <div style={{ width: 46, height: 46, borderRadius: 14, background: colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>
                  {icon}
                </div>

                {/* Infos */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.title}</span>
                    <span style={{ padding: '2px 8px', borderRadius: 99, background: colors.bg, color: colors.text, fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{DOC_TYPE_LABELS[doc.type] ?? doc.type}</span>
                    {doc.isGenerated && <span style={{ padding: '2px 8px', borderRadius: 99, background: '#f0fdf4', color: '#15803d', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>Généré</span>}
                  </div>
                  <div style={{ fontSize: 12, color: '#9ca3af' }}>
                    {date}{byName ? ` · ${doc.uploadedBy.role === 'doctor' ? 'Dr. ' : ''}${byName}` : ''} · {fmtBytes(doc.size)}
                  </div>
                  {doc.description && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.description}</div>}
                </div>

                {/* Bouton télécharger */}
                <button onClick={() => handleDownload(doc)} disabled={dlId === doc._id} style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 10,
                  background: 'var(--primary-50)', color: 'var(--primary-700)', border: 'none', cursor: dlId === doc._id ? 'wait' : 'pointer',
                  fontSize: 13, fontWeight: 600, flexShrink: 0, opacity: dlId === doc._id ? 0.6 : 1,
                }}>
                  <Icon name={dlId === doc._id ? 'loader' : 'download'} size={15} color="var(--primary-700)"/>
                  {dlId === doc._id ? 'Téléchargement…' : 'Télécharger'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Section Mes consultations ────────────────────────────────────────────────

