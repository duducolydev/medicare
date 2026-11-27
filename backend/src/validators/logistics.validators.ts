import {
  z, id, optionalId, text, optionalText, price, optionalPrice, count,
  dateString, optionalDate, enumOf, optionalEnum, optionalEmail, optionalPhone, idParam, listQuery,
} from './common';

/**
 * Entrées des modules logistiques : approvisionnement (articles, fournisseurs,
 * commandes), équipements, transport.
 *
 * Ces routes déplacent du stock et engagent de l'argent : les quantités et les
 * prix sont bornés, et les lignes de commande sont vérifiées une par une —
 * `parseInt(undefined)` donnait jusqu'ici un `NaN` qui remontait jusqu'au
 * total de la commande.
 */

// ══ Articles d'approvisionnement ═════════════════════════════════════════════

const SUPPLY_CATEGORIES = ['consommable_medical', 'materiel', 'fourniture_bureau', 'linge_hygiene', 'autre'] as const;

/**
 * `currentStock` est volontairement absent : le stock n'entre que par un
 * mouvement (réception ou ajustement), qui laisse une trace. La modification
 * l'écartait déjà ; la création ne le faisait pas.
 */
export const createSupplyItemSchema = z.object({
  name:           text('Le nom de l\'article', 200),
  reference:      optionalText('La référence', 80),
  category:       enumOf('La catégorie', SUPPLY_CATEGORIES),
  unit:           optionalText('L\'unité', 30),
  description:    optionalText('La description'),
  alertThreshold: count('Le seuil d\'alerte', { min: 0, max: 1_000_000 }).optional(),
  unitCostPrice:  optionalPrice('Le prix d\'achat'),
  isActive:       z.coerce.boolean().optional(),
}).strict();

export const updateSupplyItemSchema = createSupplyItemSchema.partial();

/**
 * Ajustement manuel de stock : la quantité est signée (un inventaire corrige
 * à la hausse comme à la baisse) mais jamais nulle, et le motif est exigé —
 * c'est la seule justification d'un écart d'inventaire.
 */
export const adjustStockSchema = z.object({
  quantity: z.coerce.number({ required_error: 'La quantité est requise.', invalid_type_error: 'La quantité doit être un nombre.' })
    .int('La quantité doit être un nombre entier.')
    .min(-1_000_000, 'La quantité est hors limites.')
    .max(1_000_000, 'La quantité est hors limites.')
    .refine(v => v !== 0, 'La quantité ne peut pas être nulle.'),
  type:     optionalEnum('Le type de mouvement', ['entry', 'exit', 'adjustment'] as const),
  reason:   text('Le motif de l\'ajustement', 300),
}).strict();

// ══ Fournisseurs ═════════════════════════════════════════════════════════════

export const createSupplierSchema = z.object({
  name:        text('Le nom du fournisseur', 200),
  contactName: optionalText('Le nom du contact', 120),
  phone:       optionalPhone(),
  email:       optionalEmail(),
  address:     optionalText('L\'adresse', 300),
  notes:       optionalText('Les notes'),
  isActive:    z.coerce.boolean().optional(),
}).strict();

export const updateSupplierSchema = createSupplierSchema.partial();

// ══ Commandes fournisseur ════════════════════════════════════════════════════

const orderLine = z.object({
  itemId:          id('L\'article'),
  itemKind:        optionalEnum('La nature de l\'article', ['supply', 'drug'] as const),
  quantityOrdered: count('La quantité commandée', { min: 1, max: 1_000_000 }),
  unitPrice:       price('Le prix unitaire'),
}).strip();

export const createPurchaseOrderSchema = z.object({
  supplierId:   id('Le fournisseur'),
  items:        z.array(orderLine).min(1, 'Indiquez au moins un article.').max(200),
  expectedDate: optionalDate('La date de livraison attendue'),
  notes:        optionalText('Les notes'),
}).strict();

export const updatePurchaseOrderSchema = z.object({
  supplierId:   optionalId('Le fournisseur'),
  items:        z.array(orderLine).min(1, 'Indiquez au moins un article.').max(200).optional(),
  expectedDate: optionalDate('La date de livraison attendue'),
  notes:        optionalText('Les notes'),
}).strict();

/**
 * Réception : les médicaments entrent en stock par lot daté, les consommables
 * non. Le numéro de lot et la péremption restent donc facultatifs ici, et le
 * contrôleur les exige pour les lignes de type `drug`.
 */
const receiptLine = z.object({
  itemId:           id('L\'article'),
  quantityReceived: count('La quantité reçue', { min: 0, max: 1_000_000 }),
  batchNumber:      optionalText('Le numéro de lot', 60),
  expirationDate:   optionalDate('La date de péremption'),
  unitSalePrice:    optionalPrice('Le prix de vente'),
}).strip();

export const receivePurchaseOrderSchema = z.object({
  items: z.array(receiptLine).min(1, 'Aucun article à réceptionner.').max(200),
}).strict();

export const purchaseOrderIdParam = idParam('L\'identifiant de la commande');
export const supplierIdParam      = idParam('L\'identifiant du fournisseur');
export const supplyItemIdParam    = idParam('L\'identifiant de l\'article');

