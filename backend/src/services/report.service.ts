import mongoose from 'mongoose';
import { Invoice }       from '../models/invoice.model';
import { Payment }       from '../models/payment.model';
import { Claim }         from '../models/claim.model';
import { Insurer }       from '../models/insurer.model';
import { Patient }       from '../models/patient.model';
import { Admission }     from '../models/admission.model';
import { AdmissionRequest } from '../models/admission-request.model';
import { Room }          from '../models/room.model';
import { MedicalRecord } from '../models/medical-record.model';
import { Emergency }     from '../models/emergency.model';
import { LabRequest }    from '../models/lab-request.model';
import { ImagingRequest } from '../models/imaging-request.model';
import { Dispensing }    from '../models/dispensing.model';
import { Delivery }      from '../models/delivery.model';
import { Doctor }        from '../models/doctor.model';
import { Department }    from '../models/department.model';
import { nextSequence, maxExistingSeq } from '../models/counter.model';
import { Report, ReportType, IReportPayload, IReportSection } from '../models/report.model';

/**
 * Production des rapports d'activité.
 *
 * Chaque rapport renvoie la même forme — des indicateurs et des sections
 * tabulaires — pour qu'un seul exportateur (PDF, CSV, tableur) et un seul
 * composant d'affichage suffisent, quel que soit le type de rapport.
 *
 * Toutes les agrégations sont bornées par la période : un rapport se relit
 * des mois plus tard et doit donner le même résultat, d'où l'instantané
 * enregistré par `generateReport`.
 */

export interface ReportFilters {
  department?: string;
  doctor?:     string;
}

export interface ReportContext {
  from:     Date;
  to:       Date;
  filters:  ReportFilters;
}

const oid = (id: unknown) => new mongoose.Types.ObjectId(String(id));

/** Première valeur d'une agrégation à un seul groupe. */
const one = <T = number>(agg: any[], key = 'total', fallback: any = 0): T =>
  (agg[0]?.[key] ?? fallback) as T;

const round = (n: number) => Math.round(n * 10) / 10;

// ── Catalogue ─────────────────────────────────────────────────────────────────

export interface ReportTemplate {
  type:        ReportType;
  label:       string;
  description: string;
  /** Module dont dépendent les données : masqué si le module est coupé */
  module?:     string;
  /** Filtres acceptés par ce rapport */
  filters:     ('department' | 'doctor')[];
}

export const REPORT_TEMPLATES: ReportTemplate[] = [
  { type: 'activite',        label: 'Activité générale',      description: 'Production de l\'établissement : consultations, urgences, hospitalisations, actes', filters: [] },
  { type: 'recettes',        label: 'Recettes et facturation', description: 'Facturé, encaissé, impayés, répartition par moyen de paiement et par acte', module: 'facturation', filters: [] },
  { type: 'tiers-payant',    label: 'Tiers payant',           description: 'Parts assureur facturées, réclamées, réglées et rejetées par organisme', module: 'assurances', filters: [] },
  { type: 'hospitalisation', label: 'Hospitalisation',        description: 'Entrées, sorties, durée moyenne de séjour et occupation des lits', module: 'hospitalisation', filters: ['department'] },
  { type: 'consultations',   label: 'Consultations',          description: 'Production par médecin, par service et par type de consultation', module: 'consultations', filters: ['department', 'doctor'] },
  { type: 'pharmacie',       label: 'Pharmacie',              description: 'Dispensations, valeur délivrée et médicaments les plus servis', module: 'pharmacie', filters: [] },
  { type: 'laboratoire',     label: 'Laboratoire',            description: 'Demandes, examens réalisés, urgences et délai moyen de rendu', module: 'laboratoire', filters: ['doctor'] },
  { type: 'patients',        label: 'File active et démographie', description: 'Nouveaux patients, file active, répartition par sexe, âge et couverture', filters: [] },
];

export const templateFor = (type: ReportType): ReportTemplate | undefined =>
  REPORT_TEMPLATES.find(t => t.type === type);

// ── Constructeurs ─────────────────────────────────────────────────────────────

