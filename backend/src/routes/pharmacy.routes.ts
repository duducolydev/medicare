import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getDrugs, createDrug, updateDrug, deleteDrug, permanentDeleteDrug,
  getStock, getBatchesForDrug, addStock, updateBatch,
  getDispensings, createDispensing, getDispensingById, cancelDispensing,
  getPatientDispensings,
  getMovements,
  getAlerts,
} from '../controllers/pharmacy.controller';

const router = Router();
router.use(authenticate);

// Catalogue médicaments
router.get('/drugs',        authorize('admin','doctor','staff','patient'), getDrugs);
router.post('/drugs',       authorize('admin'),                            createDrug);
router.patch('/drugs/:id',  authorize('admin'),                            updateDrug);
router.delete('/drugs/:id',           authorize('admin'), deleteDrug);
router.delete('/drugs/:id/permanent', authorize('admin'), permanentDeleteDrug);

// Stock
router.get('/stock',                    authorize('admin','doctor','staff'),         getStock);
router.get('/stock/:drugId/batches',    authorize('admin','staff'),                  getBatchesForDrug);
router.post('/stock',                   authorize('admin','staff'),                  addStock);
router.patch('/stock/batches/:id',      authorize('admin'),                          updateBatch);

// Dispensations
router.get('/dispensings',       authorize('admin','doctor','staff'),        getDispensings);
router.post('/dispensings',      authorize('admin','staff'),                  createDispensing);
router.get('/dispensings/:id',   authorize('admin','doctor','staff'),        getDispensingById);
router.delete('/dispensings/:id',authorize('admin'),                         cancelDispensing);

// Historique patient
router.get('/patient/:patientId', authorize('admin','doctor','staff','patient'), getPatientDispensings);

// Mouvements
router.get('/movements', authorize('admin','staff'), getMovements);

// Alertes
router.get('/alerts', authorize('admin','staff'), getAlerts);

export default router;
