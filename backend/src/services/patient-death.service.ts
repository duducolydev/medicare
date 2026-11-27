import mongoose from 'mongoose';
import { Patient, DeathSource } from '../models/patient.model';
import { Appointment } from '../models/appointment.model';
import { AppError } from '../middlewares/error.middleware';

export interface DeathDeclaration {
  /** Date et heure du décès. */
  date:        Date;
  /** Cause ou diagnostic retenu, si connu. */
  cause?:      string;
  /** Module d'où provient la déclaration. */
  source:      DeathSource;
  /** Utilisateur qui enregistre le décès. */
  recordedBy?: string;
}

export interface DeathResult {
  /** true si le dossier était déjà marqué décédé : rien n'a été modifié. */
  alreadyDeceased:       boolean;
  /** Nombre de rendez-vous à venir annulés par la déclaration. */
  cancelledAppointments: number;
}

/**
 * Marque un dossier patient comme décédé et annule ses rendez-vous à venir.
 *
 * Idempotent : une seconde déclaration (p. ex. urgences puis morgue) ne
 * réécrit pas la première et n'annule rien de plus. Ne lève jamais d'erreur
 * sur un patient introuvable ou absent : une déclaration de décès ne doit pas
 * faire échouer l'opération métier qui l'a provoquée.
 */
export async function markPatientDeceased(
  patientId: string | mongoose.Types.ObjectId | undefined | null,
  info: DeathDeclaration,
): Promise<DeathResult> {
  const empty: DeathResult = { alreadyDeceased: false, cancelledAppointments: 0 };
  if (!patientId) return empty;

  const patient = await Patient.findById(patientId).select('deceased');
  if (!patient) return empty;
  if (patient.deceased?.date) return { alreadyDeceased: true, cancelledAppointments: 0 };

  await Patient.updateOne({ _id: patient._id }, {
    $set: {
      deceased: {
        date:       info.date,
        cause:      info.cause?.trim() || undefined,
        source:     info.source,
        recordedBy: info.recordedBy,
      },
    },
  });

  // Les RDV futurs encore ouverts n'ont plus de sens : on les annule pour
  // libérer les créneaux et couper les rappels automatiques.
  const cancelled = await Appointment.updateMany(
    {
      patient: patient._id,
      status:  { $in: ['pending', 'confirmed'] },
      date:    { $gte: new Date() },
    },
    {
      $set: {
        status:          'cancelled',
        cancelledBy:     'admin',
        cancelledReason: 'Patient décédé',
        reminderSent:    true,
      },
    },
  );

  return { alreadyDeceased: false, cancelledAppointments: cancelled.modifiedCount ?? 0 };
}

/**
 * Refuse une opération sur un patient décédé (nouveau RDV, nouvelle admission…).
 * Reste silencieux si l'identifiant est absent : la validation du champ requis
 * est de la responsabilité de l'appelant.
 */
export async function assertPatientAlive(
  patientId: string | mongoose.Types.ObjectId | undefined | null,
  action = 'Cette opération',
): Promise<void> {
  if (!patientId) return;
  const patient = await Patient.findById(patientId).select('deceased');
  if (patient?.deceased?.date) {
    throw new AppError(`${action} est impossible : ce patient est enregistré comme décédé.`, 409);
  }
}

/** true si le dossier patient est marqué décédé. */
export async function isPatientDeceased(
  patientId: string | mongoose.Types.ObjectId | undefined | null,
): Promise<boolean> {
  if (!patientId) return false;
  const patient = await Patient.findById(patientId).select('deceased');
  return Boolean(patient?.deceased?.date);
}
