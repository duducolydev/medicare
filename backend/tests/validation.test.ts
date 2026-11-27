import request from 'supertest';
import app from '../src/app';
import { Payment } from '../src/models/payment.model';
import { AdmissionRequest } from '../src/models/admission-request.model';
import { Department } from '../src/models/department.model';
import { Doctor } from '../src/models/doctor.model';
import { User } from '../src/models/user.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient, createInvoice } from './helpers/factories';

/**
 * Validation des entrées.
 *
 * Avant, chaque contrôleur contrôlait ce qu'il voulait : `amount: "beaucoup"`
 * passait jusqu'à Mongoose, un identifiant mal formé remontait en CastError, et
 * un champ inconnu était enregistré tel quel. Ces tests fixent le contrat :
 * une entrée mal formée est refusée en 400, avec un message en français qui
 * nomme le champ.
 */

const API = '/api/v1';

let auth = '';
let userId = '';
let patientId = '';
let invoiceId = '';

const pay = (body: Record<string, unknown>) =>
  request(app).post(`${API}/payments`).set('Authorization', auth).send(body);

beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);

  const patient = await createPatient();
  patientId = String(patient._id);

  const invoice = await createInvoice({
    patient: patientId, createdBy: userId, status: 'sent',
    lines: [{ description: 'Consultation', unitPrice: 20_000, totalPrice: 20_000 }],
  });
  invoiceId = String(invoice._id);
});

