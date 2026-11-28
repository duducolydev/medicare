import request from 'supertest';
import app from '../src/app';
import { Supplier }    from '../src/models/supplier.model';
import { SupplyItem }  from '../src/models/supply-item.model';
import { SupplyMovement } from '../src/models/supply-movement.model';
import { Drug }        from '../src/models/drug.model';
import { StockBatch }  from '../src/models/stock-batch.model';
import { StockMovement } from '../src/models/stock-movement.model';
import { PurchaseOrder } from '../src/models/purchase-order.model';
import { AccountingTransaction } from '../src/models/accountingTransaction.model';
import { Settings }  from '../src/models/settings.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { transactionsSupported } from './setup';
import { createUser } from './helpers/factories';

/**
 * Approvisionnement : commandes fournisseur et réception de marchandise.
 *
 * C'est le chemin le plus coûteux du module : une réception écrit du stock,
 * crée des lots datés pour les médicaments, journalise des mouvements et
 * constate une dépense en comptabilité — le tout dans une transaction. Une
 * erreur ici laisse soit du stock fantôme, soit une dépense sans marchandise.
 *
 * La réception s'exécute dans une transaction MongoDB, et le contrôleur ouvre
 * la session **avant** ses clauses de garde : sur une instance simple, même un
 * refus en 400 (commande en brouillon, péremption manquante) est inatteignable.
 * Tout test qui appelle la réception passe donc par `itTx` et se signale au
 * lieu d'échouer (voir `tests/README.md`).
 */

const API = '/api/v1';

let auth = '';
let supplierId = '';
let itemId = '';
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

beforeEach(async () => {
  invalidateAccessCache();
  auth = (await createUser('admin')).auth;

  supplierId = String((await Supplier.create({ name: 'Sodipharm', isActive: true }))._id);

  itemId = String((await SupplyItem.create({
    name: 'Gants nitrile', category: 'consommable_medical', unit: 'boîte',
    alertThreshold: 10, currentStock: 40, unitCostPrice: 1_200, isActive: true,
  }))._id);

  const drug = await Drug.create({
    name: 'Amoxicilline 500', form: 'comprimé', unit: 'comprimé',
    category: 'antibiotique', dosage: '500 mg',
    defaultSalePrice: 150, alertThreshold: 20, isActive: true,
  } as any);
  drugId = String(drug._id);
});

/** Crée une commande puis l'envoie au fournisseur : elle devient réceptionnable. */
async function createSentOrder(items: Record<string, unknown>[]) {
  const created = await request(app).post(`${API}/purchase-orders`)
    .set('Authorization', auth)
    .send({ supplierId, items });
  expect(created.status).toBe(201);

  const id = created.body.order._id;
  const sent = await request(app).post(`${API}/purchase-orders/${id}/send`).set('Authorization', auth);
  expect(sent.status).toBe(200);
  return id as string;
}

const receive = (id: string, items: Record<string, unknown>[]) =>
  request(app).post(`${API}/purchase-orders/${id}/receive`).set('Authorization', auth).send({ items });

const supplyLine = (over: Record<string, unknown> = {}) =>
  ({ itemId, itemKind: 'supply', quantityOrdered: 20, unitPrice: 1_200, ...over });

const drugLine = (over: Record<string, unknown> = {}) =>
  ({ itemId: drugId, itemKind: 'drug', quantityOrdered: 100, unitPrice: 80, ...over });

// ══ Commande ═════════════════════════════════════════════════════════════════

describe('Commande fournisseur', () => {
  it('calcule le total à partir des lignes', async () => {
    const res = await request(app).post(`${API}/purchase-orders`)
      .set('Authorization', auth)
      .send({ supplierId, items: [supplyLine(), drugLine()] });

    expect(res.status).toBe(201);
    // 20 × 1 200 + 100 × 80 = 32 000
    expect(res.body.order.totalAmount).toBe(32_000);
    expect(res.body.order.status).toBe('draft');
  });

  it('refuse de modifier une commande déjà envoyée', async () => {
    const id = await createSentOrder([supplyLine()]);

    const res = await request(app).patch(`${API}/purchase-orders/${id}`)
      .set('Authorization', auth)
      .send({ notes: 'Changement tardif' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/brouillon/i);
  });

  /** Une commande encore en brouillon n'a pas été passée : rien n'arrive. */
  itTx('refuse de réceptionner une commande en brouillon', async () => {
    const created = await request(app).post(`${API}/purchase-orders`)
      .set('Authorization', auth)
      .send({ supplierId, items: [supplyLine()] });

    const res = await receive(created.body.order._id, [{ itemId, quantityReceived: 20 }]);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/état actuel/i);
    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(40);
  });

  itTx('refuse d\'annuler une commande déjà partiellement reçue', async () => {
    const id = await createSentOrder([supplyLine()]);
    await receive(id, [{ itemId, quantityReceived: 5 }]);

    const res = await request(app).post(`${API}/purchase-orders/${id}/cancel`).set('Authorization', auth);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/annuler/i);
  });
});

