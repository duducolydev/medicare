import { Router } from 'express';
import {
  getAppointments, getAppointmentById, createAppointment,
  updateAppointment, updateAppointmentStatus, cancelAppointment,
  getTodayStats, getWeeklyStats, getAppointmentEvents, sendTeleconsultLinkEmail,
  getJitsiToken, getPatientJitsiToken,
} from '../controllers/appointment.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';

const router = Router();
router.use(authenticate);
router.get('/stats/today',   authorize('admin', 'doctor', 'staff'), getTodayStats);
router.get('/stats/weekly',  authorize('admin', 'doctor', 'staff'), getWeeklyStats);
router.get('/events',        getAppointmentEvents);   // SSE — doit précéder /:id
router.get('/',              getAppointments);
router.get('/:id',           getAppointmentById);
router.post('/',             createAppointment);
router.get  ('/:id/jitsi-token',         authorize('admin', 'doctor', 'staff'), getJitsiToken);
router.get  ('/:id/patient-jitsi-token', getPatientJitsiToken);
router.post ('/:id/send-teleconsult', authorize('admin', 'staff', 'doctor'), sendTeleconsultLinkEmail);
router.patch('/:id/status',  authorize('admin', 'staff', 'doctor'), updateAppointmentStatus);
router.patch('/:id',         authorize('admin', 'staff'), updateAppointment);
router.patch('/:id/cancel',  cancelAppointment);
export default router;
