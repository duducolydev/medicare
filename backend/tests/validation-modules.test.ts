import request from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app';
import { Settings } from '../src/models/settings.model';
import { Department } from '../src/models/department.model';
import { Incident } from '../src/models/incident.model';
import { SupplyItem } from '../src/models/supply-item.model';
import { Role } from '../src/models/role.model';
import { AccountingTransaction } from '../src/models/accountingTransaction.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser, createPatient } from './helpers/factories';

/**
 * Validation des entrées : modules de soins, logistique, RH, qualité,
 * plateforme.
 *
 * La première vague de validation couvrait l'authentification, la chaîne
 * financière et les modules cliniques principaux. Ces quinze modules-ci
 * recevaient encore leur corps de requête sans contrôle : plusieurs passaient
 * `req.body` entier à `Model.create`, et les bornes physiologiques comme les
 * dates inversées n'étaient vérifiées nulle part.
 *
 * Ce que ces tests fixent : une entrée mal formée est refusée en 400 avec un
 * message en français, et rien n'est écrit en base.
 */

const API = '/api/v1';
const oid = () => new mongoose.Types.ObjectId().toString();

let auth = '';

beforeEach(async () => {
  invalidateAccessCache();
  auth = (await createUser('admin')).auth;
});

const post  = (p: string, body: unknown) => request(app).post(`${API}${p}`).set('Authorization', auth).send(body);
const patch = (p: string, body: unknown) => request(app).patch(`${API}${p}`).set('Authorization', auth).send(body);
const del   = (p: string) => request(app).delete(`${API}${p}`).set('Authorization', auth);

// ══ Soins infirmiers ═════════════════════════════════════════════════════════

