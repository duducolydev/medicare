import request from 'supertest';
import app from '../src/app';
import { LabTest }    from '../src/models/lab-test.model';
import { LabRequest } from '../src/models/lab-request.model';
import { Department } from '../src/models/department.model';
import { Doctor }     from '../src/models/doctor.model';
import { User }       from '../src/models/user.model';
import { Patient }    from '../src/models/patient.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient } from './helpers/factories';
import jwt from 'jsonwebtoken';

/**
 * Laboratoire : catalogue d'analyses, demandes et résultats.
 *
 * Un résultat mal rattaché ou visible du mauvais médecin est une faute
 * médicale, pas une gêne d'affichage : le cloisonnement et le passage
 * demande → résultats → terminé sont donc vérifiés ligne à ligne.
 */

const API = '/api/v1';

let auth = '';
let userId = '';
let patientId = '';
let doctorId = '';
let doctorAuth = '';
let testId = '';
let secondTestId = '';

async function createDoctorAccount(firstName = 'Aminata', lastName = 'Diallo') {
  const department = await Department.create({
    name: `Service ${Math.random().toString(36).slice(2, 6)}`,
    code: `c${Math.random().toString(36).slice(2, 7)}`,
  } as any);
  const user = await User.create({
    email: `doc.${Date.now()}${Math.random()}@test.sn`, password: 'Password@2026', role: 'doctor',
    firstName, lastName, isActive: true,
  });
  const doctor = await Doctor.create({
    user: user._id, department: department._id, specialty: 'Généraliste',
    licenseNumber: `L${Date.now()}${Math.floor(Math.random() * 10_000)}`, consultationFee: 10_000,
  } as any);
  const token = jwt.sign({ id: String(user._id), role: 'doctor' }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  return { doctor, user, auth: `Bearer ${token}` };
}

async function createTest(over: Record<string, unknown> = {}) {
  return LabTest.create({
    name: `Numération ${Math.random().toString(36).slice(2, 6)}`,
    code: `T${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    category: 'hematologie', unit: 'g/dL', price: 5_000, turnaroundHours: 4, isActive: true,
    ...over,
  } as any);
}

const createRequest = (body: Record<string, unknown> = {}, as = auth) =>
  request(app).post(`${API}/lab/requests`).set('Authorization', as).send({
    patientId, doctorId, testIds: [testId], urgency: 'routine', ...body,
  });

const saveResults = (id: string, results: Record<string, unknown>[]) =>
  request(app).post(`${API}/lab/requests/${id}/results`).set('Authorization', auth).send({ results });

beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);

  const patient = await createPatient();
  patientId = String(patient._id);

  const doc = await createDoctorAccount();
  doctorId   = String(doc.doctor._id);
  doctorAuth = doc.auth;

  testId       = String((await createTest()).  _id);
  secondTestId = String((await createTest({ name: 'Glycémie', category: 'biochimie', price: 2_500 }))._id);
});

describe('Catalogue d\'analyses', () => {
  it('crée une analyse et la rend disponible', async () => {
    const res = await request(app).post(`${API}/lab/tests`).set('Authorization', auth).send({
      name: 'Hémoglobine glyquée', code: 'HBA1C', category: 'biochimie',
      unit: '%', price: 8_000, turnaroundHours: 6,
    });

    expect(res.status).toBe(201);
    const list = await request(app).get(`${API}/lab/tests`).set('Authorization', auth);
    expect(list.body.tests.map((t: any) => t.code)).toContain('HBA1C');
  });

  it('retire une analyse du catalogue sans effacer son historique', async () => {
    const res = await request(app).delete(`${API}/lab/tests/${testId}`).set('Authorization', auth);

    expect(res.status).toBeLessThan(400);
    expect(await LabTest.findById(testId)).toMatchObject({ isActive: false });

    const list = await request(app).get(`${API}/lab/tests`).set('Authorization', auth);
    expect(list.body.tests.map((t: any) => t._id)).not.toContain(testId);

    const all = await request(app).get(`${API}/lab/tests?includeInactive=true`).set('Authorization', auth);
    expect(all.body.tests.map((t: any) => t._id)).toContain(testId);
  });

  it('filtre le catalogue par catégorie', async () => {
    const res = await request(app).get(`${API}/lab/tests?category=biochimie`).set('Authorization', auth);

    expect(res.body.tests.every((t: any) => t.category === 'biochimie')).toBe(true);
    expect(res.body.tests.length).toBeGreaterThan(0);
  });
});

describe('Demande d\'analyses', () => {
  it('numérote la demande et met les analyses en attente', async () => {
    const res = await createRequest({ testIds: [testId, secondTestId], clinicalInfo: 'Suspicion d\'anémie' });

    expect(res.status).toBe(201);
    expect(res.body.request.requestNumber).toMatch(/^REQ-/);
    expect(res.body.request.status).toBe('requested');
    expect(res.body.request.tests).toHaveLength(2);
    expect(res.body.request.tests.every((t: any) => t.status === 'pending')).toBe(true);
  });

  it('exige patient, médecin et au moins une analyse', async () => {
    expect((await createRequest({ patientId: undefined })).status).toBe(400);
    expect((await createRequest({ doctorId: undefined })).status).toBe(400);

    const sansAnalyse = await createRequest({ testIds: [] });
    expect(sansAnalyse.status).toBe(400);
    expect(sansAnalyse.body.message).toMatch(/au moins une analyse/i);
  });

  it('horodate le prélèvement au changement de statut', async () => {
    const created = await createRequest();

    const res = await request(app).patch(`${API}/lab/requests/${created.body.request._id}`)
      .set('Authorization', auth).send({ status: 'sample-collected' });

    expect(res.body.request.status).toBe('sample-collected');
    expect(res.body.request.sampleCollectedAt).toBeTruthy();
  });

  it('refuse un statut hors cycle', async () => {
    const created = await createRequest();

    const res = await request(app).patch(`${API}/lab/requests/${created.body.request._id}`)
      .set('Authorization', auth).send({ status: 'perdue' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/statut/i);
  });

  it('annule une demande', async () => {
    const created = await createRequest();

    const res = await request(app).delete(`${API}/lab/requests/${created.body.request._id}`).set('Authorization', auth);

    expect(res.status).toBeLessThan(400);
    expect(await LabRequest.findById(created.body.request._id)).toMatchObject({ status: 'cancelled' });
  });

  it('filtre par statut et par urgence', async () => {
    await createRequest({ urgency: 'stat' });
    await createRequest({ urgency: 'routine' });

    const stat = await request(app).get(`${API}/lab/requests?urgency=stat`).set('Authorization', auth);
    expect(stat.body.total).toBe(1);

    const enAttente = await request(app).get(`${API}/lab/requests?status=requested`).set('Authorization', auth);
    expect(enAttente.body.total).toBe(2);
  });
});

describe('Cloisonnement', () => {
  it('ne montre à un médecin que ses propres demandes', async () => {
    const other = await createDoctorAccount('Moussa', 'Sow');
    await createRequest();                                   // demande du médecin 1
    await createRequest({ doctorId: String(other.doctor._id) });

    const vueMedecin1 = await request(app).get(`${API}/lab/requests`).set('Authorization', doctorAuth);
    const vueAdmin    = await request(app).get(`${API}/lab/requests`).set('Authorization', auth);

    expect(vueMedecin1.body.total).toBe(1);
    expect(vueMedecin1.body.requests[0].doctor._id).toBe(doctorId);
    expect(vueAdmin.body.total).toBe(2);
  });

  it('ne laisse un patient voir que son propre historique', async () => {
    await createRequest();
    const patient = await Patient.findById(patientId);
    const patientToken = jwt.sign(
      { id: String((patient as any).user), role: 'patient' },
      process.env.JWT_SECRET!, { expiresIn: '1h' },
    );

    const sien = await request(app).get(`${API}/lab/patient/${patientId}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(sien.status).toBe(200);
    expect(sien.body.requests).toHaveLength(1);

    const autre = await createPatient({ firstName: 'Bineta', lastName: 'Fall' });
    const res   = await request(app).get(`${API}/lab/patient/${autre._id}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(403);
  });
});

describe('Saisie des résultats', () => {
  it('met la demande en cours sur un résultat partiel', async () => {
    const created = await createRequest({ testIds: [testId, secondTestId] });

    const res = await saveResults(created.body.request._id, [
      { testIndex: 0, value: '11.2', numericValue: 11.2, isAbnormal: true, flag: 'L', comment: 'Anémie légère' },
    ]);

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('in-progress');
    expect(res.body.request.tests[0]).toMatchObject({ status: 'completed' });
    expect(res.body.request.tests[0].result).toMatchObject({ value: '11.2', isAbnormal: true, flag: 'L' });
    expect(res.body.request.tests[1].status).toBe('pending');
    expect(res.body.request.completedAt).toBeFalsy();
  });

  it('termine et horodate quand tout est saisi', async () => {
    const created = await createRequest({ testIds: [testId, secondTestId] });
    const id = created.body.request._id;

    await saveResults(id, [{ testIndex: 0, value: '13.5', isAbnormal: false }]);
    const res = await saveResults(id, [{ testIndex: 1, value: '0.95', isAbnormal: false }]);

    expect(res.body.request.status).toBe('completed');
    expect(res.body.request.completedAt).toBeTruthy();
  });

  it('enregistre qui a saisi le résultat', async () => {
    const created = await createRequest();

    const res = await saveResults(created.body.request._id, [{ testIndex: 0, value: '12', isAbnormal: false }]);

    expect(String(res.body.request.tests[0].result.enteredBy)).toBe(userId);
    expect(res.body.request.tests[0].result.enteredAt).toBeTruthy();
  });

  it('refuse des résultats sur une demande annulée', async () => {
    const created = await createRequest();
    const id = created.body.request._id;
    await request(app).delete(`${API}/lab/requests/${id}`).set('Authorization', auth);

    const res = await saveResults(id, [{ testIndex: 0, value: '12', isAbnormal: false }]);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/annulée/i);
  });

  it('refuse un résultat vide ou un signalement inconnu', async () => {
    const created = await createRequest();
    const id = created.body.request._id;

    expect((await saveResults(id, [])).status).toBe(400);
    expect((await saveResults(id, [{ testIndex: 0, value: '', isAbnormal: false }])).status).toBe(400);
    expect((await saveResults(id, [{ testIndex: 0, value: '12', isAbnormal: false, flag: 'XX' }])).status).toBe(400);
  });

  it('ignore un rang d\'analyse inexistant sans rien casser', async () => {
    const created = await createRequest();

    const res = await saveResults(created.body.request._id, [
      { testIndex: 0,  value: '12', isAbnormal: false },
      { testIndex: 42, value: '99', isAbnormal: true },
    ]);

    expect(res.status).toBe(200);
    expect(res.body.request.tests).toHaveLength(1);
    expect(res.body.request.status).toBe('completed');
  });

  it('rend l\'historique du patient, le plus récent d\'abord', async () => {
    const first  = await createRequest();
    const second = await createRequest({ urgency: 'urgent' });

    const res = await request(app).get(`${API}/lab/patient/${patientId}`).set('Authorization', auth);

    expect(res.body.requests).toHaveLength(2);
    expect(res.body.requests[0]._id).toBe(second.body.request._id);
    expect(res.body.requests[1]._id).toBe(first.body.request._id);
  });
});