/** Activité générale : ce que l'établissement a produit sur la période. */
async function buildActivite({ from, to }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };

  const [
    consultations, teleconsults, urgences, admissions, sorties,
    labRequests, imagingRequests, dispensings, accouchements, nouveauxPatients,
    byDepartment,
  ] = await Promise.all([
    MedicalRecord.countDocuments({ date: period }),
    MedicalRecord.countDocuments({ date: period, type: 'teleconsultation' }),
    Emergency.countDocuments({ arrivalTime: period }),
    Admission.countDocuments({ admissionDate: period }),
    Admission.countDocuments({ dischargeDate: period }),
    LabRequest.countDocuments({ createdAt: period }),
    ImagingRequest.countDocuments({ createdAt: period }),
    Dispensing.countDocuments({ dispensedAt: period }),
    Delivery.countDocuments({ deliveryDate: period }),
    Patient.countDocuments({ createdAt: period }),
    Admission.aggregate([
      { $match: { admissionDate: period } },
      { $group: { _id: '$department', admissions: { $sum: 1 } } },
      { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'dept' } },
      { $project: { label: { $ifNull: [{ $first: '$dept.name' }, 'Non précisé'] }, admissions: 1 } },
      { $sort: { admissions: -1 } },
    ]),
  ]);

  const production: IReportSection = {
    title: 'Production par domaine',
    columns: [
      { key: 'domaine', label: 'Domaine' },
      { key: 'volume',  label: 'Volume', format: 'count' },
    ],
    rows: [
      { domaine: 'Consultations',            volume: consultations },
      { domaine: 'dont téléconsultations',   volume: teleconsults },
      { domaine: 'Passages aux urgences',    volume: urgences },
      { domaine: 'Entrées en hospitalisation', volume: admissions },
      { domaine: 'Sorties d\'hospitalisation', volume: sorties },
      { domaine: 'Demandes de laboratoire',  volume: labRequests },
      { domaine: 'Demandes d\'imagerie',     volume: imagingRequests },
      { domaine: 'Dispensations pharmacie',  volume: dispensings },
      { domaine: 'Accouchements',            volume: accouchements },
      { domaine: 'Nouveaux patients',        volume: nouveauxPatients },
    ],
  };

  return {
    kpis: [
      { label: 'Consultations',  value: consultations,  unit: 'count' },
      { label: 'Urgences',       value: urgences,       unit: 'count' },
      { label: 'Hospitalisations', value: admissions,   unit: 'count' },
      { label: 'Nouveaux patients', value: nouveauxPatients, unit: 'count' },
    ],
    sections: [
      production,
      {
        title: 'Entrées par service',
        columns: [
          { key: 'label',      label: 'Service' },
          { key: 'admissions', label: 'Entrées', format: 'count' },
        ],
        rows: byDepartment.map((d: any) => ({ label: d.label, admissions: d.admissions })),
        totals: { label: 'Total', admissions: byDepartment.reduce((s: number, d: any) => s + d.admissions, 0) },
        emptyLabel: 'Aucune entrée sur la période.',
      },
    ],
  };
}

