import jwt from 'jsonwebtoken';
import { User }     from '../../src/models/user.model';
import { Patient }  from '../../src/models/patient.model';
import { Insurer }  from '../../src/models/insurer.model';
import { Invoice }  from '../../src/models/invoice.model';
import { Settings } from '../../src/models/settings.model';
import { Role }     from '../../src/models/role.model';
import type { IPermission } from '../../src/models/role.model';
import type { IInvoiceLine } from '../../src/models/invoice.model';

/**
 * Jeux de données minimaux pour les tests d'intégration.
 *
 * Les tests n'appellent pas /auth/login : le jeton est signé directement, ce
 * qui évite de dépendre du hachage du mot de passe et du rate-limit de
 * connexion. `authenticate` accepte l'en-tête Bearer en plus du cookie.
 */

let seq = 0;
const uniq = () => `${Date.now().toString(36)}${(seq += 1)}`;

export async function createUser(role: 'admin' | 'staff' | 'doctor' | 'patient' = 'admin') {
  const user = await User.create({
    email:     `${role}.${uniq()}@test.sn`,
    password:  'Password@2026',
    role,
    firstName: role === 'admin' ? 'Admin' : 'Agent',
    lastName:  'Test',
    isActive:  true,
  });
  // Pas de roleRef : sans rôle détaillé, la matrice de permissions ne
  // restreint rien (même règle que le frontend).
  const token = jwt.sign({ id: String(user._id), role }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  return { user, token, auth: `Bearer ${token}` };
}

/**
 * Utilisateur doté d'un rôle détaillé, pour éprouver la matrice de permissions.
 * Sans `roleRef`, l'utilisateur n'est pas restreint — c'est le cas des autres
 * fabriques, volontairement.
 */
export async function createUserWithRole(
  permissions: IPermission[],
  role: 'staff' | 'doctor' = 'staff',
) {
  const roleDoc = await Role.create({
    name: `Rôle test ${uniq()}`,
    code: `test-${uniq()}`,
    color: '#1E40AF',
    isSystem: false,
    permissions,
    permissionsVersion: 99,   // déjà à jour : la migration ne doit pas y toucher
  });

  const user = await User.create({
    email:     `role.${uniq()}@test.sn`,
    password:  'Password@2026',
    role,
    firstName: 'Agent',
    lastName:  'Restreint',
    isActive:  true,
    roleRef:   roleDoc._id,
  });

  const token = jwt.sign({ id: String(user._id), role }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  return { user, roleDoc, token, auth: `Bearer ${token}` };
}

export async function createPatient(opts: {
  firstName?: string;
  lastName?:  string;
  insurance?: { provider?: string; memberId?: string; coverage?: number; insurer?: string };
} = {}) {
  const user = await User.create({
    email:     `patient.${uniq()}@test.sn`,
    password:  'Password@2026',
    role:      'patient',
    firstName: opts.firstName ?? 'Awa',
    lastName:  opts.lastName  ?? 'Sarr',
    isActive:  true,
  });

  return Patient.create({
    user:        user._id,
    dateOfBirth: new Date('1990-01-01'),
    gender:      'F',
    insurance: {
      provider: opts.insurance?.provider ?? '',
      memberId: opts.insurance?.memberId ?? '',
      coverage: opts.insurance?.coverage ?? 0,
      insurer:  opts.insurance?.insurer,
    },
  });
}

/** Organisme payeur avec une grille par acte (consultation 80 %, pharmacie 60 %). */
export async function createInsurer(overrides: Record<string, unknown> = {}) {
  return Insurer.create({
    name:            'IPM Test',
    code:            `IPM${uniq().toUpperCase()}`,
    type:            'ipm',
    defaultCoverage: 80,
    paymentTermDays: 45,
    rules: [
      { lineType: 'consultation', coverage: 80 },
      { lineType: 'pharmacy',     coverage: 60 },
      { lineType: 'bloc',         coverage: 85, ceiling: 1_500_000 },
    ],
    isActive: true,
    ...overrides,
  });
}

const LINE = (over: Partial<IInvoiceLine> = {}): IInvoiceLine => ({
  description: 'Consultation',
  quantity:    1,
  unitPrice:   10_000,
  totalPrice:  10_000,
  type:        'consultation',
  ...over,
} as IInvoiceLine);

/**
 * Facture directement en base, au statut voulu.
 * Les tests de caisse ont besoin d'une facture « envoyée » sans rejouer tout
 * le parcours de facturation.
 */
export async function createInvoice(opts: {
  patient:  string;
  createdBy: string;
  lines?:   Partial<IInvoiceLine>[];
  status?:  'draft' | 'sent' | 'partial' | 'paid';
  insurer?: string;
  insurerAmount?: number;
  discount?: number;
} ) {
  const lines    = (opts.lines ?? [{}]).map(l => LINE(l));
  const subtotal = lines.reduce((s, l) => s + l.totalPrice, 0);
  const discount = opts.discount ?? opts.insurerAmount ?? 0;

  return Invoice.create({
    invoiceNumber: `FAC-TEST-${uniq()}`,
    patient:       opts.patient,
    lines,
    subtotal,
    discount,
    totalAmount:   Math.max(0, subtotal - discount),
    amountPaid:    0,
    status:        opts.status ?? 'sent',
    sentAt:        (opts.status ?? 'sent') === 'draft' ? undefined : new Date(),
    insurer:       opts.insurer,
    insurerAmount: opts.insurerAmount,
    insuranceStatus: opts.insurerAmount ? 'pending' : undefined,
    createdBy:     opts.createdBy,
  });
}

/** Paramètres de l'établissement, avec tous les modules actifs. */
export async function createSettings(modules: Record<string, boolean> = {}) {
  return Settings.create({
    structureName: 'Clinique Test',
    email:         'test@clinique.sn',
    modules: {
      facturation: true, paiements: true, assurances: true, comptabilite: true,
      ...modules,
    },
  } as any);
}
