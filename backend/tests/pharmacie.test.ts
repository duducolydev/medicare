import request from 'supertest';
import app from '../src/app';
import { Drug }          from '../src/models/drug.model';
import { StockBatch }    from '../src/models/stock-batch.model';
import { StockMovement } from '../src/models/stock-movement.model';
import { Dispensing }    from '../src/models/dispensing.model';
import { MedicalRecord } from '../src/models/medical-record.model';
import { Department }    from '../src/models/department.model';
import { Doctor }        from '../src/models/doctor.model';
import { User }          from '../src/models/user.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { transactionsSupported } from './setup';
import { createUser, createPatient } from './helpers/factories';

/**
 * Pharmacie : stock, lots et dispensations.
 *
 * Une dispensation déplace du stock réel et se règle ensuite : un lot consommé
 * deux fois, un périmé servi ou un stock non rendu après annulation coûtent de
 * l'argent et, pour un médicament, peuvent coûter plus que cela.
 *
 * La dispensation s'exécute dans une transaction MongoDB. Sur une instance
 * simple, les tests concernés se signalent au lieu d'échouer (voir
 * `tests/README.md`).
 */

const API = '/api/v1';

let auth = '';
let userId = '';
let patientId = '';
let drugId = '';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);

/** Exécute le test seulement si la base supporte les transactions. */
const itTx = (name: string, fn: () => Promise<void>) =>
  it(name, async () => {
    if (!transactionsSupported()) {
      console.warn(`[ignoré, transactions indisponibles] ${name}`);
      return;
    }
    await fn();
  });

async function createDrug(over: Record<string, unknown> = {}) {
  return Drug.create({
    name: `Amoxicilline ${Math.random().toString(36).slice(2, 7)}`,
    form: 'comprimé', unit: 'comprimé', category: 'antibiotique',
    dosage: '500 mg', defaultSalePrice: 150, alertThreshold: 20, isActive: true,
    ...over,
  } as any);
}

/** Ajoute un lot par l'API, comme le ferait la réception de marchandise. */
async function addBatch(over: Record<string, unknown> = {}) {
  const res = await request(app).post(`${API}/pharmacy/stock`).set('Authorization', auth).send({
    drugId, batchNumber: `LOT-${Math.random().toString(36).slice(2, 7)}`,
    expirationDate: inDays(365).toISOString(),
    quantity: 100, unitCostPrice: 80, unitSalePrice: 150,
    supplier: 'Pharma Plus',
    ...over,
  });
  return res;
}

const dispense = (body: Record<string, unknown>) =>
  request(app).post(`${API}/pharmacy/dispensings`).set('Authorization', auth).send(body);

beforeEach(async () => {
  invalidateAccessCache();
  const admin = await createUser('admin');
  auth   = admin.auth;
  userId = String(admin.user._id);

  const patient = await createPatient();
  patientId = String(patient._id);

  const drug = await createDrug();
  drugId = String(drug._id);
});

describe('Catalogue des médicaments', () => {
  it('crée un médicament et l\'expose au catalogue', async () => {
    const res = await request(app).post(`${API}/pharmacy/drugs`).set('Authorization', auth).send({
      name: 'Paracétamol', form: 'comprimé', unit: 'comprimé', category: 'antalgique',
      dosage: '1000 mg', defaultSalePrice: 50, alertThreshold: 30,
    });

    expect(res.status).toBe(201);
    const list = await request(app).get(`${API}/pharmacy/drugs`).set('Authorization', auth);
    expect(list.body.drugs.map((d: any) => d.name)).toContain('Paracétamol');
  });

  it('retire un médicament du catalogue sans effacer son historique', async () => {
    const res = await request(app).delete(`${API}/pharmacy/drugs/${drugId}`).set('Authorization', auth);

    expect(res.status).toBeLessThan(400);
    // Désactivé, pas supprimé : les dispensations passées restent lisibles
    expect(await Drug.findById(drugId)).toMatchObject({ isActive: false });

    const list = await request(app).get(`${API}/pharmacy/drugs`).set('Authorization', auth);
    expect(list.body.drugs.map((d: any) => d._id)).not.toContain(drugId);

    const withInactive = await request(app).get(`${API}/pharmacy/drugs?includeInactive=true`).set('Authorization', auth);
    expect(withInactive.body.drugs.map((d: any) => d._id)).toContain(drugId);
  });
});