/** Recettes : ce qui a été facturé, encaissé, et ce qui reste dû. */
async function buildRecettes({ from, to }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };
  const net    = { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] };

  const [factureAgg, encaisseAgg, impayeAgg, byMethod, byLineType, byMonth] = await Promise.all([
    Invoice.aggregate([
      { $match: { status: { $ne: 'cancelled' }, createdAt: period } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, insurer: { $sum: { $ifNull: ['$insurerAmount', 0] } }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'completed', paidAt: period } },
      { $group: { _id: null, total: { $sum: net }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $match: { status: { $in: ['sent', 'partial'] }, createdAt: period } },
      { $group: { _id: null, total: { $sum: { $subtract: ['$totalAmount', { $ifNull: ['$amountPaid', 0] }] } }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'completed', paidAt: period } },
      { $group: { _id: '$method', montant: { $sum: net }, nombre: { $sum: 1 } } },
      { $sort: { montant: -1 } },
    ]),
    Invoice.aggregate([
      { $match: { status: { $ne: 'cancelled' }, createdAt: period } },
      { $unwind: '$lines' },
      { $group: { _id: '$lines.type', montant: { $sum: '$lines.totalPrice' }, nombre: { $sum: 1 } } },
      { $sort: { montant: -1 } },
    ]),
    Payment.aggregate([
      { $match: { status: 'completed', paidAt: period } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } }, montant: { $sum: net }, nombre: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const METHOD_LABEL: Record<string, string> = {
    cash: 'Espèces', wave: 'Wave', orange_money: 'Orange Money', free_money: 'Free Money',
    card: 'Carte bancaire', bank_transfer: 'Virement', check: 'Chèque', insurance: 'Assurance', other: 'Autre',
  };
  const LINE_LABEL: Record<string, string> = {
    consultation: 'Consultations', lab: 'Laboratoire', pharmacy: 'Pharmacie',
    hospitalisation: 'Séjours', bloc: 'Bloc opératoire', imagerie: 'Imagerie',
    maternite: 'Maternité', other: 'Autres actes',
  };

  const facture  = one(factureAgg);
  const encaisse = one(encaisseAgg);
  const impaye   = one(impayeAgg);

  return {
    kpis: [
      // « Facturé » est la part patient après prise en charge : la section par
      // acte montre, elle, le montant brut avant déduction.
      { label: 'Facturé',  value: facture,  unit: 'currency', hint: `${one(factureAgg, 'count')} facture(s) · net de prise en charge` },
      { label: 'Encaissé', value: encaisse, unit: 'currency', hint: `${one(encaisseAgg, 'count')} reçu(s)` },
      { label: 'Impayé',   value: impaye,   unit: 'currency', hint: `${one(impayeAgg, 'count')} facture(s)` },
      { label: 'Part assureur facturée', value: one(factureAgg, 'insurer'), unit: 'currency' },
    ],
    sections: [
      {
        title: 'Encaissements par moyen de paiement',
        columns: [
          { key: 'moyen',  label: 'Moyen' },
          { key: 'nombre', label: 'Reçus',   format: 'count' },
          { key: 'montant', label: 'Montant', format: 'currency' },
        ],
        rows: byMethod.map((m: any) => ({ moyen: METHOD_LABEL[m._id] ?? m._id, nombre: m.nombre, montant: m.montant })),
        totals: { moyen: 'Total', nombre: one(encaisseAgg, 'count'), montant: encaisse },
        emptyLabel: 'Aucun encaissement sur la période.',
      },
      {
        title: 'Facturation par type d\'acte',
        columns: [
          { key: 'acte',   label: 'Type d\'acte' },
          { key: 'nombre', label: 'Lignes',  format: 'count' },
          { key: 'montant', label: 'Montant brut', format: 'currency' },
        ],
        rows: byLineType.map((l: any) => ({ acte: LINE_LABEL[l._id] ?? l._id, nombre: l.nombre, montant: l.montant })),
        totals: {
          acte: 'Total',
          nombre:  byLineType.reduce((s: number, l: any) => s + l.nombre, 0),
          montant: byLineType.reduce((s: number, l: any) => s + l.montant, 0),
        },
        emptyLabel: 'Aucune facture sur la période.',
      },
      {
        title: 'Encaissements par mois',
        columns: [
          { key: 'mois',   label: 'Mois' },
          { key: 'nombre', label: 'Reçus',   format: 'count' },
          { key: 'montant', label: 'Montant', format: 'currency' },
        ],
        rows: byMonth.map((m: any) => ({ mois: m._id, nombre: m.nombre, montant: m.montant })),
        emptyLabel: 'Aucun encaissement sur la période.',
      },
    ],
  };
}

/** Tiers payant : ce que les organismes doivent et ce qu'ils ont réglé. */
async function buildTiersPayant({ from, to }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };

  const [insurers, factureByInsurer, claims] = await Promise.all([
    Insurer.find().select('name code').lean(),
    Invoice.aggregate([
      { $match: { status: { $ne: 'cancelled' }, insurer: { $ne: null }, createdAt: period } },
      { $group: { _id: '$insurer', facture: { $sum: { $ifNull: ['$insurerAmount', 0] } }, factures: { $sum: 1 } } },
    ]),
    // Les bordereaux sont rattachés à la période par leur date de création :
    // c'est la date à laquelle la créance a été portée à l'organisme.
    Claim.aggregate([
      { $match: { createdAt: period } },
      { $group: {
        _id: '$insurer',
        reclame: { $sum: '$totalClaimed' },
        regle:   { $sum: '$totalSettled' },
        rejete:  { $sum: '$totalRejected' },
        nombre:  { $sum: 1 },
      } },
    ]),
  ]);

  const nameOf = new Map(insurers.map((i: any) => [String(i._id), i.name]));
  const keys   = new Set([...factureByInsurer, ...claims].map((r: any) => String(r._id)));

  const rows = [...keys].map(key => {
    const f = factureByInsurer.find((r: any) => String(r._id) === key);
    const c = claims.find((r: any) => String(r._id) === key);
    const reclame = c?.reclame ?? 0;
    const regle   = c?.regle ?? 0;
    return {
      organisme: nameOf.get(key) ?? 'Organisme supprimé',
      facture:   f?.facture ?? 0,
      reclame,
      regle,
      rejete:    c?.rejete ?? 0,
      encours:   Math.max(0, reclame - regle),
    };
  }).sort((a, b) => b.facture - a.facture);

  const sum = (k: keyof typeof rows[0]) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const regle   = sum('regle');
  const reclame = sum('reclame');

  return {
    kpis: [
      { label: 'Part assureur facturée', value: sum('facture'), unit: 'currency' },
      { label: 'Réclamé',  value: reclame,       unit: 'currency' },
      { label: 'Réglé',    value: regle,         unit: 'currency' },
      { label: 'Taux de règlement', value: reclame ? Math.round((regle / reclame) * 100) : 0, unit: 'percent' },
    ],
    sections: [{
      title: 'Situation par organisme',
      columns: [
        { key: 'organisme', label: 'Organisme' },
        { key: 'facture',   label: 'Facturé',  format: 'currency' },
        { key: 'reclame',   label: 'Réclamé',  format: 'currency' },
        { key: 'regle',     label: 'Réglé',    format: 'currency' },
        { key: 'rejete',    label: 'Rejeté',   format: 'currency' },
        { key: 'encours',   label: 'Encours',  format: 'currency' },
      ],
      rows,
      totals: {
        organisme: 'Total', facture: sum('facture'), reclame, regle,
        rejete: sum('rejete'), encours: sum('encours'),
      },
      emptyLabel: 'Aucune activité de tiers payant sur la période.',
    }],
  };
}

/** Hospitalisation : flux d'entrées et de sorties, séjours, occupation. */
async function buildHospitalisation({ from, to, filters }: ReportContext): Promise<IReportPayload> {
  const period   = { $gte: from, $lte: to };
  const deptMatch = filters.department ? { department: oid(filters.department) } : {};

  const [entrees, sorties, dmsAgg, byDept, rooms, dossiers] = await Promise.all([
    Admission.countDocuments({ admissionDate: period, ...deptMatch }),
    Admission.countDocuments({ dischargeDate: period, ...deptMatch }),
    Admission.aggregate([
      { $match: { dischargeDate: period, ...deptMatch } },
      { $project: { nuits: { $divide: [{ $subtract: ['$dischargeDate', '$admissionDate'] }, 86_400_000] } } },
      { $group: { _id: null, total: { $avg: '$nuits' }, count: { $sum: 1 } } },
    ]),
    Admission.aggregate([
      { $match: { admissionDate: period, ...deptMatch } },
      { $group: { _id: '$department', entrees: { $sum: 1 } } },
      { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'dept' } },
      { $project: { service: { $ifNull: [{ $first: '$dept.name' }, 'Non précisé'] }, entrees: 1 } },
      { $sort: { entrees: -1 } },
    ]),
    Room.find(filters.department ? { department: filters.department } : {}).select('number beds department').lean(),
    // Le bureau des entrées éclaire le flux amont : dossiers ouverts et admis
    AdmissionRequest.aggregate([
      { $match: { createdAt: period } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const beds     = rooms.flatMap((r: any) => r.beds ?? []);
  const occupied = beds.filter((b: any) => b.status === 'occupied').length;
  const dms      = round(one(dmsAgg) as number);

  const dossiersMap = Object.fromEntries(dossiers.map((d: any) => [d._id, d.count]));

  return {
    kpis: [
      { label: 'Entrées',  value: entrees, unit: 'count' },
      { label: 'Sorties',  value: sorties, unit: 'count' },
      { label: 'Durée moyenne de séjour', value: dms, unit: 'days', hint: `${one(dmsAgg, 'count')} séjour(s) clos` },
      { label: 'Taux d\'occupation', value: beds.length ? Math.round((occupied / beds.length) * 100) : 0, unit: 'percent', hint: `${occupied}/${beds.length} lits` },
    ],
    sections: [
      {
        title: 'Entrées par service',
        columns: [
          { key: 'service', label: 'Service' },
          { key: 'entrees', label: 'Entrées', format: 'count' },
        ],
        rows: byDept.map((d: any) => ({ service: d.service, entrees: d.entrees })),
        totals: { service: 'Total', entrees: entrees },
        emptyLabel: 'Aucune entrée sur la période.',
      },
      {
        title: 'Dossiers du bureau des entrées',
        columns: [
          { key: 'etat',   label: 'État du dossier' },
          { key: 'nombre', label: 'Dossiers', format: 'count' },
        ],
        rows: [
          { etat: 'En attente',      nombre: dossiersMap['pending']   ?? 0 },
          { etat: 'Validés',         nombre: dossiersMap['approved']  ?? 0 },
          { etat: 'Admis',           nombre: dossiersMap['admitted']  ?? 0 },
          { etat: 'Refusés',         nombre: dossiersMap['refused']   ?? 0 },
          { etat: 'Annulés',         nombre: dossiersMap['cancelled'] ?? 0 },
        ],
      },
    ],
  };
}

/** Consultations : production par médecin, par service et par type. */
async function buildConsultations({ from, to, filters }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };
  const match: Record<string, unknown> = { date: period };
  if (filters.doctor) match.doctor = oid(filters.doctor);

  // Le service n'est pas porté par la consultation : il vient du médecin
  let doctorIds: mongoose.Types.ObjectId[] | null = null;
  if (filters.department) {
    const docs = await Doctor.find({ department: filters.department }).select('_id').lean();
    doctorIds  = docs.map((d: any) => d._id);
    match.doctor = { $in: doctorIds };
  }

  const [total, byDoctor, byType] = await Promise.all([
    MedicalRecord.countDocuments(match),
    MedicalRecord.aggregate([
      { $match: match },
      { $group: { _id: '$doctor', nombre: { $sum: 1 }, patients: { $addToSet: '$patient' } } },
      { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doc' } },
      { $unwind: { path: '$doc', preserveNullAndEmptyArrays: true } },
      { $lookup: { from: 'users', localField: 'doc.user', foreignField: '_id', as: 'u' } },
      { $lookup: { from: 'departments', localField: 'doc.department', foreignField: '_id', as: 'dept' } },
      { $project: {
        nombre: 1,
        patients: { $size: '$patients' },
        specialite: { $ifNull: ['$doc.specialty', '—'] },
        service: { $ifNull: [{ $first: '$dept.name' }, '—'] },
        medecin: {
          $let: {
            vars: { user: { $first: '$u' } },
            in: { $concat: ['Dr ', { $ifNull: ['$$user.firstName', '?'] }, ' ', { $ifNull: ['$$user.lastName', ''] }] },
          },
        },
      } },
      { $sort: { nombre: -1 } },
    ]),
    MedicalRecord.aggregate([
      { $match: match },
      { $group: { _id: '$type', nombre: { $sum: 1 } } },
      { $sort: { nombre: -1 } },
    ]),
  ]);

  const TYPE_LABEL: Record<string, string> = {
    consultation: 'Consultation', 'follow-up': 'Suivi', exam: 'Examen',
    teleconsultation: 'Téléconsultation', emergency: 'Urgence',
  };

  // Un patient vu par deux médecins ne compte qu'une fois dans la file
  const distinctAgg = await MedicalRecord.aggregate([
    { $match: match },
    { $group: { _id: '$patient' } },
    { $count: 'total' },
  ]);

  return {
    kpis: [
      { label: 'Consultations', value: total, unit: 'count' },
      { label: 'Patients distincts', value: one(distinctAgg), unit: 'count' },
      { label: 'Médecins actifs', value: byDoctor.length, unit: 'count' },
      {
        label: 'Moyenne par médecin',
        value: byDoctor.length ? round(total / byDoctor.length) : 0,
        unit: 'count',
      },
    ],
    sections: [
      {
        title: 'Production par médecin',
        columns: [
          { key: 'medecin',   label: 'Médecin' },
          { key: 'specialite', label: 'Spécialité' },
          { key: 'service',   label: 'Service' },
          { key: 'patients',  label: 'Patients', format: 'count' },
          { key: 'nombre',    label: 'Consultations', format: 'count' },
        ],
        rows: byDoctor.map((d: any) => ({
          medecin: d.medecin, specialite: d.specialite, service: d.service,
          patients: d.patients, nombre: d.nombre,
        })),
        totals: { medecin: 'Total', nombre: total },
        emptyLabel: 'Aucune consultation sur la période.',
      },
      {
        title: 'Répartition par type',
        columns: [
          { key: 'type',   label: 'Type' },
          { key: 'nombre', label: 'Consultations', format: 'count' },
          { key: 'part',   label: 'Part', format: 'percent' },
        ],
        rows: byType.map((t: any) => ({
          type: TYPE_LABEL[t._id] ?? t._id ?? '—',
          nombre: t.nombre,
          part: total ? Math.round((t.nombre / total) * 100) : 0,
        })),
      },
    ],
  };
}

/** Pharmacie : volume et valeur des dispensations. */
async function buildPharmacie({ from, to }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };

  const [totals, topDrugs, byDay] = await Promise.all([
    Dispensing.aggregate([
      { $match: { dispensedAt: period } },
      { $group: { _id: null, total: { $sum: '$totalAmount' }, count: { $sum: 1 } } },
    ]),
    Dispensing.aggregate([
      { $match: { dispensedAt: period } },
      { $unwind: '$items' },
      { $group: { _id: '$items.drug', quantite: { $sum: '$items.quantity' }, montant: { $sum: '$items.totalPrice' } } },
      { $lookup: { from: 'drugs', localField: '_id', foreignField: '_id', as: 'drug' } },
      { $project: {
        medicament: { $ifNull: [{ $first: '$drug.name' }, 'Médicament supprimé'] },
        forme:      { $ifNull: [{ $first: '$drug.dosage' }, '—'] },
        quantite: 1, montant: 1,
      } },
      { $sort: { montant: -1 } },
      { $limit: 15 },
    ]),
    Dispensing.aggregate([
      { $match: { dispensedAt: period } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$dispensedAt' } }, montant: { $sum: '$totalAmount' }, nombre: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const count   = one(totals, 'count');
  const montant = one(totals);

  return {
    kpis: [
      { label: 'Dispensations', value: count, unit: 'count' },
      { label: 'Valeur délivrée', value: montant, unit: 'currency' },
      { label: 'Panier moyen', value: count ? Math.round(montant / count) : 0, unit: 'currency' },
      { label: 'Références servies', value: topDrugs.length, unit: 'count', hint: 'top 15' },
    ],
    sections: [
      {
        title: 'Médicaments les plus servis',
        columns: [
          { key: 'medicament', label: 'Médicament' },
          { key: 'forme',      label: 'Dosage' },
          { key: 'quantite',   label: 'Quantité', format: 'count' },
          { key: 'montant',    label: 'Valeur',   format: 'currency' },
        ],
        rows: topDrugs.map((d: any) => ({
          medicament: d.medicament, forme: d.forme, quantite: d.quantite, montant: d.montant,
        })),
        emptyLabel: 'Aucune dispensation sur la période.',
      },
      {
        title: 'Valeur délivrée par mois',
        columns: [
          { key: 'mois',    label: 'Mois' },
          { key: 'nombre',  label: 'Dispensations', format: 'count' },
          { key: 'montant', label: 'Valeur', format: 'currency' },
        ],
        rows: byDay.map((d: any) => ({ mois: d._id, nombre: d.nombre, montant: d.montant })),
      },
    ],
  };
}

/** Laboratoire : demandes, examens et délai de rendu. */
async function buildLaboratoire({ from, to, filters }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };
  const match: Record<string, unknown> = { createdAt: period };
  if (filters.doctor) match.doctor = oid(filters.doctor);

  const [demandes, examens, byStatus, byUrgency, delaiAgg, topTests] = await Promise.all([
    LabRequest.countDocuments(match),
    LabRequest.aggregate([
      { $match: match },
      { $project: { nb: { $size: { $ifNull: ['$tests', []] } } } },
      { $group: { _id: null, total: { $sum: '$nb' } } },
    ]),
    LabRequest.aggregate([
      { $match: match },
      { $group: { _id: '$status', nombre: { $sum: 1 } } },
      { $sort: { nombre: -1 } },
    ]),
    LabRequest.aggregate([
      { $match: match },
      { $group: { _id: '$urgency', nombre: { $sum: 1 } } },
    ]),
    // Délai de rendu : de la demande au résultat validé
    LabRequest.aggregate([
      { $match: { ...match, completedAt: { $ne: null } } },
      { $project: { heures: { $divide: [{ $subtract: ['$completedAt', '$createdAt'] }, 3_600_000] } } },
      { $group: { _id: null, total: { $avg: '$heures' }, count: { $sum: 1 } } },
    ]),
    LabRequest.aggregate([
      { $match: match },
      { $unwind: '$tests' },
      { $group: { _id: '$tests.test', nombre: { $sum: 1 } } },
      { $lookup: { from: 'labtests', localField: '_id', foreignField: '_id', as: 't' } },
      { $project: {
        examen:    { $ifNull: [{ $first: '$t.name' }, 'Examen supprimé'] },
        categorie: { $ifNull: [{ $first: '$t.category' }, '—'] },
        prix:      { $ifNull: [{ $first: '$t.price' }, 0] },
        nombre: 1,
      } },
      { $sort: { nombre: -1 } },
      { $limit: 15 },
    ]),
  ]);

  const STATUS_LABEL: Record<string, string> = {
    pending: 'En attente', 'in-progress': 'En cours', completed: 'Terminée',
    validated: 'Validée', cancelled: 'Annulée',
  };
  const URGENCY_LABEL: Record<string, string> = { routine: 'Routine', urgent: 'Urgent', stat: 'Très urgent' };

  return {
    kpis: [
      { label: 'Demandes', value: demandes, unit: 'count' },
      { label: 'Examens', value: one(examens), unit: 'count' },
      { label: 'Délai moyen de rendu', value: round(one(delaiAgg) as number), unit: 'count', hint: 'heures' },
      { label: 'Examens par demande', value: demandes ? round(Number(one(examens)) / demandes) : 0, unit: 'count' },
    ],
    sections: [
      {
        title: 'Examens les plus demandés',
        columns: [
          { key: 'examen',    label: 'Examen' },
          { key: 'categorie', label: 'Catégorie' },
          { key: 'nombre',    label: 'Demandes', format: 'count' },
          { key: 'valeur',    label: 'Valeur', format: 'currency' },
        ],
        rows: topTests.map((t: any) => ({
          examen: t.examen, categorie: t.categorie, nombre: t.nombre, valeur: t.nombre * (t.prix ?? 0),
        })),
        emptyLabel: 'Aucune demande sur la période.',
      },
      {
        title: 'Répartition par état et urgence',
        columns: [
          { key: 'critere', label: 'Critère' },
          { key: 'nombre',  label: 'Demandes', format: 'count' },
        ],
        rows: [
          ...byStatus.map((s: any) => ({ critere: STATUS_LABEL[s._id] ?? s._id, nombre: s.nombre })),
          ...byUrgency.map((u: any) => ({ critere: `Urgence : ${URGENCY_LABEL[u._id] ?? u._id}`, nombre: u.nombre })),
        ],
      },
    ],
  };
}

/** File active et démographie des patients vus sur la période. */
async function buildPatients({ from, to }: ReportContext): Promise<IReportPayload> {
  const period = { $gte: from, $lte: to };

  const [nouveaux, vusConsult, vusAdmission, byGender, byAge, couverture] = await Promise.all([
    Patient.countDocuments({ createdAt: period }),
    MedicalRecord.distinct('patient', { date: period }),
    Admission.distinct('patient', { admissionDate: period }),
    Patient.aggregate([{ $group: { _id: '$gender', nombre: { $sum: 1 } } }]),
    Patient.aggregate([
      { $project: {
        age: { $dateDiff: { startDate: '$dateOfBirth', endDate: '$$NOW', unit: 'year' } },
      } },
      { $bucket: {
        groupBy: '$age',
        boundaries: [0, 5, 15, 30, 45, 60, 75, 200],
        default: 'Inconnu',
        output: { nombre: { $sum: 1 } },
      } },
    ]),
    Patient.aggregate([
      { $group: {
        _id: null,
        assures: { $sum: { $cond: [{ $gt: [{ $ifNull: ['$insurance.coverage', 0] }, 0] }, 1, 0] } },
        total:   { $sum: 1 },
      } },
    ]),
  ]);

  // File active : patients ayant eu au moins un contact sur la période
  const fileActive = new Set([...vusConsult, ...vusAdmission].map(String)).size;

  const GENDER_LABEL: Record<string, string> = { M: 'Hommes', F: 'Femmes', other: 'Autre' };
  const AGE_LABEL: Record<string, string> = {
    '0': '0 – 4 ans', '5': '5 – 14 ans', '15': '15 – 29 ans', '30': '30 – 44 ans',
    '45': '45 – 59 ans', '60': '60 – 74 ans', '75': '75 ans et plus', Inconnu: 'Âge inconnu',
  };

  const totalPatients = one(couverture, 'total');
  const assures       = one(couverture, 'assures');

  return {
    kpis: [
      { label: 'Nouveaux patients', value: nouveaux, unit: 'count' },
      { label: 'File active', value: fileActive, unit: 'count', hint: 'au moins un contact' },
      { label: 'Patientèle totale', value: totalPatients, unit: 'count' },
      { label: 'Patients assurés', value: totalPatients ? Math.round((assures / totalPatients) * 100) : 0, unit: 'percent', hint: `${assures} patient(s)` },
    ],
    sections: [
      {
        title: 'Répartition par sexe',
        columns: [
          { key: 'sexe',   label: 'Sexe' },
          { key: 'nombre', label: 'Patients', format: 'count' },
          { key: 'part',   label: 'Part', format: 'percent' },
        ],
        rows: byGender.map((g: any) => ({
          sexe: GENDER_LABEL[g._id] ?? g._id ?? '—',
          nombre: g.nombre,
          part: totalPatients ? Math.round((g.nombre / Number(totalPatients)) * 100) : 0,
        })),
      },
      {
        title: 'Répartition par tranche d\'âge',
        columns: [
          { key: 'tranche', label: 'Tranche' },
          { key: 'nombre',  label: 'Patients', format: 'count' },
        ],
        rows: byAge.map((a: any) => ({ tranche: AGE_LABEL[String(a._id)] ?? String(a._id), nombre: a.nombre })),
        totals: { tranche: 'Total', nombre: totalPatients },
      },
    ],
  };
}

const BUILDERS: Record<ReportType, (ctx: ReportContext) => Promise<IReportPayload>> = {
  activite:        buildActivite,
  recettes:        buildRecettes,
  'tiers-payant':  buildTiersPayant,
  hospitalisation: buildHospitalisation,
  consultations:   buildConsultations,
  pharmacie:       buildPharmacie,
  laboratoire:     buildLaboratoire,
  patients:        buildPatients,
};

// ── API du service ────────────────────────────────────────────────────────────

export async function nextReportNumber(): Promise<string> {
  const year   = new Date().getFullYear();
  const prefix = `RAP-${year}-`;
  return nextSequence('report:' + year, prefix, 4,
    () => maxExistingSeq(Report, 'reportNumber', prefix));
}

/** Calcule un rapport sans l'enregistrer. */
export async function computeReport(type: ReportType, ctx: ReportContext): Promise<IReportPayload> {
  const builder = BUILDERS[type];
  if (!builder) throw new Error(`Type de rapport inconnu : ${type}`);
  return builder(ctx);
}

/** Intitulé lisible, utilisé comme titre par défaut. */
export async function reportTitle(type: ReportType, ctx: ReportContext): Promise<string> {
  const label = templateFor(type)?.label ?? type;
  const fmt   = (d: Date) => d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  let suffix  = '';

  if (ctx.filters.department) {
    const dept = await Department.findById(ctx.filters.department).select('name').lean();
    if (dept) suffix += ` — ${(dept as any).name}`;
  }
  return `${label}${suffix} · ${fmt(ctx.from)} au ${fmt(ctx.to)}`;
}

/** Calcule puis archive le rapport : l'instantané ne bougera plus. */
export async function generateReport(
  type: ReportType,
  ctx: ReportContext,
  options: { userId?: string; scheduled?: boolean; notes?: string; title?: string } = {},
) {
  const payload = await computeReport(type, ctx);
  return Report.create({
    reportNumber: await nextReportNumber(),
    type,
    title:        options.title ?? await reportTitle(type, ctx),
    periodFrom:   ctx.from,
    periodTo:     ctx.to,
    filters:      Object.keys(ctx.filters).length ? ctx.filters : undefined,
    payload,
    scheduled:    !!options.scheduled,
    notes:        options.notes,
    generatedBy:  options.userId,
    generatedAt:  new Date(),
  });
}

/** Aplatit un rapport en lignes CSV (une section après l'autre). */
export function reportToCsv(report: { title: string; payload: IReportPayload }): string {
  const esc = (v: unknown): string => {
    const s = v == null ? '' : String(v);
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [esc(report.title), ''];

  if (report.payload.kpis?.length) {
    lines.push('Indicateur;Valeur');
    for (const k of report.payload.kpis) lines.push(`${esc(k.label)};${esc(k.value)}`);
    lines.push('');
  }

  for (const section of report.payload.sections ?? []) {
    lines.push(esc(section.title));
    lines.push(section.columns.map(c => esc(c.label)).join(';'));
    for (const row of section.rows) {
      lines.push(section.columns.map(c => esc(row[c.key])).join(';'));
    }
    if (section.totals) {
      lines.push(section.columns.map(c => esc(section.totals![c.key])).join(';'));
    }
    lines.push('');
  }

  // BOM : Excel ouvre sinon l'UTF-8 en ANSI
  return '﻿' + lines.join('\r\n');
}

export type { IReportSection };
