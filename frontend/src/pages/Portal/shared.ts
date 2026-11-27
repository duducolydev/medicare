import { api } from '../../services/api';

/** Types, libellés et aides communs au portail patient. Extrait sans modification. */

export type Section = 'home' | 'booking' | 'appointments' | 'profile' | 'teleconsult' | 'documents' | 'consultations' | 'analyses' | 'imagerie' | 'traitements' | 'factures';

export const DAY_MAP: Record<number, string> = { 0:'sunday',1:'monday',2:'tuesday',3:'wednesday',4:'thursday',5:'friday',6:'saturday' };

export const STATUS_LABEL: Record<string, string> = { pending:'En attente', confirmed:'Confirmé', completed:'Terminé', cancelled:'Annulé', 'no-show':'Absent' };
export const STATUS_TONE:  Record<string, string> = { pending:'warning',    confirmed:'success',  completed:'neutral',  cancelled:'danger',  'no-show':'danger' };

export const JITSI_DOMAIN = (import.meta.env.VITE_JITSI_DOMAIN as string | undefined) ?? 'meet.jit.si';
export const jitsiUrl = (apptId: string) => `https://${JITSI_DOMAIN}/MediCare360-${apptId.slice(-8).toUpperCase()}`;

export async function openPatientJitsiRoom(apptId: string): Promise<void> {
  try {
    const r = await api.get(`/appointments/${apptId}/patient-jitsi-token`);
    window.open(r.data.url as string, '_blank', 'noopener,noreferrer');
  } catch {
    window.open(jitsiUrl(apptId), '_blank', 'noopener,noreferrer');
  }
}

export function daysUntilLabel(dateStr: string): string {
  const diff = new Date(new Date(dateStr).setHours(0,0,0,0)).getTime()
             - new Date(new Date().setHours(0,0,0,0)).getTime();
  const d = Math.round(diff / 86_400_000);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return 'Demain';
  if (d < 0)   return `Il y a ${Math.abs(d)}j`;
  return `Dans ${d} jours`;
}

export const DOC_ICON: Record<string, string> = {
  ordonnance: 'pill', analyse: 'flask', 'compte-rendu': 'file',
  prescription: 'clipboard', imagerie: 'file', certificat: 'award',
  rapport: 'file', autre: 'file',
};

// ── Page de connexion ─────────────────────────────────────────────────────────

export function fmtBytes(n: number) {
  if (n < 1024) return `${n} o`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} Ko`;
  return `${(n / 1048576).toFixed(1)} Mo`;
}

export const SECTION_LABELS: Record<Section, string> = {
  home:          'Tableau de bord',
  booking:       'Prendre un rendez-vous',
  appointments:  'Mes rendez-vous',
  consultations: 'Mes consultations',
  analyses:      'Mes analyses',
  documents:     'Mes documents',
  profile:       'Mon profil',
  teleconsult:   'Téléconsultation',
  imagerie:      'Mon imagerie',
  traitements:   'Mes traitements',
  factures:      'Mes factures',
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  ordonnance: 'Ordonnance', analyse: 'Analyse', prescription: 'Prescription',
  imagerie: 'Imagerie', rapport: 'Rapport', certificat: 'Certificat',
  'compte-rendu': 'Compte-rendu', autre: 'Autre',
};

export const DOC_TYPE_ICON: Record<string, string> = {
  ordonnance: '💊', analyse: '🧪', prescription: '📋',
  imagerie: '🩻', rapport: '📄', certificat: '🏅',
  'compte-rendu': '📝', autre: '📎',
};

export const DOC_TYPE_COLOR: Record<string, { bg: string; text: string }> = {
  ordonnance:    { bg: '#eff6ff', text: '#1d4ed8' },
  analyse:       { bg: '#f0fdf4', text: '#15803d' },
  prescription:  { bg: '#f5f3ff', text: '#6d28d9' },
  imagerie:      { bg: '#fff7ed', text: '#c2410c' },
  rapport:       { bg: '#fafafa', text: '#374151' },
  certificat:    { bg: '#fef9c3', text: '#854d0e' },
  'compte-rendu':{ bg: '#f0f9ff', text: '#0369a1' },
  autre:         { bg: '#f9fafb', text: '#6b7280' },
};

export const CONSULT_TYPE_LABEL: Record<string, string> = {
  consultation:     'Consultation',
  'follow-up':      'Suivi',
  exam:             'Examen',
  teleconsultation: 'Téléconsultation',
  emergency:        'Urgence',
};

export const CONSULT_TYPE_COLOR: Record<string, { bg: string; text: string }> = {
  consultation:     { bg: '#eff6ff', text: '#1d4ed8' },
  'follow-up':      { bg: '#f0fdf4', text: '#15803d' },
  exam:             { bg: '#f0f9ff', text: '#0369a1' },
  teleconsultation: { bg: '#f5f3ff', text: '#6d28d9' },
  emergency:        { bg: '#fef2f2', text: '#dc2626' },
};

export const CONSULT_TYPE_ICON: Record<string, string> = {
  consultation:     'stethoscope',
  'follow-up':      'refresh',
  exam:             'flask',
  teleconsultation: 'video',
  emergency:        'alert',
};