// ══ Réception d'articles d'approvisionnement ═════════════════════════════════

describe('Réception — articles', () => {
  itTx('incrémente le stock et journalise un mouvement d\'entrée', async () => {
    const id = await createSentOrder([supplyLine()]);

    const res = await receive(id, [{ itemId, quantityReceived: 20 }]);

    expect(res.status).toBe(200);
    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(60);  // 40 + 20

    const movements = await SupplyMovement.find({ item: itemId }).lean();
    expect(movements).toHaveLength(1);
    expect(movements[0].type).toBe('entry');
    expect(movements[0].quantity).toBe(20);
    // La référence rattache le mouvement à sa pièce d'origine
    expect(movements[0].reference).toMatch(/^BC-/);
  });

  itTx('passe la commande à « reçue » et date la réception', async () => {
    const id = await createSentOrder([supplyLine()]);

    await receive(id, [{ itemId, quantityReceived: 20 }]);

    const order = await PurchaseOrder.findById(id).lean();
    expect(order?.status).toBe('received');
    expect(order?.receivedDate).toBeTruthy();
  });

  itTx('enchaîne deux réceptions partielles jusqu\'à la complétion', async () => {
    const id = await createSentOrder([supplyLine()]);

    await receive(id, [{ itemId, quantityReceived: 8 }]);
    let order = await PurchaseOrder.findById(id).lean();
    expect(order?.status).toBe('partially_received');
    expect(order?.items[0].quantityReceived).toBe(8);
    expect(order?.receivedDate).toBeFalsy();

    await receive(id, [{ itemId, quantityReceived: 12 }]);
    order = await PurchaseOrder.findById(id).lean();
    expect(order?.status).toBe('received');
    expect(order?.items[0].quantityReceived).toBe(20);

    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(60);
  });

  /**
   * Un fournisseur qui livre plus que commandé ne doit pas gonfler le stock :
   * la quantité est ramenée au reste à recevoir.
   */
  itTx('ramène une livraison excédentaire au reste à recevoir', async () => {
    const id = await createSentOrder([supplyLine({ quantityOrdered: 20 })]);

    await receive(id, [{ itemId, quantityReceived: 500 }]);

    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(60);  // 40 + 20, pas 540
    expect((await PurchaseOrder.findById(id).lean())?.items[0].quantityReceived).toBe(20);
  });

  itTx('ignore une ligne reçue à quantité nulle', async () => {
    const id = await createSentOrder([supplyLine()]);

    const res = await receive(id, [{ itemId, quantityReceived: 0 }]);

    expect(res.status).toBe(200);
    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(40);
    expect(await SupplyMovement.countDocuments()).toBe(0);
    expect((await PurchaseOrder.findById(id).lean())?.status).toBe('partially_received');
  });
});

// ══ Réception de médicaments ═════════════════════════════════════════════════

