import request from 'supertest';
import app from '../src/app';
import { Role } from '../src/models/role.model';
import { Payment } from '../src/models/payment.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import {
  createUser, createUserWithRole, createPatient, createInvoice, createSettings,
} from './helpers/factories';

/**
 * Matrice de permissions, côté serveur.
 *
 * L'interface masque ce qu'un rôle ne peut pas faire, mais l'autorité est ici :
 * un appel direct à l'API avec un jeton valide doit être refusé si le rôle
 * détaillé ne porte pas l'action. Ces règles vivent dans
 * `middlewares/access.middleware.ts` et n'étaient pas couvertes.
 */

const API = '/api/v1';

let patientId = '';
let invoiceId = '';

/** Le cache des rôles et des modules dure 10 s : il faut le vider entre deux tests. */
beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  const patient = await createPatient();
  patientId = String(patient._id);

  const invoice = await createInvoice({
    patient: patientId, createdBy: String(admin.user._id), status: 'sent',
    lines: [{ description: 'Consultation', unitPrice: 20_000, totalPrice: 20_000 }],
  });
  invoiceId = String(invoice._id);
});

describe('Lecture et écriture', () => {
  it('laisse lire mais refuse d\'écrire avec le seul droit « voir »', async () => {
    const agent = await createUserWithRole([{ module: 'paiements', actions: ['view'] }]);

    const lecture = await request(app).get(`${API}/payments`).set('Authorization', agent.auth);
    expect(lecture.status).toBe(200);

    const ecriture = await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    expect(ecriture.status).toBe(403);
    expect(ecriture.body.message).toMatch(/permission/i);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it('autorise l\'encaissement avec le droit de création', async () => {
    const caissier = await createUserWithRole([{ module: 'paiements', actions: ['view', 'create'] }]);

    const res = await request(app).post(`${API}/payments`).set('Authorization', caissier.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    expect(res.status).toBe(201);
  });

  it('distingue créer de modifier : un remboursement exige « modifier »', async () => {
    const caissier = await createUserWithRole([{ module: 'paiements', actions: ['view', 'create'] }]);
    const created = await request(app).post(`${API}/payments`).set('Authorization', caissier.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    // POST sur une ressource existante compte comme une modification
    const res = await request(app).post(`${API}/payments/${created.body.payment._id}/refund`)
      .set('Authorization', caissier.auth).send({ reason: 'Erreur' });

    expect(res.status).toBe(403);
  });

  it('refuse l\'accès à un module absent du rôle', async () => {
    const agent = await createUserWithRole([{ module: 'agenda', actions: ['view', 'create'] }]);

    const res = await request(app).get(`${API}/insurance/insurers`).set('Authorization', agent.auth);

    expect(res.status).toBe(403);
  });
});

describe('Modules voisins', () => {
  it('laisse la Facturation lire la Caisse (readAlso)', async () => {
    // Le module Facturation déclare `paiements` parmi ses voisins en lecture
    const agent = await createUserWithRole([{ module: 'facturation', actions: ['view'] }]);

    const res = await request(app).get(`${API}/billing/invoices`).set('Authorization', agent.auth);

    expect(res.status).toBe(200);
  });

  it('laisse la Facturation encaisser (writeAlso)', async () => {
    const agent = await createUserWithRole([{ module: 'facturation', actions: ['view', 'create', 'edit'] }]);

    const res = await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    expect(res.status).toBe(201);
  });

  it('ne transforme pas un voisin en passe-droit général', async () => {
    const agent = await createUserWithRole([{ module: 'facturation', actions: ['view'] }]);

    // Lecture tolérée par voisinage, écriture non
    expect((await request(app).get(`${API}/payments`).set('Authorization', agent.auth)).status).toBe(200);
    expect((await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 1_000, method: 'card' })).status).toBe(403);
  });
});

describe('Cas particuliers', () => {
  it('laisse passer un administrateur quelles que soient ses permissions', async () => {
    const admin = await createUserWithRole([], 'staff');
    // Rôle vide mais compte administrateur : le serveur ne restreint pas
    await Role.updateOne({ _id: admin.roleDoc._id }, { permissions: [] });
    const realAdmin = await createUser('admin');

    const res = await request(app).post(`${API}/payments`).set('Authorization', realAdmin.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    expect(res.status).toBe(201);
  });

  it('ne restreint pas un utilisateur sans rôle détaillé', async () => {
    const agent = await createUser('staff');

    const res = await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 5_000, method: 'card' });

    expect(res.status).toBe(201);
  });

  it('refuse l\'accès si le rôle a été supprimé entre-temps', async () => {
    const agent = await createUserWithRole([{ module: 'paiements', actions: ['view', 'create'] }]);
    await Role.deleteOne({ _id: agent.roleDoc._id });
    invalidateAccessCache();

    const res = await request(app).get(`${API}/payments`).set('Authorization', agent.auth);

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/rôle introuvable/i);
  });

  it('prend en compte un droit retiré après la connexion', async () => {
    const agent = await createUserWithRole([{ module: 'paiements', actions: ['view', 'create'] }]);
    expect((await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 1_000, method: 'card' })).status).toBe(201);

    await Role.updateOne({ _id: agent.roleDoc._id }, { permissions: [{ module: 'paiements', actions: ['view'] }] });
    invalidateAccessCache();

    const res = await request(app).post(`${API}/payments`).set('Authorization', agent.auth)
      .send({ invoiceId, amount: 1_000, method: 'card' });

    expect(res.status).toBe(403);
  });
});

describe('Interrupteur de module', () => {
  it('coupe l\'écriture mais garde la lecture quand le module est désactivé', async () => {
    const caissier = await createUserWithRole([{ module: 'paiements', actions: ['view', 'create'] }]);
    await createSettings({ paiements: false });
    invalidateAccessCache();

    const lecture = await request(app).get(`${API}/payments`).set('Authorization', caissier.auth);
    const ecriture = await request(app).post(`${API}/payments`).set('Authorization', caissier.auth)
      .send({ invoiceId, amount: 1_000, method: 'card' });

    // Les modules voisins continuent de lire ces données ; seule l'écriture cesse
    expect(lecture.status).toBe(200);
    expect(ecriture.status).toBe(403);
    expect(ecriture.body.message).toMatch(/désactivé/i);
  });

  it('ferme l\'accès aux comptes patients quand le portail est coupé', async () => {
    const patient = await createPatient({ firstName: 'Awa', lastName: 'Sarr' });
    const jwt = require('jsonwebtoken');
    const token = jwt.sign(
      { id: String((patient as any).user), role: 'patient' },
      process.env.JWT_SECRET!, { expiresIn: '1h' },
    );
    await createSettings({ portailPatient: false });
    invalidateAccessCache();

    const res = await request(app).get(`${API}/payments`).set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/portail patient/i);
  });
});
