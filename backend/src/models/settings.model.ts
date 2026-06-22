import mongoose, { Document, Schema } from 'mongoose';

export type StructureType = 'cabinet' | 'clinique' | 'hopital' | 'centre-sante' | 'dispensaire' | 'polyclinique' | 'laboratoire' | 'pharmacie';
export type Language     = 'fr' | 'en' | 'wo';
export type Currency     = 'XOF' | 'EUR' | 'USD' | 'GNF' | 'XAF' | 'MRO';
export type DateFormat   = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type TimeFormat   = '12h' | '24h';

export interface IModules {
  dpe:               boolean;
  admissions:        boolean;
  hospitalisation:   boolean;
  urgences:          boolean;
  agenda:            boolean;
  consultations:     boolean;
  teleconsultation:  boolean;
  bloc:              boolean;
  maternite:         boolean;
  laboratoire:       boolean;
  imagerie:          boolean;
  pharmacie:         boolean;
  soinsInfirmiers:   boolean;
  facturation:       boolean;
  paiements:         boolean;
  assurances:        boolean;
  comptabilite:      boolean;
  approvisionnement: boolean;
  personnel:         boolean;
  planning:          boolean;
  conges:            boolean;
  analytique:        boolean;
  rapports:          boolean;
  qualite:           boolean;
  notifications:     boolean;
  messagerie:        boolean;
  portailPatient:    boolean;
  equipements:       boolean;
  transport:         boolean;
  morgue:            boolean;
}

export interface ILandingStat {
  value: string;
  label: string;
}

export interface ISettings extends Document {
  // Identité
  structureName:      string;
  structureType:      StructureType;
  logo?:              string;
  slogan?:            string;
  registrationNumber?:string;

  // Branding
  primaryColor: string;
  accentColor:  string;

  // Coordonnées
  address: { street?: string; city: string; region?: string; country: string; postalCode?: string };
  phones:  string[];
  email:   string;
  website?:string;

  // Préférences régionales
  language:   Language;
  currency:   Currency;
  timezone:   string;
  dateFormat: DateFormat;
  timeFormat: TimeFormat;

  // Modules actifs
  modules: IModules;

  // Horaires
  openingHours: {
    day: string;
    open: string;
    close: string;
    isClosed: boolean;
  }[];

  // Notifications
  notifications: {
    smsEnabled:          boolean;
    emailEnabled:        boolean;
    pushEnabled:         boolean;
    reminderHoursBefore: number;
    smsProvider?:        string;
    emailProvider?:      string;
  };

  // Sécurité
  security: {
    sessionDuration:     number;
    passwordMinLength:   number;
    requireUppercase:    boolean;
    requireNumbers:      boolean;
    requireSpecialChars: boolean;
    twoFactorEnabled:    boolean;
    maxLoginAttempts:    number;
    lockoutDuration:     number;
  };

  landing?: {
    heroDescription?: string;
    heroStats?:       ILandingStat[];
    aboutTitle?:      string;
    aboutText?:       string;
    ctaSubtitle?:     string;
    footerTagline?:   string;
    featuredDoctors?: mongoose.Types.ObjectId[];
  };

  isConfigured: boolean;
}

const modulesDefaults: IModules = {
  dpe: true, admissions: true, hospitalisation: true, urgences: false,
  agenda: true, consultations: true, teleconsultation: true,
  bloc: false, maternite: false, laboratoire: true, imagerie: false,
  pharmacie: true, soinsInfirmiers: false, facturation: true, paiements: true,
  assurances: true, comptabilite: false, approvisionnement: true,
  personnel: true, planning: true, conges: false, analytique: true,
  rapports: true, qualite: false, notifications: true, messagerie: true,
  portailPatient: true, equipements: false, transport: false, morgue: false,
};