describe('Réception — médicaments', () => {
  /** Un médicament entre en stock par lot daté : c'est ce qui rend le FEFO possible. */
  itTx('crée un lot daté et son mouvement d\'entrée', async () => {
    const id = await createSentOrder([drugLine()]);

    const res = await receive(id, [{
      itemId: drugId, quantityReceived: 100,
      batchNumber: 'LOT-A1', expirationDate: inDays(365).toISOString(), unitSalePrice: 160,
    }]);

    expect(res.status).toBe(200);

    const batch = await StockBatch.findOne({ drug: drugId }).lean();
    expect(batch?.batchNumber).toBe('LOT-A1');
    expect(batch?.quantity).toBe(100);
    expect(batch?.initialQuantity).toBe(100);
    expect(batch?.unitCostPrice).toBe(80);     // le prix d'achat vient de la commande
    expect(batch?.unitSalePrice).toBe(160);

    const movement = await StockMovement.findOne({ drug: drugId }).lean();
    expect(movement?.type).toBe('entry');
    expect(movement?.quantity).toBe(100);
  });

  itTx('refuse un médicament sans date de péremption', async () => {
    const id = await createSentOrder([drugLine()]);

    const res = await receive(id, [{ itemId: drugId, quantityReceived: 100, batchNumber: 'LOT-B2' }]);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/péremption/i);
    expect(await StockBatch.countDocuments()).toBe(0);
  });

  itTx('refuse une date de péremption déjà passée', async () => {
    const id = await createSentOrder([drugLine()]);

    const res = await receive(id, [{
      itemId: drugId, quantityReceived: 100,
      batchNumber: 'LOT-C3', expirationDate: inDays(-30).toISOString(),
    }]);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/péremption/i);
    expect(await StockBatch.countDocuments()).toBe(0);
  });

  itTx('retombe sur le tarif du catalogue si le prix de vente n\'est pas fourni', async () => {
    const id = await createSentOrder([drugLine()]);

    await receive(id, [{
      itemId: drugId, quantityReceived: 100, expirationDate: inDays(200).toISOString(),
    }]);

    // defaultSalePrice du médicament
    expect((await StockBatch.findOne({ drug: drugId }).lean())?.unitSalePrice).toBe(150);
  });

  itTx('nomme le lot d\'après la commande quand le numéro manque', async () => {
    const id = await createSentOrder([drugLine()]);

    await receive(id, [{
      itemId: drugId, quantityReceived: 100, expirationDate: inDays(200).toISOString(), batchNumber: '  ',
    }]);

    const order = await PurchaseOrder.findById(id).lean();
    expect((await StockBatch.findOne({ drug: drugId }).lean())?.batchNumber)
      .toBe(`${order!.orderNumber}-AMOXIC`);
  });

  /**
   * Le cœur de la transaction : la ligne d'article est traitée avant celle du
   * médicament. Si le médicament est refusé, l'écriture de stock déjà faite
   * doit être défaite — sinon la commande reste à recevoir pendant que le
   * stock a déjà bougé.
   */
  itTx('annule le stock déjà écrit quand une ligne suivante est refusée', async () => {
    const id = await createSentOrder([supplyLine(), drugLine()]);

    const res = await receive(id, [
      { itemId, quantityReceived: 20 },
      { itemId: drugId, quantityReceived: 100 },   // sans péremption : refusé
    ]);

    expect(res.status).toBe(400);
    expect((await SupplyItem.findById(itemId).lean())?.currentStock).toBe(40);   // inchangé
    expect(await SupplyMovement.countDocuments()).toBe(0);
    expect(await StockBatch.countDocuments()).toBe(0);

    const order = await PurchaseOrder.findById(id).lean();
    expect(order?.status).toBe('sent');
    expect(order?.items[0].quantityReceived).toBe(0);
  });
});

// ══ Lien avec la comptabilité ════════════════════════════════════════════════

describe('Réception et comptabilité', () => {
  itTx('constate la dépense à hauteur de la marchandise reçue', async () => {
    const id = await createSentOrder([supplyLine()]);
    const order = await PurchaseOrder.findById(id).lean();

    await receive(id, [{ itemId, quantityReceived: 20 }]);

    const tx = await AccountingTransaction.findOne({ sourceModule: 'approvisionnement' }).lean();
    expect(tx?.type).toBe('expense');
    expect(tx?.amount).toBe(24_000);                   // 20 × 1 200
    expect(tx?.reference).toBe(order!.orderNumber);
    expect(tx?.description).toMatch(/Sodipharm/);
  });

  /** La dépense suit la marchandise, pas la commande : l'excédent n'est pas payé. */
  itTx('ne compte pas la marchandise excédentaire', async () => {
    const id = await createSentOrder([supplyLine({ quantityOrdered: 20 })]);

    await receive(id, [{ itemId, quantityReceived: 500 }]);

    expect((await AccountingTransaction.findOne({ sourceModule: 'approvisionnement' }).lean())?.amount)
      .toBe(24_000);
  });

  /**
   * Deux réceptions partielles sont deux dépenses distinctes : la référence
   * porte le rang, sans quoi la seconde serait prise pour un doublon de la
   * première et perdue.
   */
  itTx('produit une écriture par réception partielle', async () => {
    const id = await createSentOrder([supplyLine()]);

    await receive(id, [{ itemId, quantityReceived: 8 }]);
    await receive(id, [{ itemId, quantityReceived: 12 }]);

    const txs = await AccountingTransaction.find({ sourceModule: 'approvisionnement' })
      .sort({ createdAt: 1 }).lean();

    expect(txs).toHaveLength(2);
    expect(txs[0].amount).toBe(9_600);    // 8 × 1 200
    expect(txs[1].amount).toBe(14_400);   // 12 × 1 200
    expect(txs[0].reference).not.toBe(txs[1].reference);
    // Le total constaté égale la marchandise reçue
    expect(txs[0].amount + txs[1].amount).toBe(24_000);
  });

  itTx('n\'écrit rien en comptabilité quand le module est désactivé', async () => {
    await Settings.create({
      structureName: 'Clinique Test', email: 'test@clinique.sn',
      modules: { comptabilite: false },
    } as never);
    invalidateAccessCache();

    const id = await createSentOrder([supplyLine()]);
    await receive(id, [{ itemId, quantityReceived: 20 }]);

    expect(await AccountingTransaction.countDocuments({ sourceModule: 'approvisionnement' })).toBe(0);
  });
});
