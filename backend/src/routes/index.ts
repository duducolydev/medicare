import { Router } from 'express';
import authRoutes        from './auth.routes';
import patientRoutes     from './patient.routes';
import doctorRoutes      from './doctor.routes';
import staffRoutes       from './staff.routes';
import appointmentRoutes from './appointment.routes';
import departmentRoutes  from './department.routes';
import settingsRoutes    from './settings.routes';
import roleRoutes        from './role.routes';
import documentRoutes      from './document.routes';
import consultationRoutes  from './consultation.routes';
import emergencyRoutes     from './emergency.routes';
import labRoutes           from './lab.routes';
import pharmacyRoutes      from './pharmacy.routes';
import billingRoutes       from './invoice.routes';
import paymentRoutes       from './payment.routes';
import insuranceRoutes     from './insurance.routes';
import notificationRoutes  from './notification.routes';
import analyticsRoutes     from './analytics.routes';
import reportRoutes        from './report.routes';
import searchRoutes        from './search.routes';
import landingRoutes       from './landing.routes';
import testimonialRoutes   from './testimonial.routes';
import blogRoutes          from './blog.routes';
import auditRoutes         from './audit.routes';
import planningRoutes      from './planning.routes';
import admissionRoutes     from './admission.routes';
import admissionDeskRoutes from './admission-request.routes';
import roomRoutes          from './room.routes';
import supplierRoutes      from './supplier.routes';
import supplyRoutes        from './supply.routes';
import purchaseOrderRoutes from './purchase-order.routes';
import nursingRoutes       from './nursing.routes';
import leaveRoutes         from './leave.routes';
import imagingRoutes        from './imaging.routes';
import incidentRoutes       from './incident.routes';
import morgueRoutes         from './morgue.routes';
import equipmentRoutes      from './equipment.routes';
import blocRoutes           from './bloc.routes';
import materniteRoutes      from './maternite.routes';
import accountingRoutes     from './accounting.routes';
import transportRoutes     from './transport.routes';
import messagingRoutes     from './messaging.routes';

import { guardModule, patientScoped } from '../middlewares/access.middleware';

const router = Router();

// ── Contrôle d'accès par module ───────────────────────────────────────────────
// Chaque préfixe est rattaché à un module de la matrice de permissions
// (Paramètres → Rôles) et, le cas échéant, à l'interrupteur du module
// (Paramètres → Modules). `readAlso` liste les modules qui consomment
// légitimement ces données, `writeAlso` ceux qui peuvent y écrire.
// Voir access.middleware.ts pour les règles détaillées.

router.use('/auth',          authRoutes);

router.use('/patients',      guardModule('patients', {
  settingsKey: 'dpe',
  // Modules de soin qui ont besoin de rechercher et sélectionner un patient.
  // Transport, Morgue et Qualité en sont exclus : les noms dont ils ont besoin
  // sont déjà joints à leurs propres enregistrements.
  readAlso:  ['agenda','consultations','urgences','hospitalisation','soins','laboratoire','imagerie','pharmacie','facturation','paiements','bloc','maternite'],
  writeAlso: ['agenda','urgences'],
  skip: req => req.path.startsWith('/me'),   // profil patient personnel
}), patientRoutes);

router.use('/doctors',       guardModule('patients', {
  staffRead: true,                            // annuaire : lecture ouverte au personnel
  writeAlso: ['personnel'],
  publicRead: true,                           // vitrine publique
  skip: req => req.path.startsWith('/me'),
}), doctorRoutes);

router.use('/staff',         guardModule('personnel', {
  settingsKey: 'personnel',
  staffRead: true,                            // trombinoscope utilisé par Qualité, Planning, Transport…
}), staffRoutes);

router.use('/appointments',  guardModule('agenda', {
  settingsKey: 'agenda',
  readAlso:  ['consultations','teleconsultation','facturation'],
  writeAlso: ['consultations','teleconsultation'],
}), appointmentRoutes);

router.use('/departments',   guardModule('patients', { publicRead: true, writeAlso: ['settings'] }), departmentRoutes);
router.use('/settings',      settingsRoutes);  // GET public (démarrage), PATCH réservé admin
router.use('/roles',         guardModule('users', { staffRead: true }), roleRoutes);

// Données cliniques : les modules voisins n'y accèdent que patient par patient
router.use('/documents',     guardModule('patients', {
  settingsKey: 'dpe',
  readAlso:  ['consultations','laboratoire','imagerie','hospitalisation'],
  readAlsoWhen: patientScoped,
  writeAlso: ['consultations','laboratoire','imagerie','hospitalisation','urgences'],
}), documentRoutes);

router.use('/consultations', guardModule('consultations', {
  settingsKey: 'consultations',
  readAlso: ['agenda','facturation','soins','hospitalisation'],
  readAlsoWhen: patientScoped,
}), consultationRoutes);

router.use('/emergencies',   guardModule('urgences', {
  settingsKey: 'urgences',
  readAlso: ['soins','hospitalisation','agenda'],
}), emergencyRoutes);

router.use('/lab',           guardModule('laboratoire', {
  settingsKey: 'laboratoire',
  readAlso: ['consultations','facturation','soins','hospitalisation'],
  readAlsoWhen: patientScoped,
}), labRoutes);