const settingsSchema = new Schema<ISettings>(
  {
    structureName:       { type: String, required: true, default: 'MediCare' },
    structureType:       { type: String, enum: ['cabinet','clinique','hopital','centre-sante','dispensaire','polyclinique','laboratoire','pharmacie'], default: 'clinique' },
    logo:                String,
    slogan:              String,
    registrationNumber:  String,
    primaryColor:        { type: String, default: '#1E40AF' },
    accentColor:         { type: String, default: '#0D9488' },
    address: {
      street:  String,
      city:    { type: String, default: 'Dakar' },
      region:  String,
      country: { type: String, default: 'Sénégal' },
      postalCode: String,
    },
    phones:   { type: [String], default: [] },
    email:    { type: String, default: 'contact@medicare.sn' },
    website:  String,
    language: { type: String, enum: ['fr','en','wo'], default: 'fr' },
    currency: { type: String, enum: ['XOF','EUR','USD','GNF','XAF','MRO'], default: 'XOF' },
    timezone: { type: String, default: 'Africa/Dakar' },
    dateFormat: { type: String, enum: ['DD/MM/YYYY','MM/DD/YYYY','YYYY-MM-DD'], default: 'DD/MM/YYYY' },
    timeFormat: { type: String, enum: ['12h','24h'], default: '24h' },
    modules: { type: Object, default: modulesDefaults },
    openingHours: {
      type: [{
        day:      { type: String },
        open:     { type: String, default: '08:00' },
        close:    { type: String, default: '17:00' },
        isClosed: { type: Boolean, default: false },
      }],
      default: [
        { day: 'monday',    open: '08:00', close: '17:00', isClosed: false },
        { day: 'tuesday',   open: '08:00', close: '17:00', isClosed: false },
        { day: 'wednesday', open: '08:00', close: '17:00', isClosed: false },
        { day: 'thursday',  open: '08:00', close: '17:00', isClosed: false },
        { day: 'friday',    open: '08:00', close: '17:00', isClosed: false },
        { day: 'saturday',  open: '08:00', close: '13:00', isClosed: false },
        { day: 'sunday',    open: '00:00', close: '00:00', isClosed: true  },
      ],
    },
    notifications: {
      smsEnabled:          { type: Boolean, default: false },
      emailEnabled:        { type: Boolean, default: true  },
      pushEnabled:         { type: Boolean, default: true  },
      reminderHoursBefore: { type: Number,  default: 24   },
      smsProvider:  String,
      emailProvider:String,
    },
    security: {
      sessionDuration:     { type: Number, default: 480 },
      passwordMinLength:   { type: Number, default: 8   },
      requireUppercase:    { type: Boolean, default: true  },
      requireNumbers:      { type: Boolean, default: true  },
      requireSpecialChars: { type: Boolean, default: false },
      twoFactorEnabled:    { type: Boolean, default: false },
      maxLoginAttempts:    { type: Number, default: 5   },
      lockoutDuration:     { type: Number, default: 30  },
    },
    landing: {
      heroDescription: { type: String, default: 'Prenez rendez-vous en ligne avec plus de 60 médecins spécialistes, consultez en téléconsultation et gérez votre dossier médical où que vous soyez.' },
      heroStats: {
        type: [{ value: { type: String }, label: { type: String } }],
        default: [
          { value: '60+',  label: 'Médecins'     },
          { value: '24/7', label: 'Urgences'     },
          { value: '15K+', label: 'Patients'     },
          { value: '98%',  label: 'Satisfaction' },
        ],
      },
      aboutTitle:    { type: String, default: 'Notre engagement, votre santé.' },
      aboutText:     { type: String, default: "Depuis notre création, nous mettons la santé de nos patients au cœur de chaque décision. Notre équipe pluridisciplinaire œuvre chaque jour pour offrir des soins de qualité, accessibles à tous, dans un environnement moderne et humain." },
      ctaSubtitle:   { type: String, default: 'Premier RDV ? Bénéficiez de 20% sur votre consultation.' },
      footerTagline: { type: String, default: "Plateforme de santé connectée pour les cliniques et hôpitaux d'Afrique de l'Ouest." },
      featuredDoctors: [{ type: Schema.Types.ObjectId, ref: 'Doctor' }],
    },
    isConfigured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Settings = mongoose.model<ISettings>('Settings', settingsSchema);