describe('Types et bornes', () => {
  it('refuse un montant non numérique au lieu de le laisser passer', async () => {
    const res = await pay({ invoiceId, amount: 'beaucoup', method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/montant/i);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it('refuse un montant à zéro ou négatif', async () => {
    expect((await pay({ invoiceId, amount: 0, method: 'card' })).status).toBe(400);
    expect((await pay({ invoiceId, amount: -1_000, method: 'card' })).status).toBe(400);
  });

  it('refuse un montant décimal : le franc CFA n\'a pas de centime', async () => {
    const res = await pay({ invoiceId, amount: 1_500.75, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/entier/i);
  });

  it('accepte un montant envoyé en texte par un formulaire', async () => {
    const res = await pay({ invoiceId, amount: '5000', method: 'card' });

    expect(res.status).toBe(201);
    // Converti avant d'atteindre le contrôleur
    expect(res.body.payment.amount).toBe(5_000);
    expect(typeof res.body.payment.amount).toBe('number');
  });

  it('refuse un moyen de paiement hors liste', async () => {
    const res = await pay({ invoiceId, amount: 1_000, method: 'bitcoin' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/moyen de paiement/i);
  });

  it('refuse un taux de couverture supérieur à 100 %', async () => {
    const res = await request(app).post(`${API}/insurance/insurers`).set('Authorization', auth)
      .send({ name: 'Test', defaultCoverage: 120 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/100 %/);
  });

  it('refuse une date invalide', async () => {
    const department = await Department.create({ name: 'Médecine', code: 'gen' } as any);
    const docUser = await User.create({
      email: `d.${Date.now()}@test.sn`, password: 'Password@2026', role: 'doctor',
      firstName: 'A', lastName: 'B', isActive: true,
    });
    const doctor = await Doctor.create({
      user: docUser._id, department: department._id, specialty: 'Généraliste',
      licenseNumber: `L${Date.now()}`, consultationFee: 10_000,
    } as any);

    const res = await request(app).post(`${API}/admissions-desk/requests`).set('Authorization', auth)
      .send({
        patient: patientId, department: String(department._id), doctor: String(doctor._id),
        motif: 'Surveillance', plannedDate: 'hier',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/date d'entrée prévue/i);
  });
});

describe('Identifiants', () => {
  it('refuse un identifiant mal formé avec un message lisible', async () => {
    const res = await pay({ invoiceId: 'pas-un-id', amount: 1_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/facture est invalide/i);
  });

  it('refuse un identifiant mal formé dans le chemin', async () => {
    const res = await request(app).post(`${API}/payments/xyz/refund`)
      .set('Authorization', auth).send({ reason: 'test' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/reçu est invalide/i);
  });

  it('distingue un identifiant mal formé d\'un identifiant inexistant', async () => {
    const inexistant = await pay({ invoiceId: '000000000000000000000000', amount: 1_000, method: 'card' });

    expect(inexistant.status).toBe(404);
    expect(inexistant.body.message).toMatch(/introuvable/i);
  });
});

describe('Champs obligatoires et inconnus', () => {
  it('nomme le champ manquant', async () => {
    const res = await pay({ amount: 1_000, method: 'card' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/facture ou un patient/i);
  });

  it('signale plusieurs champs d\'un coup', async () => {
    const res = await request(app).post(`${API}/admissions-desk/requests`)
      .set('Authorization', auth).send({});

    expect(res.status).toBe(400);
    // Le guichet voit tout ce qui manque, pas seulement le premier champ
    expect(res.body.message.split('·').length).toBeGreaterThan(1);
  });

  it('écarte un champ inconnu plutôt que de l\'enregistrer', async () => {
    const res = await pay({ invoiceId, amount: 1_000, method: 'card', status: 'refunded' });

    // Un client ne doit pas pouvoir forcer un champ interne
    expect(res.status).toBe(400);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it('nettoie les espaces superflus', async () => {
    const created = await pay({ invoiceId, amount: 1_000, method: 'wave', reference: '   WV-42   ' });

    expect(created.status).toBe(201);
    expect(created.body.payment.reference).toBe('WV-42');
  });

  it('ignore les formalités qui ne se déclarent pas', async () => {
    const department = await Department.create({ name: 'Médecine', code: 'gen2' } as any);
    const docUser = await User.create({
      email: `d2.${Date.now()}@test.sn`, password: 'Password@2026', role: 'doctor',
      firstName: 'A', lastName: 'B', isActive: true,
    });
    const doctor = await Doctor.create({
      user: docUser._id, department: department._id, specialty: 'Généraliste',
      licenseNumber: `L2${Date.now()}`, consultationFee: 10_000,
    } as any);
    const created = await request(app).post(`${API}/admissions-desk/requests`).set('Authorization', auth)
      .send({
        patient: patientId, department: String(department._id), doctor: String(doctor._id),
        motif: 'Surveillance', depositRequired: 10_000,
      });

    const res = await request(app).patch(`${API}/admissions-desk/requests/${created.body.request._id}`)
      .set('Authorization', auth).send({ formalities: { depositSettled: true, identityVerified: true } });

    // `depositSettled` découle des reçus : la demande est acceptée mais le champ écarté
    expect(res.status).toBe(200);
    expect(res.body.request.formalities.identityVerified).toBe(true);
    expect(res.body.request.formalities.depositSettled).toBe(false);
    expect((await AdmissionRequest.findById(created.body.request._id))!.formalities.depositSettled).toBe(false);
  });
});

describe('Paramètres de requête', () => {
  it('refuse une pagination absurde', async () => {
    expect((await request(app).get(`${API}/payments?page=abc`).set('Authorization', auth)).status).toBe(400);
    expect((await request(app).get(`${API}/payments?limit=99999`).set('Authorization', auth)).status).toBe(400);
  });

  it('refuse un filtre de statut inconnu', async () => {
    const res = await request(app).get(`${API}/payments?status=rembourse`).set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/statut/i);
  });

  it('laisse passer les filtres légitimes', async () => {
    const res = await request(app)
      .get(`${API}/payments?status=completed&method=cash&page=1&limit=10&search=REC`)
      .set('Authorization', auth);

    expect(res.status).toBe(200);
  });

  it('refuse une période inversée sur un rapport', async () => {
    const res = await request(app).post(`${API}/reports/preview`).set('Authorization', auth)
      .send({ type: 'activite', from: '2026-12-31', to: '2026-01-01' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/postérieure/i);
  });
});

describe('Authentification', () => {
  it('refuse une adresse e-mail invalide à l\'inscription', async () => {
    const res = await request(app).post(`${API}/auth/register`)
      .send({ email: 'pas-un-email', password: 'Password@2026', firstName: 'A', lastName: 'B' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/e-mail/i);
  });

  it('refuse un mot de passe trop court', async () => {
    const res = await request(app).post(`${API}/auth/register`)
      .send({ email: `x${Date.now()}@test.sn`, password: 'court', firstName: 'A', lastName: 'B' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/8 caractères/);
  });

  it('refuse une connexion sans identifiants', async () => {
    const res = await request(app).post(`${API}/auth/login`).send({});

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/e-mail/i);
  });

  it('refuse un rôle inconnu', async () => {
    const res = await request(app).post(`${API}/auth/register`)
      .send({ email: `y${Date.now()}@test.sn`, password: 'Password@2026', firstName: 'A', lastName: 'B', role: 'root' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/rôle/i);
  });

  it('refuse un code 2FA mal formé', async () => {
    const res = await request(app).post(`${API}/auth/2fa/verify`).send({ code: '12ab' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/6 chiffres/);
  });

  it('normalise l\'adresse e-mail saisie', async () => {
    const email = `  MiXte.${Date.now()}@Test.SN  `;
    const res = await request(app).post(`${API}/auth/register`).send({
      email, password: 'Password@2026', firstName: 'Awa', lastName: 'Sarr',
      dateOfBirth: '1990-04-12', gender: 'F',
    });

    expect(res.status).toBe(201);
    expect(await User.exists({ email: email.trim().toLowerCase() })).toBeTruthy();
  });

  it('exige l\'état civil d\'un compte patient sans laisser de compte orphelin', async () => {
    const email = `orphelin.${Date.now()}@test.sn`;

    const res = await request(app).post(`${API}/auth/register`)
      .send({ email, password: 'Password@2026', firstName: 'Awa', lastName: 'Sarr' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/date de naissance/i);
    // Sans ce contrôle, le compte était créé puis le dossier refusé : l'adresse
    // restait prise et le patient ne pouvait plus s'inscrire.
    expect(await User.exists({ email })).toBeFalsy();
  });
});