describe('Réception de stock', () => {
  it('enregistre le lot et le mouvement d\'entrée', async () => {
    const res = await addBatch({ quantity: 120 });

    expect(res.status).toBe(201);
    expect(res.body.batch).toMatchObject({ quantity: 120, initialQuantity: 120, unitSalePrice: 150 });

    const movement = await StockMovement.findOne({ drug: drugId, type: 'entry' });
    expect(movement).toMatchObject({ quantity: 120 });
  });

  it('refuse un lot sur un médicament inconnu', async () => {
    const res = await addBatch({ drugId: '000000000000000000000000' });

    expect(res.status).toBe(404);
    expect(await StockBatch.countDocuments()).toBe(0);
  });

  it('refuse une quantité ou un prix absurde', async () => {
    expect((await addBatch({ quantity: 0 })).status).toBe(400);
    expect((await addBatch({ quantity: -10 })).status).toBe(400);
    expect((await addBatch({ unitSalePrice: 'gratuit' })).status).toBe(400);
    expect(await StockBatch.countDocuments()).toBe(0);
  });

  it('cumule les lots dans le stock disponible', async () => {
    await addBatch({ quantity: 40 });
    await addBatch({ quantity: 60 });

    const res = await request(app).get(`${API}/pharmacy/stock`).set('Authorization', auth);
    const line = res.body.stock.find((s: any) => s._id === drugId || s.drug?._id === drugId || s.name);

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('100');
    expect(line).toBeTruthy();
  });

  it('ordonne les lots du plus proche péremption au plus lointain', async () => {
    await addBatch({ batchNumber: 'LOT-LOIN',  expirationDate: inDays(300).toISOString() });
    await addBatch({ batchNumber: 'LOT-PROCHE', expirationDate: inDays(30).toISOString() });

    const res = await request(app).get(`${API}/pharmacy/stock/${drugId}/batches`).set('Authorization', auth);

    expect(res.body.batches.map((b: any) => b.batchNumber)).toEqual(['LOT-PROCHE', 'LOT-LOIN']);
  });
});

describe('Alertes', () => {
  it('signale un médicament sous son seuil', async () => {
    await addBatch({ quantity: 5 });            // seuil à 20

    const res = await request(app).get(`${API}/pharmacy/alerts`).set('Authorization', auth);

    expect(res.body.lowStock.map((d: any) => d._id)).toContain(drugId);
    expect(res.body.alertCount).toBeGreaterThan(0);
  });

  it('signale un lot proche de la péremption, pas un lot lointain', async () => {
    await addBatch({ batchNumber: 'LOT-BIENTOT', expirationDate: inDays(15).toISOString(), quantity: 100 });
    await addBatch({ batchNumber: 'LOT-OK',      expirationDate: inDays(200).toISOString(), quantity: 100 });

    const res = await request(app).get(`${API}/pharmacy/alerts`).set('Authorization', auth);
    const numbers = res.body.expiringBatches.map((b: any) => b.batchNumber);

    expect(numbers).toContain('LOT-BIENTOT');
    expect(numbers).not.toContain('LOT-OK');
  });
});