router.use('/pharmacy',      guardModule('pharmacie', {
  settingsKey: 'pharmacie',
  readAlso: ['consultations','facturation','soins','hospitalisation','approvisionnement'],
  readAlsoWhen: patientScoped,
}), pharmacyRoutes);

router.use('/billing',       guardModule('facturation', {
  settingsKey: 'facturation',
  readAlso:  ['paiements','assurances','comptabilite','analytique'],
  writeAlso: ['paiements','assurances'],
}), billingRoutes);

// Caisse : encaissements, reçus et sessions de caisse.
// La Facturation peut encaisser (writeAlso) et la Comptabilité consulter.
router.use('/payments',      guardModule('paiements', {
  settingsKey: 'paiements',
  readAlso:  ['facturation','comptabilite','analytique'],
  writeAlso: ['facturation'],
}), paymentRoutes);

// Assurances : référentiel des organismes payeurs et bordereaux de tiers payant.
// Lecture ouverte à la Facturation et à la Caisse, qui ont besoin du taux de
// prise en charge et de l'état des créances.
router.use('/insurance',     guardModule('assurances', {
  settingsKey: 'assurances',
  readAlso:  ['facturation','paiements','comptabilite','patients'],
  writeAlso: ['facturation'],
}), insuranceRoutes);

router.use('/notifications', notificationRoutes);  // propres notifications de l'utilisateur
router.use('/analytics',     guardModule('analytique', { settingsKey: 'analytique', readAlso: ['rapports'] }), analyticsRoutes);

// Rapports d'activité : agrégations figées et exportables.
// Lecture large (les données proviennent de tous les modules), archivage
// réservé au module Rapports lui-même.
router.use('/reports',       guardModule('rapports', {
  settingsKey: 'rapports',
  readAlso:  ['analytique','facturation','hospitalisation','paiements','assurances','comptabilite'],
  writeAlso: ['analytique'],
}), reportRoutes);
router.use('/search',        searchRoutes);        // filtre déjà par rôle
router.use('/landing',       landingRoutes);       // vitrine publique
router.use('/testimonials',  testimonialRoutes);
router.use('/blog',          blogRoutes);
router.use('/audit',         guardModule('settings'), auditRoutes);

router.use('/planning',      guardModule('planning', { settingsKey: 'planning', readAlso: ['conges','personnel'] }), planningRoutes);

// Bureau des entrées : dossiers d'admission, formalités et acomptes.
// Lit les patients et la couverture, écrit l'hospitalisation à l'entrée.
router.use('/admissions-desk', guardModule('admissions', {
  settingsKey: 'admissions',
  readAlso:  ['hospitalisation','patients','urgences','paiements'],
  writeAlso: ['hospitalisation'],
}), admissionDeskRoutes);

router.use('/admissions',    guardModule('hospitalisation', {
  settingsKey: 'hospitalisation',
  readAlso:  ['soins','urgences','facturation'],
  writeAlso: ['urgences'],                    // orientation depuis les urgences
}), admissionRoutes);

router.use('/rooms',         guardModule('hospitalisation', {
  settingsKey: 'hospitalisation',
  readAlso: ['soins','urgences','maternite'],
}), roomRoutes);

router.use('/suppliers',       guardModule('approvisionnement', { settingsKey: 'approvisionnement' }), supplierRoutes);
router.use('/supply',          guardModule('approvisionnement', { settingsKey: 'approvisionnement' }), supplyRoutes);
router.use('/purchase-orders', guardModule('approvisionnement', { settingsKey: 'approvisionnement', readAlso: ['pharmacie'] }), purchaseOrderRoutes);

router.use('/nursing',       guardModule('soins', {
  settingsKey: 'soinsInfirmiers',
  readAlso: ['hospitalisation','consultations'],
}), nursingRoutes);

router.use('/leaves',        guardModule('conges', {
  settingsKey: 'conges',
  readAlso: ['planning','personnel'],
  skip: req => req.path === '/balance' || req.path === '/mine',  // demandes personnelles
}), leaveRoutes);

router.use('/imaging',       guardModule('imagerie', {
  settingsKey: 'imagerie',
  readAlso: ['consultations','facturation','hospitalisation'],
  readAlsoWhen: patientScoped,
}), imagingRoutes);

router.use('/quality',       guardModule('qualite',      { settingsKey: 'qualite'      }), incidentRoutes);
router.use('/morgue',        guardModule('morgue',       { settingsKey: 'morgue'       }), morgueRoutes);
router.use('/equipment',     guardModule('equipements',  { settingsKey: 'equipements', readAlso: ['bloc','imagerie','laboratoire'] }), equipmentRoutes);
router.use('/bloc',          guardModule('bloc',         { settingsKey: 'bloc',        readAlso: ['hospitalisation'] }), blocRoutes);
router.use('/maternite',     guardModule('maternite',    { settingsKey: 'maternite',   readAlso: ['hospitalisation','soins'] }), materniteRoutes);
router.use('/accounting',    guardModule('comptabilite', { settingsKey: 'comptabilite' }), accountingRoutes);
router.use('/transport',     guardModule('transport',    { settingsKey: 'transport',   readAlso: ['urgences','hospitalisation'] }), transportRoutes);
router.use('/messages',      guardModule('messagerie',   { settingsKey: 'messagerie'   }), messagingRoutes);

export default router;
