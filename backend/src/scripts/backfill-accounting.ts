import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { Invoice } from '../models/invoice.model';
import { PurchaseOrder } from '../models/purchase-order.model';
import { AccountingTransaction } from '../models/accountingTransaction.model';
import { User } from '../models/user.model';
// Importés pour enregistrer leur schéma : les populate ci-dessous en dépendent
import '../models/patient.model';
import '../models/supplier.model';
import { recordInvoicePayment, recordPurchaseExpense } from '../services/accounting.service';

/**
 * Reprise des écritures comptables pour l'historique.
 *
 * Les factures payées et les bons de commande réceptionnés AVANT la mise en
 * place de la liaison Facturation → Comptabilité n'ont pas d'écriture : la
 * Comptabilité et l'Analytique affichent donc des totaux différents sur le passé.
 * Ce script crée les écritures manquantes. Il est idempotent : le relancer ne
 * crée pas de doublon.
 *
 *   docker compose exec backend node dist/scripts/backfill-accounting.js            (simulation)
 *   docker compose exec backend node dist/scripts/backfill-accounting.js --apply    (écriture)
 */

const APPLY = process.argv.includes('--apply');

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medicare';
  await mongoose.connect(uri);

  // Auteur technique des écriques de reprise : un administrateur
  const admin = await User.findOne({ role: 'admin' }).select('_id');
  if (!admin) { console.error('Aucun administrateur trouvé — reprise impossible.'); process.exit(1); }
  const userId = (admin._id as mongoose.Types.ObjectId).toString();

  console.log(APPLY ? '── Reprise comptable (écriture) ──' : '── Reprise comptable (SIMULATION, aucune écriture) ──');

  // ── Factures payées ─────────────────────────────────────────────────────────
  const paidInvoices = await Invoice.find({ status: 'paid' })
    .populate({ path: 'patient', select: 'patientId user', populate: { path: 'user', select: 'firstName lastName' } })
    .sort({ paidAt: 1 });

  let invMissing = 0, invTotal = 0;
  for (const inv of paidInvoices) {
    const exists = await AccountingTransaction.exists({
      sourceModule: 'facturation', reference: inv.invoiceNumber, status: { $ne: 'cancelled' },
    });
    if (exists) continue;
    invMissing++; invTotal += inv.totalAmount;
    if (APPLY) await recordInvoicePayment(inv, userId);
  }
  console.log(`Factures payées      : ${paidInvoices.length} · écritures manquantes : ${invMissing} (${invTotal.toLocaleString('fr-FR')})`);

  // ── Bons de commande réceptionnés ───────────────────────────────────────────
  const receivedOrders = await PurchaseOrder.find({ status: 'received' })
    .populate({ path: 'supplier', select: 'name' })
    .sort({ receivedDate: 1 });

  let poMissing = 0, poTotal = 0;
  for (const order of receivedOrders) {
    const exists = await AccountingTransaction.exists({
      sourceModule: 'approvisionnement',
      reference: { $regex: `^${order.orderNumber}` },
      status: { $ne: 'cancelled' },
    });
    if (exists) continue;
    const value = order.items.reduce((s, l) => s + l.quantityReceived * l.unitPrice, 0);
    if (value <= 0) continue;
    poMissing++; poTotal += value;
    if (APPLY) await recordPurchaseExpense(order, value, userId, false);
  }
  console.log(`Bons de commande     : ${receivedOrders.length} · écritures manquantes : ${poMissing} (${poTotal.toLocaleString('fr-FR')})`);

  console.log(APPLY
    ? `\n✅ Reprise terminée : ${invMissing} recette(s) et ${poMissing} dépense(s) créées.`
    : `\nℹ️  Simulation : relancez avec --apply pour créer ces ${invMissing + poMissing} écriture(s).`);

  await mongoose.disconnect();
}

main().catch(err => { console.error('Reprise échouée :', err); process.exit(1); });
