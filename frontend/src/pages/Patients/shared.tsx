import { useState } from 'react';
import type { DocType } from '../../types';

/**
 * Briques communes à l'écran Patients : constantes de référence et champs de
 * formulaire. Extrait de l'ancien `Patients.tsx` sans modification.
 */

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const GENDERS = [{ v: 'M', l: 'Homme' }, { v: 'F', l: 'Femme' }, { v: 'other', l: 'Autre' }];
export const REGIONS_SN = ['Dakar', 'Thiès', 'Diourbel', 'Saint-Louis', 'Louga', 'Fatick', 'Kaolack', 'Kolda', 'Ziguinchor', 'Tambacounda', 'Matam', 'Kaffrine', 'Kédougou', 'Sédhiou'];
export const RECORD_TYPE_LABELS: Record<string, string> = {
  consultation: 'Consultation', 'follow-up': 'Suivi', exam: 'Examen',
  teleconsultation: 'Téléconsultation', emergency: 'Urgence',
};
export const RECORD_TYPE_TONES: Record<string, string> = {
  consultation: 'primary', 'follow-up': 'success', exam: 'info',
  teleconsultation: 'teal', emergency: 'danger',
};
export const DOC_TYPE_OPTIONS: { value: DocType; label: string }[] = [
  { value: 'ordonnance',   label: 'Ordonnance' },
  { value: 'analyse',      label: "Résultats d'analyses" },
  { value: 'prescription', label: 'Prescription' },
  { value: 'imagerie',     label: 'Imagerie médicale' },
  { value: 'rapport',      label: 'Rapport médical' },
  { value: 'certificat',   label: 'Certificat médical' },
  { value: 'compte-rendu', label: 'Compte-rendu' },
  { value: 'autre',        label: 'Autre document' },
];
export const DOC_TYPE_TONE: Record<string, string> = {
  ordonnance: 'primary', analyse: 'info', prescription: 'teal',
  imagerie: 'warning', rapport: 'neutral', certificat: 'success',
  'compte-rendu': 'neutral', autre: 'neutral',
};
export function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}
export const APT_STATUS_LABEL: Record<string, string> = {
  pending: 'En attente', confirmed: 'Confirmé', completed: 'Terminé',
  cancelled: 'Annulé', 'no-show': 'Absent',
};
export const APT_STATUS_TONE: Record<string, string> = {
  pending: 'warning', confirmed: 'success', completed: 'neutral',
  cancelled: 'danger', 'no-show': 'danger',
};

// ── Utilitaires ───────────────────────────────────────────────────────────────

export function TagInput({ tags, onChange, placeholder }: { tags: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [val, setVal] = useState('');
  const add = () => {
    const v = val.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setVal('');
  };
  return (
    <div style={{ border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '8px 12px', minHeight: 42, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      {tags.map(t => (
        <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--primary-50)', color: 'var(--primary-700)', borderRadius: 6, padding: '2px 8px', fontSize: 12.5, fontWeight: 600 }}>
          {t}
          <button type="button" onClick={() => onChange(tags.filter(x => x !== t))}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--primary-400)', padding: '0 0 0 2px', lineHeight: 1 }}>×</button>
        </span>
      ))}
      <input value={val} onChange={e => setVal(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } if (e.key === ',') { e.preventDefault(); add(); } }}
        onBlur={add}
        placeholder={tags.length === 0 ? placeholder : ''}
        style={{ border: 'none', outline: 'none', fontSize: 13, flex: 1, minWidth: 80, background: 'transparent', fontFamily: 'inherit' }}
      />
    </div>
  );
}

export function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>
        {label}{required && <span style={{ color: 'var(--danger-500)', marginLeft: 2 }}>*</span>}
      </span>
      {children}
    </label>
  );
}

export function Input({ value, onChange, type = 'text', placeholder, required }: {
  value: string; onChange: (v: string) => void; type?: string; placeholder?: string; required?: boolean;
}) {
  return (
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} required={required}
      style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box', background: 'white' }}
    />
  );
}

export function Select({ value, onChange, options, placeholder }: {
  value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; placeholder?: string;
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      style={{ width: '100%', border: '1.5px solid var(--neutral-200)', borderRadius: 10, padding: '10px 14px', fontSize: 13.5, outline: 'none', fontFamily: 'inherit', background: 'white', appearance: 'auto' }}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// ════════════════════════════════════════════════════════════════════════
// MODAL : CRÉER / MODIFIER UN PATIENT
// ════════════════════════════════════════════════════════════════════════
