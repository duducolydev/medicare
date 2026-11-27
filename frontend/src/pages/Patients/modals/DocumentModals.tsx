import { useState, useRef } from 'react';
import { Button } from '../../../components/ui';
import {
  uploadPatientDocument, deletePatientDocument, downloadDocumentFile,
} from '../../../services/patients';
import type { PatientDocument, DocType } from '../../../types';
import { confirmDelete } from '../../../lib/confirm';
import { Field, Input, Select, DOC_TYPE_OPTIONS, fmtSize } from '../shared';

export function DocActions({ doc, authUser, onDelete }: {
  doc: PatientDocument;
  authUser: { _id: string; role: string } | null;
  onDelete: () => void;
}) {
  const [dlLoading, setDlLoading] = useState(false);

  const handleDownload = async () => {
    setDlLoading(true);
    try {
      await downloadDocumentFile(doc);
    } catch {
      alert('Erreur lors du téléchargement.');
    } finally {
      setDlLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
      <button
        onClick={handleDownload}
        disabled={dlLoading}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, background: dlLoading ? 'var(--neutral-100)' : 'var(--primary-50)', color: 'var(--primary-700)', fontSize: 12.5, fontWeight: 600, border: '1px solid var(--primary-200)', cursor: dlLoading ? 'default' : 'pointer' }}
      >
        {dlLoading ? '…' : '↓ Télécharger'}
      </button>
      {(authUser?.role === 'admin' || doc.uploadedBy?._id === authUser?._id) && (
        <button
          onClick={async () => {
            if (!await confirmDelete('Supprimer ce document ?')) return;
            await deletePatientDocument(doc._id);
            onDelete();
          }}
          style={{ padding: '6px 10px', borderRadius: 8, background: 'var(--danger-50)', color: 'var(--danger-600)', fontSize: 12.5, fontWeight: 600, border: '1px solid var(--danger-200)', cursor: 'pointer' }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : AJOUTER UN DOCUMENT
// ════════════════════════════════════════════════════════════════════════

export function DocUploadModal({ patientId, onClose, onSuccess }: {
  patientId: string;
  onClose: () => void;
  onSuccess: (doc: PatientDocument) => void;
}) {
  const [file,        setFile]        = useState<File | null>(null);
  const [type,        setType]        = useState<DocType>('autre');
  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async () => {
    if (!file)         { setError('Sélectionnez un fichier.'); return; }
    if (!title.trim()) { setError('Le titre est requis.');     return; }
    setLoading(true); setError('');
    try {
      const r = await uploadPatientDocument(patientId, file, { type, title, description: description || undefined });
      onSuccess(r.document);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Erreur lors du téléversement.');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: '100%', maxWidth: 480, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Ajouter un document</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 22, color: 'var(--neutral-400)', lineHeight: 1 }}>×</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label="Type">
            <Select value={type} onChange={v => setType(v as DocType)} options={DOC_TYPE_OPTIONS}/>
          </Field>
          <Field label="Titre" required>
            <Input value={title} onChange={setTitle} placeholder="Ex : Bilan sanguin 08/06/2026"/>
          </Field>
          <Field label="Description">
            <textarea value={description} onChange={e => setDescription(e.target.value)}
              placeholder="Notes optionnelles" rows={2}
              style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </Field>
          <Field label="Fichier" required>
            <div
              onClick={() => fileRef.current?.click()}
              style={{ border: `2px dashed ${file ? 'var(--primary-400)' : 'var(--neutral-300)'}`, borderRadius: 10, padding: '20px 16px', textAlign: 'center', cursor: 'pointer', background: file ? 'var(--primary-50)' : 'var(--neutral-50)' }}
            >
              {file ? (
                <div style={{ fontSize: 13.5, color: 'var(--primary-700)', fontWeight: 600 }}>
                  <div style={{ marginBottom: 4 }}>📄 {file.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontWeight: 400 }}>{fmtSize(file.size)}</div>
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: 'var(--neutral-500)' }}>
                  <div style={{ fontSize: 26, marginBottom: 6 }}>📂</div>
                  <div style={{ fontWeight: 600 }}>Cliquer pour sélectionner</div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>PDF, image, Word, Excel · Max 20 Mo</div>
                </div>
              )}
              <input ref={fileRef} type="file" style={{ display: 'none' }}
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt"
                onChange={e => { const f = e.target.files?.[0]; if (f) setFile(f); }}
              />
            </div>
          </Field>
          {error && <div style={{ color: 'var(--danger-600)', fontSize: 13, padding: '8px 12px', background: 'var(--danger-50)', borderRadius: 8 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 4 }}>
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button variant="primary" onClick={handleSubmit} loading={loading}>
              {loading ? 'Téléversement…' : 'Ajouter'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : GÉNÉRER UN PDF (ORDONNANCE / ANALYSES)
// ════════════════════════════════════════════════════════════════════════
