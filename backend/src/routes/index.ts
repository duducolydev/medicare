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

const router = Router();

router.use('/auth',          authRoutes);
router.use('/patients',      patientRoutes);
router.use('/doctors',       doctorRoutes);
router.use('/staff',         staffRoutes);
router.use('/appointments',  appointmentRoutes);
router.use('/departments',   departmentRoutes);
router.use('/settings',      settingsRoutes);
router.use('/roles',         roleRoutes);
router.use('/documents',     documentRoutes);
router.use('/consultations', consultationRoutes);
router.use('/emergencies',   emergencyRoutes);
router.use('/lab',           labRoutes);
router.use('/pharmacy',      pharmacyRoutes);
router.use('/billing',       billingRoutes);

export default router;