describe('Soins infirmiers', () => {
  it('refuse une température invraisemblable dans les constantes', async () => {
    const res = await post(`/nursing/admissions/${oid()}/vitals`, { temperature: 65 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/température/i);
  });

  it('refuse une douleur côtée hors de l\'échelle de 0 à 10', async () => {
    const res = await post(`/nursing/admissions/${oid()}/vitals`, { painLevel: 50 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/douleur/i);
  });

  it('refuse un identifiant de séjour mal formé plutôt que de lever un CastError', async () => {
    const res = await post('/nursing/admissions/pas-un-id/vitals', { heartRate: 80 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/séjour/i);
  });

  it('exige le type et l\'intitulé d\'un soin planifié', async () => {
    const res = await post(`/nursing/admissions/${oid()}/tasks`, { label: 'Pansement' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/type de soin/i);
  });

  it('refuse une transmission vide', async () => {
    const res = await post('/nursing/transmissions', { department: oid(), content: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/transmission/i);
  });
});

// ══ Bloc opératoire ══════════════════════════════════════════════════════════

describe('Bloc opératoire', () => {
  const intervention = {
    patient: oid(), surgeon: oid(), room: oid(),
    interventionType: 'Appendicectomie',
    scheduledAt: '2026-12-01T08:00:00.000Z',
    estimatedDuration: 90,
  };

  it('refuse une durée d\'intervention en dessous de cinq minutes', async () => {
    const res = await post('/bloc', { ...intervention, estimatedDuration: 2 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/durée/i);
  });

  it('refuse un numéro d\'intervention imposé depuis l\'extérieur', async () => {
    const res = await post('/bloc', { ...intervention, interventionNumber: 'BLOC-2026-0001' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
  });

  it('refuse un type d\'anesthésie hors liste', async () => {
    const res = await post('/bloc', { ...intervention, anesthesiaType: 'hypnose' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/anesthésie/i);
  });

  it('n\'accepte pas de code de salle à la création : il est attribué par le serveur', async () => {
    const res = await post('/bloc/rooms', { name: 'Salle 1', code: 'BO-99' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
  });
});

// ══ Maternité ════════════════════════════════════════════════════════════════

describe('Maternité', () => {
  it('refuse des dernières règles postérieures au terme prévu', async () => {
    const res = await post('/maternite/pregnancies', {
      patient: oid(), ddr: '2026-10-01', dpa: '2026-03-01',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/dernières règles/i);
  });

  it('refuse un score d\'Apgar supérieur à 10', async () => {
    const res = await post('/maternite/deliveries', {
      pregnancy: oid(), patient: oid(), doctor: oid(),
      deliveryDate: '2026-11-20', deliveryType: 'vaginal', apgar5: 12,
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/apgar/i);
  });

  it('refuse un poids de naissance invraisemblable', async () => {
    const res = await post('/maternite/deliveries', {
      pregnancy: oid(), patient: oid(), doctor: oid(),
      deliveryDate: '2026-11-20', deliveryType: 'vaginal', babyWeight: 45_000,
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/poids de naissance/i);
  });

  it('refuse un mode d\'accouchement hors liste', async () => {
    const res = await post('/maternite/deliveries', {
      pregnancy: oid(), patient: oid(), doctor: oid(),
      deliveryDate: '2026-11-20', deliveryType: 'telepathie',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/accouchement/i);
  });
});

// ══ Morgue ═══════════════════════════════════════════════════════════════════

describe('Morgue', () => {
  const body = { lastName: 'Diop', firstName: 'Ousmane', dateOfDeath: '2026-11-20', slot: 'C-04' };

  it('exige un emplacement à l\'admission d\'un corps', async () => {
    const res = await post('/morgue', { ...body, slot: undefined });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/emplacement/i);
  });

  it('refuse des circonstances de décès hors liste', async () => {
    const res = await post('/morgue', { ...body, circumstance: 'inconnue' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/circonstances/i);
  });

  /**
   * La remise d'un corps est un acte d'état civil : sans nom, la trace ne vaut
   * rien. Le contrôleur acceptait un corps de requête vide.
   */
  it('refuse une remise de corps sans nom de destinataire', async () => {
    const res = await post(`/morgue/${oid()}/release`, {});

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/remis/i);
  });

  it('refuse un transfert sans établissement de destination', async () => {
    const res = await post(`/morgue/${oid()}/transfer`, { transferredTo: '' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/destination/i);
  });
});

// ══ Imagerie ═════════════════════════════════════════════════════════════════

describe('Imagerie', () => {
  it('refuse une demande sans aucun examen', async () => {
    const res = await post('/imaging/requests', {
      patientId: oid(), doctorId: oid(), examTypeIds: [],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/au moins un examen/i);
  });

  it('refuse un compte rendu vide', async () => {
    const res = await patch(`/imaging/requests/${oid()}/exams/${oid()}/report`, { text: '  ' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/compte rendu/i);
  });

  /** Un indice non numérique partait en `splice(NaN, 1)`, qui retire le premier élément. */
  it('refuse un indice d\'image non numérique', async () => {
    const res = await del(`/imaging/requests/${oid()}/exams/${oid()}/images/derniere`);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/indice de l'image/i);
  });

  it('refuse une catégorie d\'examen hors nomenclature', async () => {
    const res = await post('/imaging/exam-types', {
      name: 'Radio thorax', code: 'RX-TH', category: 'teleportation', price: 15_000,
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/catégorie/i);
  });
});

// ══ Approvisionnement ════════════════════════════════════════════════════════

describe('Approvisionnement', () => {
  it('refuse un ajustement de stock à quantité nulle', async () => {
    const res = await post(`/supply/items/${oid()}/adjust`, { quantity: 0, reason: 'Inventaire' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/nulle/i);
  });

  /** Un écart d'inventaire sans motif est un trou dans la traçabilité. */
  it('exige un motif pour tout ajustement de stock', async () => {
    const res = await post(`/supply/items/${oid()}/adjust`, { quantity: -5 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/motif/i);
  });

  it('refuse un stock initial posé directement : il n\'entre que par un mouvement', async () => {
    const res = await post('/supply/items', {
      name: 'Compresses', category: 'consommable_medical', currentStock: 500,
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
    expect(await SupplyItem.countDocuments()).toBe(0);
  });

  it('refuse une ligne de commande dont le prix n\'est pas un nombre', async () => {
    const res = await post('/purchase-orders', {
      supplierId: oid(),
      items: [{ itemId: oid(), quantityOrdered: 10, unitPrice: 'gratuit' }],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/prix unitaire/i);
  });

  it('refuse une commande sans aucune ligne', async () => {
    const res = await post('/purchase-orders', { supplierId: oid(), items: [] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/au moins un article/i);
  });

  it('refuse une quantité commandée à zéro', async () => {
    const res = await post('/purchase-orders', {
      supplierId: oid(),
      items: [{ itemId: oid(), quantityOrdered: 0, unitPrice: 1_000 }],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/quantité commandée/i);
  });

  it('refuse une adresse e-mail de fournisseur invalide', async () => {
    const res = await post('/suppliers', { name: 'Sodipharm', email: 'pas-une-adresse' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/e-mail/i);
  });
});

// ══ Équipements ══════════════════════════════════════════════════════════════

describe('Équipements', () => {
  it('exige un emplacement : un équipement introuvable n\'est pas maintenable', async () => {
    const res = await post('/equipment', { name: 'Échographe', category: 'diagnostic' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/emplacement/i);
  });

  it('refuse un type de maintenance hors liste', async () => {
    const res = await post(`/equipment/${oid()}/maintenance`, {
      type: 'bricolage', description: 'Resserrage',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/type d'intervention/i);
  });
});

// ══ Transport ════════════════════════════════════════════════════════════════

describe('Transport', () => {
  it('refuse une priorité hors liste', async () => {
    const res = await post('/transport/requests', {
      priority: 'tres-urgent', type: 'pickup',
      origin: 'Urgences', destination: 'Radiologie', scheduledDate: '2026-11-28T10:00:00.000Z',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/priorité/i);
  });

  it('exige une destination', async () => {
    const res = await post('/transport/requests', {
      priority: 'normal', type: 'pickup', origin: 'Urgences',
      scheduledDate: '2026-11-28T10:00:00.000Z',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/destination/i);
  });

  it('refuse une immatriculation vide pour un véhicule', async () => {
    const res = await post('/transport/vehicles', {
      name: 'Ambulance 1', type: 'ambulance', licensePlate: '',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/immatriculation/i);
  });
});

// ══ Qualité & incidents ══════════════════════════════════════════════════════

describe('Qualité & incidents', () => {
  const incident = {
    title: 'Chute en chambre 12',
    type: 'ei', category: 'chute', severity: 'moderee',
    description: 'Patient retrouvé au sol, sans traumatisme apparent.',
    location: 'Chambre 12', occurredAt: '2026-11-25T14:30:00.000Z',
  };

  /**
   * La déclaration passait `req.body` entier à `Incident.create` : un appel
   * pouvait s'attribuer la déclaration à quelqu'un d'autre, ou arriver déjà
   * clos avec son plan d'actions.
   */
  it('refuse un déclarant imposé depuis l\'extérieur', async () => {
    const res = await post('/quality', { ...incident, declaredBy: oid() });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('refuse un incident arrivant déjà clos avec son plan d\'actions', async () => {
    const res = await post('/quality', {
      ...incident,
      status: 'closed',
      actions: [{ description: 'Rien à faire', responsible: oid(), dueDate: '2026-12-01' }],
    });

    expect(res.status).toBe(400);
    expect(await Incident.countDocuments()).toBe(0);
  });

  it('exige la précision de catégorie quand « autre » est choisi', async () => {
    const res = await post('/quality', { ...incident, category: 'autre' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/précisez la catégorie/i);
  });

  /**
   * L'écran nomme ce champ `patientId` : la clé ne correspondant pas au modèle,
   * Mongoose l'écartait sans bruit et le patient concerné disparaissait.
   */
  it('rattache le patient concerné envoyé sous le nom patientId', async () => {
    const patient = await createPatient();

    const res = await post('/quality', { ...incident, patientId: String(patient._id) });

    expect(res.status).toBe(201);
    expect(String((await Incident.findOne().lean())?.patient)).toBe(String(patient._id));
  });

  it('refuse une gravité hors échelle', async () => {
    const res = await post('/quality', { ...incident, severity: 'catastrophique' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/gravité/i);
  });

  it('exige un responsable et une échéance pour une action correctrice', async () => {
    const res = await post(`/quality/${oid()}/actions`, { description: 'Revoir la procédure' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/responsable|échéance/i);
  });
});

// ══ Congés & planning ════════════════════════════════════════════════════════

describe('Congés', () => {
  it('refuse une date de fin antérieure à la date de début', async () => {
    const res = await post('/leaves', {
      type: 'conge_paye', startDate: '2026-12-20', endDate: '2026-12-05',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/date de fin/i);
  });

  it('refuse un type de congé hors liste', async () => {
    const res = await post('/leaves', {
      type: 'sabbatique', startDate: '2026-12-01', endDate: '2026-12-05',
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/type de congé/i);
  });

  it('refuse un statut de décision hors liste', async () => {
    const res = await patch(`/leaves/${oid()}/status`, { status: 'peut-etre' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/statut/i);
  });
});

describe('Planning & gardes', () => {
  const shift = {
    staffId: oid(), date: '2026-12-01',
    startTime: '08:00', endTime: '16:00', type: 'garde',
  };

  it('refuse une heure hors format HH:MM', async () => {
    const res = await post('/planning/shifts', { ...shift, startTime: '8h' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/HH:MM/);
  });

  it('refuse une garde qui finit avant de commencer', async () => {
    const res = await post('/planning/shifts', { ...shift, startTime: '18:00', endTime: '09:00' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/heure de fin/i);
  });

  it('refuse une heure de 25 h', async () => {
    const res = await post('/planning/shifts', { ...shift, endTime: '25:00' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/HH:MM/);
  });
});

// ══ Rôles & permissions ══════════════════════════════════════════════════════

describe('Rôles & permissions', () => {
  /**
   * La matrice commande tous les droits : un module inconnu y serait rangé
   * sans jamais être consulté, et l'écran afficherait un droit accordé qui
   * n'en est pas un.
   */
  it('refuse un module inconnu dans la matrice de permissions', async () => {
    const res = await post('/roles', {
      name: 'Rôle inventé', code: 'invente',
      permissions: [{ module: 'teleportation', actions: ['view'] }],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/module/i);
  });

  it('refuse une action inventée', async () => {
    const res = await post('/roles', {
      name: 'Rôle inventé', code: 'invente',
      permissions: [{ module: 'patients', actions: ['sudo'] }],
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/action/i);
  });

  it('refuse un code de rôle contenant des espaces ou des majuscules', async () => {
    const res = await post('/roles', { name: 'Chef de service', code: 'Chef Service' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/code du rôle/i);
  });

  it('accepte une matrice correcte', async () => {
    const res = await post('/roles', {
      name: 'Agent de caisse', code: 'caisse-test', color: '#D97706',
      permissions: [{ module: 'paiements', actions: ['view', 'create'] }],
    });

    expect(res.status).toBe(201);
  });
});

// ══ Paramètres ═══════════════════════════════════════════════════════════════

describe('Paramètres', () => {
  it('refuse une durée de session nulle, qui enfermerait tout le monde dehors', async () => {
    const res = await patch('/settings', { security: { sessionDuration: 0 } });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/durée de session/i);
  });

  it('refuse un nombre d\'essais de connexion négatif', async () => {
    const res = await patch('/settings', { security: { maxLoginAttempts: -1 } });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/essais/i);
  });

  it('refuse une couleur hors format hexadécimal', async () => {
    const res = await patch('/settings', { primaryColor: 'bleu' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/couleur/i);
  });

  /**
   * `landing` ne figurait pas dans la liste blanche du contrôleur : l'onglet
   * Vitrine envoyait sa configuration, l'interface annonçait « enregistré », et
   * rien n'était conservé.
   */
  it('enregistre la configuration de la vitrine', async () => {
    const res = await patch('/settings', {
      landing: { aboutTitle: 'Notre clinique', footerTagline: 'Soigner autrement.' },
    });

    expect(res.status).toBe(200);

    const saved = await Settings.findOne().lean();
    expect(saved?.landing?.aboutTitle).toBe('Notre clinique');
    expect(saved?.landing?.footerTagline).toBe('Soigner autrement.');
  });

  it('refuse une clé de module inconnue', async () => {
    const res = await patch('/settings/modules', { teleportation: true });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
  });

  it('refuse une valeur de module qui n\'est pas un booléen', async () => {
    const res = await patch('/settings/modules', { pharmacie: 'oui' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/pharmacie/i);
  });

  it('accepte l\'activation d\'un module', async () => {
    await Settings.create({ structureName: 'Clinique Test', email: 'test@clinique.sn' } as never);

    const res = await patch('/settings/modules', { morgue: true });

    expect(res.status).toBe(200);
    expect((await Settings.findOne().lean())?.modules?.morgue).toBe(true);
  });
});

// ══ Comptabilité ═════════════════════════════════════════════════════════════

describe('Comptabilité', () => {
  const entry = {
    type: 'expense', category: 'Fournitures', description: 'Achat de consommables',
    amount: 150_000, date: '2026-11-25', paymentMethod: 'cash',
  };

  /**
   * Les écritures issues de la facturation portent `sourceModule` et servent au
   * rapprochement : une saisie manuelle qui s'en réclamerait ferait apparaître
   * un règlement de facture inexistant.
   */
  it('refuse une saisie manuelle se réclamant d\'un module source', async () => {
    const res = await post('/accounting', { ...entry, sourceModule: 'facturation' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
    expect(await AccountingTransaction.countDocuments()).toBe(0);
  });

  it('refuse un numéro d\'écriture imposé', async () => {
    const res = await post('/accounting', { ...entry, transactionNumber: 'TRX-2026-0001' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/non autorisé/i);
  });

  it('refuse un moyen de paiement hors liste', async () => {
    const res = await post('/accounting', { ...entry, paymentMethod: 'troc' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/moyen de paiement/i);
  });

  it('refuse un montant négatif', async () => {
    const res = await post('/accounting', { ...entry, amount: -5_000 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/montant/i);
  });

  it('accepte une écriture bien formée', async () => {
    const res = await post('/accounting', entry);

    expect(res.status).toBe(201);
    expect(await AccountingTransaction.countDocuments()).toBe(1);
  });
});

// ══ Messagerie & documents ═══════════════════════════════════════════════════

describe('Messagerie', () => {
  it('refuse un destinataire mal formé', async () => {
    const res = await post('/messages/conversations', { targetUserId: 'moi' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/destinataire/i);
  });

  it('refuse un groupe sans participant', async () => {
    const res = await post('/messages/conversations/group', { name: 'Équipe de nuit', participantIds: [] });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/participant/i);
  });
});

describe('Documents', () => {
  it('refuse un type de document généré hors des deux types pris en charge', async () => {
    const patient = await createPatient();
    const doctor  = await createUser('doctor');

    const res = await request(app)
      .post(`${API}/documents/generate`)
      .set('Authorization', doctor.auth)
      .send({ patientId: String(patient._id), type: 'facture', title: 'Document', data: {} });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/type de document/i);
  });
});

// ══ Vitrine ══════════════════════════════════════════════════════════════════

describe('Vitrine', () => {
  const article = {
    title: 'Prévenir le paludisme', slug: 'prevenir-le-paludisme',
    excerpt: 'Les gestes qui comptent pendant la saison des pluies.',
    category: 'Prévention', author: 'Dr Fall',
  };

  it('refuse un lien d\'article contenant des espaces', async () => {
    const res = await post('/blog', { ...article, slug: 'prevenir le paludisme' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/lien \(slug\)/i);
  });

  it('refuse une note de témoignage hors de l\'échelle de 1 à 5', async () => {
    const res = await post('/testimonials', {
      name: 'Awa Sarr', initials: 'AS', content: 'Très bon accueil.', rating: 9,
    });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/note/i);
  });

  it('accepte un article bien formé', async () => {
    const res = await post('/blog', article);

    expect(res.status).toBe(201);
  });
});

// ══ Charges utiles réelles des formulaires ═══════════════════════════════════

/**
 * Un schéma trop strict casse un écran qui fonctionnait. Ces tests reprennent
 * ce que les formulaires envoient vraiment — y compris leurs champs vides et
 * les objets relus du serveur puis renvoyés tels quels — et vérifient que la
 * validation les laisse passer.
 */
describe('Charges utiles réelles des formulaires', () => {
  /**
   * Urgences : les deux actions du parcours, reprises telles que l'écran les
   * envoie. Les valeurs de statut et d'orientation du schéma avaient été
   * inventées plutôt que reprises du modèle, et refusaient en 400 la prise en
   * charge comme l'orientation vers le domicile.
   */
  describe('Urgences — parcours d\'un passage', () => {
    const createPassage = () => post('/emergencies', {
      patientName: 'Awa Sarr', patientAge: 34, patientGender: 'F',
      triageLevel: 3, motif: 'Douleur thoracique',
      vitals: { bloodPressure: '150/95', heartRate: 92, temperature: 37.4 },
      notes: '',
    });

    it('accepte la prise en charge telle que l\'écran l\'envoie', async () => {
      const created = await createPassage();
      expect(created.status).toBe(201);

      const doctor = await createUser('doctor');
      const dept   = await Department.create({ name: 'Cardiologie', code: `cardio-${Date.now()}` });

      const res = await patch(`/emergencies/${created.body.emergency._id}`, {
        status:          'in-progress',
        assignedDoctor:  String(doctor.user._id),
        department:      String(dept._id),
        takenInChargeAt: new Date().toISOString(),
        notes:           'Patient installé en salle 2.',
      });

      expect(res.status).toBe(200);
      expect(res.body.emergency.status).toBe('in-progress');
    });

    it('accepte l\'orientation vers le domicile telle que l\'écran l\'envoie', async () => {
      const created = await createPassage();

      const res = await patch(`/emergencies/${created.body.emergency._id}`, {
        status:           'discharged',
        orientation:      'sortie',
        diagnosisRetenu:  'Douleur pariétale bénigne',
        ordonnanceSortie: 'Paracétamol 1 g si douleur',
        dischargedAt:     new Date().toISOString(),
        notes:            '',
      });

      expect(res.status).toBe(200);
      expect(res.body.emergency.orientation).toBe('sortie');
    });

    it('refuse toujours un statut qui n\'existe pas', async () => {
      const created = await createPassage();

      const res = await patch(`/emergencies/${created.body.emergency._id}`, { status: 'en-observation' });

      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/statut/i);
    });
  });

  /** Les formulaires gardent leur état en chaînes : un champ non rempli part en `''`. */
  it('accepte un fournisseur sans téléphone ni e-mail renseignés', async () => {
    const res = await post('/suppliers', {
      name: 'Sodipharm', contactName: '', phone: '', email: '', address: '', notes: '',
    });

    expect(res.status).toBe(201);
  });

  it('accepte un patient sans téléphone renseigné', async () => {
    const res = await post('/patients', {
      email: `pat.${Date.now()}@test.sn`, firstName: 'Awa', lastName: 'Sarr',
      phone: '', dateOfBirth: '1990-04-12', gender: 'F',
    });

    expect(res.status).toBe(201);
  });

  /** Un prix d'achat se saisit avec `parseFloat` : les décimales doivent passer. */
  it('accepte un prix d\'achat décimal sur un article', async () => {
    const res = await post('/supply/items', {
      name: 'Gants nitrile', category: 'consommable_medical', unit: 'boîte',
      alertThreshold: 10, unitCostPrice: 1_500.5,
    });

    expect(res.status).toBe(201);
    expect((await SupplyItem.findOne().lean())?.unitCostPrice).toBeCloseTo(1_500.5);
  });

  it('accepte un membre du personnel avec sa fonction et son permis de conduire', async () => {
    const role = await Role.create({
      name: 'Chauffeur', code: `chauffeur-${Date.now()}`, color: '#1E40AF',
      isSystem: false, permissions: [{ module: 'transport', actions: ['view'] }],
    });

    const res = await post('/staff', {
      email: `chauffeur.${Date.now()}@test.sn`, firstName: 'Modou', lastName: 'Fall',
      phone: '', roleId: String(role._id), position: 'Chauffeur',
      driverLicense: { number: 'SN-884421', category: 'C', expiryDate: '2029-06-30' },
    });

    expect(res.status).toBe(201);
    // Le contrôleur ne retenait que l'identité : le poste et le permis saisis
    // dans le même formulaire étaient perdus à la création.
    expect(res.body.staff.position).toBe('Chauffeur');
    expect(res.body.staff.driverLicense?.number).toBe('SN-884421');
  });

  /**
   * L'onglet Général garde l'objet `settings` entier dans son formulaire et le
   * renvoie tel quel : `_id`, `modules`, `__v` et horodatages compris.
   */
  it('accepte le renvoi de l\'objet de paramètres complet', async () => {
    await patch('/settings', { structureName: 'Clinique du Point E' });
    const current = (await request(app).get(`${API}/settings`)).body.settings;

    expect(current._id).toBeDefined();   // l'écran renvoie bien ce bloc

    const res = await patch('/settings', { ...current, slogan: 'Soigner autrement.' });

    expect(res.status).toBe(200);
    expect((await Settings.findOne().lean())?.slogan).toBe('Soigner autrement.');
  });

  /**
   * Les permissions sont un tableau de sous-documents : chacune porte un `_id`
   * que l'écran des rôles relit puis renvoie à l'enregistrement.
   */
  it('accepte une matrice de permissions relue du serveur, avec ses _id', async () => {
    const created = await post('/roles', {
      name: 'Agent test', code: `agent-${Date.now()}`, color: '#1E40AF',
      permissions: [{ module: 'patients', actions: ['view'] }],
      isSystem: false,
    });
    expect(created.status).toBe(201);

    const roleFromApi = (await request(app).get(`${API}/roles`).set('Authorization', auth))
      .body.roles.find((r: { code: string }) => r.code === created.body.role.code);
    expect(roleFromApi.permissions[0]._id).toBeDefined();

    const res = await patch(`/roles/${roleFromApi._id}`, {
      permissions: [...roleFromApi.permissions, { module: 'agenda', actions: ['view', 'create'] }],
    });

    expect(res.status).toBe(200);
    expect(res.body.role.permissions).toHaveLength(2);
  });

  /** L'onglet Modules renvoie l'intégralité du bloc relu du serveur. */
  it('accepte le renvoi de tous les interrupteurs de modules', async () => {
    await Settings.create({ structureName: 'Clinique Test', email: 'test@clinique.sn' } as never);
    const modules = (await Settings.findOne().lean())?.modules;

    const res = await patch('/settings/modules', { ...modules, morgue: true });

    expect(res.status).toBe(200);
    expect((await Settings.findOne().lean())?.modules?.morgue).toBe(true);
  });
});