// ══ Équipements ══════════════════════════════════════════════════════════════

const EQUIPMENT_CATEGORIES = ['diagnostic', 'therapeutic', 'surgical', 'laboratory', 'it', 'furniture', 'vehicle', 'other'] as const;
const EQUIPMENT_STATUS     = ['operational', 'maintenance', 'broken', 'retired'] as const;

export const createEquipmentSchema = z.object({
  name:              text('Le nom de l\'équipement', 200),
  category:          enumOf('La catégorie', EQUIPMENT_CATEGORIES),
  brand:             optionalText('La marque', 120),
  modelName:         optionalText('Le modèle', 120),
  serialNumber:      optionalText('Le numéro de série', 120),
  status:            optionalEnum('Le statut', EQUIPMENT_STATUS),
  location:          text('L\'emplacement', 200),
  purchaseDate:      optionalDate('La date d\'achat'),
  purchasePrice:     optionalPrice('Le prix d\'achat'),
  warrantyExpiry:    optionalDate('La fin de garantie'),
  nextMaintenanceAt: optionalDate('La prochaine maintenance'),
  notes:             optionalText('Les notes'),
  isActive:          z.coerce.boolean().optional(),
}).strict();

export const updateEquipmentSchema = createEquipmentSchema.partial();

/** La date de l'intervention est posée par le serveur, pas par le client. */
export const maintenanceSchema = z.object({
  type:        enumOf('Le type d\'intervention', ['preventive', 'corrective', 'calibration'] as const),
  description: text('La description de l\'intervention', 1_000),
  cost:        optionalPrice('Le coût'),
  provider:    optionalText('Le prestataire', 200),
  nextDueDate: optionalDate('La prochaine échéance'),
}).strict();

export const equipmentIdParam = idParam('L\'identifiant de l\'équipement');

// ══ Transport ════════════════════════════════════════════════════════════════

const TRANSPORT_PRIORITY = ['urgent', 'normal', 'scheduled'] as const;
const TRANSPORT_TYPES    = ['patient_transfer', 'pickup', 'internal', 'other'] as const;
const TRANSPORT_STATUS   = ['pending', 'assigned', 'in_progress', 'completed', 'cancelled'] as const;

export const createTransportRequestSchema = z.object({
  patient:       optionalId('Le patient'),
  priority:      enumOf('La priorité', TRANSPORT_PRIORITY),
  type:          enumOf('Le type de transport', TRANSPORT_TYPES),
  origin:        text('Le lieu de départ', 200),
  destination:   text('La destination', 200),
  scheduledDate: dateString('La date prévue'),
  driver:        optionalId('Le chauffeur'),
  vehicle:       optionalId('Le véhicule'),
  notes:         optionalText('Les notes'),
}).strict();

export const updateTransportRequestSchema = z.object({
  priority:           optionalEnum('La priorité', TRANSPORT_PRIORITY),
  type:               optionalEnum('Le type de transport', TRANSPORT_TYPES),
  origin:             optionalText('Le lieu de départ', 200),
  destination:        optionalText('La destination', 200),
  scheduledDate:      optionalDate('La date prévue'),
  driver:             optionalId('Le chauffeur'),
  vehicle:            optionalId('Le véhicule'),
  status:             optionalEnum('Le statut', TRANSPORT_STATUS),
  departureTime:      optionalDate('L\'heure de départ'),
  arrivalTime:        optionalDate('L\'heure d\'arrivée'),
  notes:              optionalText('Les notes'),
  cancellationReason: optionalText('Le motif d\'annulation', 300),
}).strict();

const VEHICLE_TYPES  = ['ambulance', 'transfer', 'utility'] as const;
const VEHICLE_STATUS = ['available', 'in_use', 'maintenance', 'out_of_service'] as const;

export const createVehicleSchema = z.object({
  name:            text('Le nom du véhicule', 120),
  type:            enumOf('Le type de véhicule', VEHICLE_TYPES),
  licensePlate:    text('L\'immatriculation', 20),
  brand:           optionalText('La marque', 80),
  vehicleModel:    optionalText('Le modèle', 80),
  year:            count('L\'année', { min: 1950, max: 2_100 }).optional(),
  capacity:        count('La capacité', { min: 1, max: 60 }).optional(),
  status:          optionalEnum('Le statut', VEHICLE_STATUS),
  lastMaintenance: optionalDate('La dernière maintenance'),
  nextMaintenance: optionalDate('La prochaine maintenance'),
  notes:           optionalText('Les notes'),
}).strict();

export const updateVehicleSchema = createVehicleSchema.partial();

export const transportRequestIdParam = idParam('L\'identifiant de la demande');
export const vehicleIdParam          = idParam('L\'identifiant du véhicule');

// ══ Filtres de liste ═════════════════════════════════════════════════════════

export const logisticsListQuery = listQuery.extend({
  status:   z.string().max(40).optional(),
  category: z.string().max(60).optional(),
  supplier: optionalId('Le fournisseur'),
  item:     optionalId('L\'article'),
});
