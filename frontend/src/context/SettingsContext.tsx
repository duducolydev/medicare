import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AppModules {
  dpe: boolean;              admissions: boolean;
  hospitalisation: boolean;  urgences: boolean;
  agenda: boolean;           consultations: boolean;
  teleconsultation: boolean; bloc: boolean;
  maternite: boolean;        laboratoire: boolean;
  imagerie: boolean;         pharmacie: boolean;
  soinsInfirmiers: boolean;  facturation: boolean;
  paiements: boolean;        assurances: boolean;
  comptabilite: boolean;     approvisionnement: boolean;
  personnel: boolean;        planning: boolean;
  conges: boolean;           analytique: boolean;
  rapports: boolean;         qualite: boolean;
  notifications: boolean;    messagerie: boolean;
  portailPatient: boolean;   equipements: boolean;
  transport: boolean;        morgue: boolean;
}

export interface AppSettings {
  _id?: string;
  structureName:      string;
  structureType:      string;
  logo?:              string;
  slogan?:            string;
  registrationNumber?:string;
  primaryColor:       string;
  accentColor:        string;
  address: { street?: string; city: string; region?: string; country: string };
  phones:  string[];
  email:   string;
  website?:string;
  language:   string;
  currency:   string;
  timezone:   string;
  dateFormat: string;
  timeFormat: string;
  modules:    AppModules;
  openingHours: { day: string; open: string; close: string; isClosed: boolean }[];
  notifications: { smsEnabled: boolean; emailEnabled: boolean; pushEnabled: boolean; reminderHoursBefore: number; smsProvider?: string; emailProvider?: string };
  security: { sessionDuration: number; passwordMinLength: number; requireUppercase: boolean; requireNumbers: boolean; requireSpecialChars: boolean; twoFactorEnabled: boolean; maxLoginAttempts: number; lockoutDuration: number };
  isConfigured: boolean;
}

interface SettingsContextType {
  settings: AppSettings | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

// ─── Defaults appliqués dès le démarrage (avant le fetch) ─────────────────────

const DEFAULTS: AppSettings = {
  structureName: 'MediCare', structureType: 'clinique',
  primaryColor: '#1E40AF', accentColor: '#0D9488',
  address: { city: 'Dakar', country: 'Sénégal' },
  phones: [], email: '', language: 'fr', currency: 'XOF',
  timezone: 'Africa/Dakar', dateFormat: 'DD/MM/YYYY', timeFormat: '24h',
  isConfigured: false,
  modules: {
    dpe: true, admissions: true, hospitalisation: true, urgences: false,
    agenda: true, consultations: true, teleconsultation: true, bloc: false,
    maternite: false, laboratoire: true, imagerie: false, pharmacie: true,
    soinsInfirmiers: false, facturation: true, paiements: true, assurances: true,
    comptabilite: false, approvisionnement: true, personnel: true,
    planning: true, conges: false, analytique: true, rapports: true,
    qualite: false, notifications: true, messagerie: true, portailPatient: true,
    equipements: false, transport: false, morgue: false,
  },
  openingHours: [],
  notifications: { smsEnabled: false, emailEnabled: true, pushEnabled: true, reminderHoursBefore: 24 },
  security: { sessionDuration: 480, passwordMinLength: 8, requireUppercase: true, requireNumbers: true, requireSpecialChars: false, twoFactorEnabled: false, maxLoginAttempts: 5, lockoutDuration: 30 },
};

// ─── Applique les CSS variables selon les couleurs ───────────────────────────

function applyColors(primary: string, accent: string) {
  const root = document.documentElement.style;

  // Génère des variantes simplifiées depuis la couleur de base
  root.setProperty('--primary-700', primary);
  root.setProperty('--primary-900', adjustBrightness(primary, -30));
  root.setProperty('--primary-800', adjustBrightness(primary, -15));
  root.setProperty('--primary-600', adjustBrightness(primary, 10));
  root.setProperty('--primary-500', adjustBrightness(primary, 20));
  root.setProperty('--primary-50',  hexToRgba(primary, 0.06));
  root.setProperty('--primary-100', hexToRgba(primary, 0.12));
  root.setProperty('--primary-200', hexToRgba(primary, 0.25));
  root.setProperty('--primary-300', hexToRgba(primary, 0.45));
  root.setProperty('--accent',      accent);
  root.setProperty('--teal-500',    accent);
  root.setProperty('--teal-700',    adjustBrightness(accent, -20));
  root.setProperty('--teal-50',     hexToRgba(accent, 0.06));
  root.setProperty('--teal-100',    hexToRgba(accent, 0.12));
  root.setProperty('--shadow-glow-primary', `0 8px 24px ${hexToRgba(primary, 0.28)}`);
  root.setProperty('--shadow-glow-teal',    `0 8px 24px ${hexToRgba(accent, 0.28)}`);
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function adjustBrightness(hex: string, amount: number): string {
  let r = Math.min(255, Math.max(0, parseInt(hex.slice(1, 3), 16) + amount));
  let g = Math.min(255, Math.max(0, parseInt(hex.slice(3, 5), 16) + amount));
  let b = Math.min(255, Math.max(0, parseInt(hex.slice(5, 7), 16) + amount));
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

// ─── Context ─────────────────────────────────────────────────────────────────

const SettingsContext = createContext<SettingsContextType>({
  settings: DEFAULTS, isLoading: true, refresh: async () => {},
});

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/settings');
      const s: AppSettings = data.settings;
      setSettings(s);
      applyColors(s.primaryColor, s.accentColor);
      // Titre de l'onglet
      document.title = s.structureName ? `${s.structureName} — MediCare` : 'MediCare';
    } catch {
      setSettings(DEFAULTS);
      applyColors(DEFAULTS.primaryColor, DEFAULTS.accentColor);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <SettingsContext.Provider value={{ settings, isLoading, refresh }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => useContext(SettingsContext);

// ─── Helpers consommés dans l'app ────────────────────────────────────────────

export function useCurrencySymbol(): string {
  const { settings } = useSettings();
  const map: Record<string, string> = { XOF: 'FCFA', EUR: '€', USD: '$', GNF: 'GNF', XAF: 'FCFA', MRO: 'MRU' };
  return map[settings?.currency ?? 'XOF'] ?? 'FCFA';
}

export function useModules(): AppModules {
  const { settings } = useSettings();
  return settings?.modules ?? DEFAULTS.modules;
}

export function useDateFormatter() {
  const { settings } = useSettings();
  const tz     = settings?.timezone   ?? 'Africa/Dakar';
  const dfmt   = settings?.dateFormat ?? 'DD/MM/YYYY';
  const tfmt   = settings?.timeFormat ?? '24h';
  const locale = settings?.language === 'en' ? 'en-US' : 'fr-FR';

  const fmtDate = (d: string | Date | null | undefined): string => {
    if (!d) return '—';
    const date = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(date.getTime())) return '—';
    if (dfmt === 'YYYY-MM-DD') {
      return new Intl.DateTimeFormat('fr-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
    }
    const loc = dfmt === 'MM/DD/YYYY' ? 'en-US' : locale;
    return new Intl.DateTimeFormat(loc, { timeZone: tz, day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  };

  const fmtTime = (d: string | Date | null | undefined): string => {
    if (!d) return '—';
    const date = typeof d === 'string' ? new Date(d) : d;
    if (isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat(locale, { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: tfmt === '12h' }).format(date);
  };

  const fmtDateTime = (d: string | Date | null | undefined): string => {
    if (!d) return '—';
    return `${fmtDate(d)} ${fmtTime(d)}`;
  };

  return { fmtDate, fmtTime, fmtDateTime };
}
