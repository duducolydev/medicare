import mongoose, { Document, Schema } from 'mongoose';

/**
 * Rapport d'activité produit sur une période.
 *
 * L'Analytique répond « où en est-on aujourd'hui ? » ; un rapport répond
 * « qu'a-t-on produit en octobre ? » et doit rester identique quand on le
 * rouvre en janvier. Les données agrégées sont donc **figées dans le document**
 * au moment de la génération : une facture corrigée après coup ne réécrit pas
 * le rapport déjà transmis à la direction ou à la tutelle.
 */

export type ReportType =
  | 'activite'        // activité générale de l'établissement
  | 'recettes'        // facturation et encaissements
  | 'tiers-payant'    // organismes payeurs
  | 'hospitalisation' // entrées, sorties, occupation
  | 'consultations'   // production par médecin et service
  | 'pharmacie'       // dispensations et valeur délivrée
  | 'laboratoire'     // demandes et examens
  | 'patients';       // file active et démographie

/** Mise en forme d'une colonne, interprétée par le PDF et par l'interface. */
export type CellFormat = 'text' | 'count' | 'currency' | 'percent' | 'days';

export interface IReportKpi {
  label:  string;
  value:  number;
  unit?:  CellFormat;
  hint?:  string;
}

export interface IReportColumn {
  key:     string;
  label:   string;
  format?: CellFormat;
}

export interface IReportSection {
  title:    string;
  columns:  IReportColumn[];
  rows:     Record<string, unknown>[];
  /** Ligne de total, aux mêmes clés que les colonnes */
  totals?:  Record<string, unknown>;
  /** Affiché quand la section ne contient aucune ligne */
  emptyLabel?: string;
}

export interface IReportPayload {
  kpis:     IReportKpi[];
  sections: IReportSection[];
}

export interface IReport extends Document {
  reportNumber: string;
  type:         ReportType;
  title:        string;
  periodFrom:   Date;
  periodTo:     Date;
  /** Filtres appliqués (service, médecin…), conservés pour la relecture */
  filters?:     Record<string, unknown>;
  payload:      IReportPayload;
  /** Généré par le planificateur mensuel plutôt qu'à la demande */
  scheduled:    boolean;
  notes?:       string;
  generatedBy?: mongoose.Types.ObjectId;
  generatedAt:  Date;
  createdAt:    Date;
}

const ReportSchema = new Schema<IReport>({
  reportNumber: { type: String, required: true, unique: true },
  type: {
    type: String, required: true,
    enum: ['activite','recettes','tiers-payant','hospitalisation','consultations','pharmacie','laboratoire','patients'],
  },
  title:       { type: String, required: true, trim: true },
  periodFrom:  { type: Date, required: true },
  periodTo:    { type: Date, required: true },
  filters:     { type: Schema.Types.Mixed },
  // Instantané des données : volontairement non structuré, la forme dépend du
  // type de rapport et ne doit pas être migrée avec le schéma.
  payload:     { type: Schema.Types.Mixed, required: true },
  scheduled:   { type: Boolean, default: false },
  notes:       { type: String, trim: true },
  generatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  generatedAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });

ReportSchema.index({ generatedAt: -1 });
ReportSchema.index({ type: 1, periodFrom: -1 });

export const Report = mongoose.model<IReport>('Report', ReportSchema);
