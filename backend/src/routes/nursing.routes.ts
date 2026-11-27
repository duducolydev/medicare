import { Router } from 'express';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import {
  getNursingStats, getActiveAdmissionsForNursing,
  getVitalSigns, createVitalSign,
  getCareTasks, createCareTask, updateCareTask, deleteCareTask,
  getTransmissions, createTransmission, deleteTransmission,
} from '../controllers/nursing.controller';

import { validate } from '../middlewares/validate.middleware';
import {
  createVitalSignSchema, createCareTaskSchema, updateCareTaskSchema,
  createTransmissionSchema, admissionIdParam,
} from '../validators/care.validators';

const router = Router();
router.use(authenticate);

router.get('/stats',      authorize('admin', 'doctor', 'staff'), getNursingStats);
router.get('/admissions', authorize('admin', 'doctor', 'staff'), getActiveAdmissionsForNursing);

router.get('/admissions/:admissionId/vitals',  authorize('admin', 'doctor', 'staff'), getVitalSigns);
router.post('/admissions/:admissionId/vitals', authorize('admin', 'staff', 'doctor'),
  validate({ params: admissionIdParam, body: createVitalSignSchema }), createVitalSign);

router.get('/tasks',                          authorize('admin', 'doctor', 'staff'), getCareTasks);
router.get('/admissions/:admissionId/tasks',  authorize('admin', 'doctor', 'staff'), getCareTasks);
router.post('/admissions/:admissionId/tasks', authorize('admin', 'staff', 'doctor'),
  validate({ params: admissionIdParam, body: createCareTaskSchema }), createCareTask);
router.patch('/tasks/:id',                    authorize('admin', 'staff', 'doctor'), validate({ body: updateCareTaskSchema }), updateCareTask);
router.delete('/tasks/:id',                   authorize('admin', 'staff'),           deleteCareTask);

router.get('/transmissions',        authorize('admin', 'doctor', 'staff'), getTransmissions);
router.post('/transmissions',       authorize('admin', 'staff', 'doctor'), validate({ body: createTransmissionSchema }), createTransmission);
router.delete('/transmissions/:id', authorize('admin', 'staff'),           deleteTransmission);

export default router;