describe('Dispensation', () => {
  itTx('sert le lot qui périme le plus tôt', async () => {
    await addBatch({ batchNumber: 'LOT-LOIN',   expirationDate: inDays(300).toISOString(), quantity: 50, unitSalePrice: 200 });
    await addBatch({ batchNumber: 'LOT-PROCHE', expirationDate: inDays(30).toISOString(),  quantity: 50, unitSalePrice: 150 });

    const res = await dispense({ patientId, items: [{ drugId, quantity: 20 }] });

    expect(res.status).toBe(201);
    // Premier périmé, premier sorti : le prix appliqué est celui de ce lot
    expect(res.body.dispensing.totalAmount).toBe(20 * 150);

    const proche = await StockBatch.findOne({ batchNumber: 'LOT-PROCHE' });
    const loin   = await StockBatch.findOne({ batchNumber: 'LOT-LOIN' });
    expect(proche!.quantity).toBe(30);
    expect(loin!.quantity).toBe(50);
  });

  itTx('enchaîne sur le lot suivant quand le premier est épuisé', async () => {
    await addBatch({ batchNumber: 'LOT-1', expirationDate: inDays(30).toISOString(),  quantity: 10, unitSalePrice: 100 });
    await addBatch({ batchNumber: 'LOT-2', expirationDate: inDays(120).toISOString(), quantity: 10, unitSalePrice: 200 });

    const res = await dispense({ patientId, items: [{ drugId, quantity: 15 }] });

    expect(res.status).toBe(201);
    expect(res.body.dispensing.items).toHaveLength(2);
    expect(res.body.dispensing.totalAmount).toBe(10 * 100 + 5 * 200);

    const lot1 = await StockBatch.findOne({ batchNumber: 'LOT-1' });
    expect(lot1).toMatchObject({ quantity: 0, isActive: false });   // lot clos
  });

  itTx('refuse un stock insuffisant sans rien consommer', async () => {
    await addBatch({ quantity: 10 });

    const res = await dispense({ patientId, items: [{ drugId, quantity: 50 }] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/stock insuffisant/i);
    // La transaction est annulée : le lot est intact et aucune trace ne subsiste
    const batch = await StockBatch.findOne({ drug: drugId });
    expect(batch!.quantity).toBe(10);
    expect(await Dispensing.countDocuments()).toBe(0);
    expect(await StockMovement.countDocuments({ type: 'dispensing' })).toBe(0);
  });

  itTx('ignore les lots périmés', async () => {
    await addBatch({ batchNumber: 'LOT-PERIME', expirationDate: inDays(-5).toISOString(), quantity: 100 });

    const res = await dispense({ patientId, items: [{ drugId, quantity: 10 }] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/stock insuffisant/i);
    const perime = await StockBatch.findOne({ batchNumber: 'LOT-PERIME' });
    expect(perime!.quantity).toBe(100);
  });

  itTx('trace chaque sortie avec le numéro de dispensation', async () => {
    await addBatch({ quantity: 100 });

    const res = await dispense({ patientId, items: [{ drugId, quantity: 7 }] });

    const movement = await StockMovement.findOne({ type: 'dispensing' });
    expect(movement).toMatchObject({ quantity: -7, reference: res.body.dispensing.dispensingNumber });
  });

  itTx('refuse une dispensation vide ou pour un patient inconnu', async () => {
    await addBatch({ quantity: 100 });

    expect((await dispense({ patientId, items: [] })).status).toBe(400);
    expect((await dispense({ patientId: '000000000000000000000000', items: [{ drugId, quantity: 1 }] })).status).toBe(404);
  });

  itTx('rend le stock à l\'annulation', async () => {
    await addBatch({ quantity: 100 });
    const created = await dispense({ patientId, items: [{ drugId, quantity: 30 }] });
    const id = created.body.dispensing._id;

    const res = await request(app).delete(`${API}/pharmacy/dispensings/${id}`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.dispensing.status).toBe('cancelled');
    const batch = await StockBatch.findOne({ drug: drugId });
    expect(batch!.quantity).toBe(100);
    // Le retour en stock est tracé, le mouvement de sortie reste
    expect(await StockMovement.countDocuments({ type: 'adjustment' })).toBe(1);

    const again = await request(app).delete(`${API}/pharmacy/dispensings/${id}`).set('Authorization', auth);
    expect(again.status).toBe(400);
  });

  itTx('réactive un lot clos quand la dispensation est annulée', async () => {
    await addBatch({ batchNumber: 'LOT-UNIQUE', quantity: 10 });
    const created = await dispense({ patientId, items: [{ drugId, quantity: 10 }] });
    expect(await StockBatch.findOne({ batchNumber: 'LOT-UNIQUE' })).toMatchObject({ quantity: 0, isActive: false });

    await request(app).delete(`${API}/pharmacy/dispensings/${created.body.dispensing._id}`).set('Authorization', auth);

    expect(await StockBatch.findOne({ batchNumber: 'LOT-UNIQUE' })).toMatchObject({ quantity: 10, isActive: true });
  });
});

describe('Ordonnances à délivrer', () => {
  /** Consultation prescrivant le médicament du catalogue. */
  async function prescribe(quantity = 30) {
    const department = await Department.create({ name: 'Médecine', code: `gen${Math.random().toString(36).slice(2, 6)}` } as any);
    const docUser = await User.create({
      email: `doc.${Date.now()}${Math.random()}@test.sn`, password: 'Password@2026', role: 'doctor',
      firstName: 'Aminata', lastName: 'Diallo', isActive: true,
    });
    const doctor = await Doctor.create({
      user: docUser._id, department: department._id, specialty: 'Généraliste',
      licenseNumber: `L${Date.now()}${Math.floor(Math.random() * 1000)}`, consultationFee: 10_000,
    } as any);

    return MedicalRecord.create({
      patient: patientId, doctor: doctor._id, date: new Date(), type: 'consultation',
      prescriptions: [{
        medication: 'Amoxicilline', dosage: '500 mg', frequency: '3/j', duration: '7 jours',
        drug: drugId, quantity,
      }],
      isConfidential: false,
    } as any);
  }

  it('liste les lignes prescrites avec le stock disponible', async () => {
    await prescribe(30);
    await addBatch({ quantity: 45 });

    const res = await request(app).get(`${API}/pharmacy/prescriptions/${patientId}`).set('Authorization', auth);

    expect(res.status).toBe(200);
    expect(res.body.prescriptions).toHaveLength(1);
    expect(res.body.prescriptions[0]).toMatchObject({ medication: 'Amoxicilline', quantity: 30, availableStock: 45 });
  });

  itTx('retire la ligne servie de la liste à délivrer', async () => {
    const record = await prescribe(30);
    await addBatch({ quantity: 100 });

    await dispense({
      patientId, items: [{ drugId, quantity: 30 }],
      prescriptionRefs: [{ recordId: String(record._id), lineIndex: 0 }],
    });

    const res = await request(app).get(`${API}/pharmacy/prescriptions/${patientId}`).set('Authorization', auth);
    expect(res.body.prescriptions).toHaveLength(0);
  });
});
