import { Router } from 'express';
import {
  getAllPatients, getPatientById, createPatient,
  updatePatient, deletePatient, reactivatePatient,
  getMyProfile, updateMyPersonalInfo, uploadMyAvatar,
  uploadPatientAvatar, resendWelcomeEmail,
  getPatientEmergencies,
} from '../controllers/patient.controller';
import {
  getPatientRecords, getRecord, createRecord,
  updateRecord, deleteRecord,
} from '../controllers/medicalRecord.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';

const router = Router();
router.use(authenticate);

// ── Routes patient connecté ───────────────────────────────────────────────────
router.get ('/me',        getMyProfile);
router.patch('/me',       updateMyPersonalInfo);
router.post ('/me/avatar', uploadAvatar, uploadMyAvatar);

// ── Routes admin / staff ──────────────────────────────────────────────────────
router.get ('/',    authorize('admin', 'doctor', 'staff'), getAllPatients);
router.post('/',    authorize('admin', 'staff'),           createPatient);

// ── Dossiers médicaux (nested sous /patients/:patientId/records) ──────────────
router.get ('/:patientId/records',             authorize('admin', 'doctor', 'staff', 'patient'), getPatientRecords);
router.post('/:patientId/records',             authorize('admin', 'doctor'),                     createRecord);
router.get ('/:patientId/records/:recordId',   authorize('admin', 'doctor', 'staff', 'patient'), getRecord);
router.patch('/:patientId/records/:recordId',  authorize('admin', 'doctor'),                     updateRecord);
router.delete('/:patientId/records/:recordId', authorize('admin'),                               deleteRecord);

// ── Routes CRUD patient (par ID) ——————————————————————————————————————————————
router.get   ('/:id', authorize('admin', 'doctor', 'staff'), getPatientById);
router.patch ('/:id', authorize('admin', 'staff', 'doctor'), updatePatient);
router.delete('/:id', authorize('admin'),                    deletePatient);
router.patch ('/:id/reactivate',   authorize('admin'),       reactivatePatient);
router.post  ('/:id/avatar',       authorize('admin', 'staff'), uploadAvatar, uploadPatientAvatar);
router.post  ('/:id/resend-email',  authorize('admin'),                        resendWelcomeEmail);
router.get   ('/:id/emergencies',   authorize('admin', 'doctor', 'staff'),     getPatientEmergencies);

export default router;
