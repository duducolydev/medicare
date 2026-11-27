import mongoose, { Document, Schema } from 'mongoose';

export type PurchaseOrderStatus = 'draft' | 'sent' | 'partially_received' | 'received' | 'cancelled';

/**
 * Nature de l'article commandé.
 *  - 'supply' : article d'approvisionnement (SupplyItem) — stock simple
 *  - 'drug'   : médicament du catalogue Pharmacie (Drug) — entre en stock par lot,
 *               avec numéro de lot et date de péremption
 *
 * Les deux stocks restent distincts dans leur gestion (la traçabilité par lot est
 * indispensable aux médicaments), mais l'achat est unifié : une même commande
 * fournisseur peut contenir des consommables et des médicaments.
 */
export type PurchaseItemKind = 'supply' | 'drug';

export interface IPurchaseOrderItem {
  item:             mongoose.Types.ObjectId;
  itemKind:         PurchaseItemKind;
  quantityOrdered:  number;
  quantityReceived: number;
  unitPrice:        number;
}

export interface IPurchaseOrder extends Document {
  orderNumber:   string;
  supplier:      mongoose.Types.ObjectId;
  items:         IPurchaseOrderItem[];
  status:        PurchaseOrderStatus;
  totalAmount:   number;
  orderDate:     Date;
  expectedDate?: Date;
  receivedDate?: Date;
  notes?:        string;
  createdBy:     mongoose.Types.ObjectId;
}

const PurchaseOrderItemSchema = new Schema<IPurchaseOrderItem>({
  // La collection cible dépend de itemKind : le populate est fait explicitement
  // dans le contrôleur (voir populateOrderItems), car un refPath imbriqué dans
  // un tableau est source d'erreurs silencieuses.
  item:             { type: Schema.Types.ObjectId, required: true },
  itemKind:         { type: String, enum: ['supply', 'drug'], default: 'supply', required: true },
  quantityOrdered:  { type: Number, required: true, min: 1 },
  quantityReceived: { type: Number, default: 0, min: 0 },
  unitPrice:        { type: Number, required: true, min: 0 },
}, { _id: false });

const PurchaseOrderSchema = new Schema<IPurchaseOrder>({
  orderNumber:  { type: String, required: true, unique: true },
  supplier:     { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
  items:        { type: [PurchaseOrderItemSchema], required: true },
  status:       { type: String, enum: ['draft', 'sent', 'partially_received', 'received', 'cancelled'], default: 'draft' },
  totalAmount:  { type: Number, required: true, min: 0 },
  orderDate:    { type: Date, default: Date.now },
  expectedDate: { type: Date },
  receivedDate: { type: Date },
  notes:        { type: String },
  createdBy:    { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

PurchaseOrderSchema.index({ status: 1, createdAt: -1 });
PurchaseOrderSchema.index({ supplier: 1 });

export const PurchaseOrder = mongoose.model<IPurchaseOrder>('PurchaseOrder', PurchaseOrderSchema);
