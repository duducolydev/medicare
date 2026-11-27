/**
 * Script de seed — MediCare
 * Usage : npm run seed
 *
 * Insère : 6 depts, 1 admin, 4 médecins, 4 membres du personnel, 8 patients, 5 RDV, 10 urgences,
 *          20 analyses labo, 5 demandes labo,
 *          20 médicaments, 25 lots de stock, 5 dispensations, 6 factures,
 *          12 consultations passées (MedicalRecord), 11 notes médecins (DoctorRating),
 *          8 articles de blog (7 publiés, 1 brouillon),
 *          4 fournisseurs, 10 articles de stock général, 4 commandes d'achat,
 *          ~60 gardes de planning (2 semaines : courante + suivante),
 *          10 relevés de constantes, 13 soins/tâches, 5 transmissions,
 *          6 demandes de congés
 */

import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { User }        from './models/user.model';
import { Patient }     from './models/patient.model';
import { Doctor }      from './models/doctor.model';
import { Department }  from './models/department.model';
import { Appointment } from './models/appointment.model';
import { Settings }    from './models/settings.model';
import { Role, DEFAULT_ROLES } from './models/role.model';
import { Emergency }   from './models/emergency.model';
import { LabTest }       from './models/lab-test.model';
import { LabRequest }    from './models/lab-request.model';
import { Drug }          from './models/drug.model';
import { StockBatch }    from './models/stock-batch.model';
import { Dispensing }    from './models/dispensing.model';
import { StockMovement } from './models/stock-movement.model';
import { Invoice }       from './models/invoice.model';
import { Payment }       from './models/payment.model';
import { CashSession }   from './models/cash-session.model';
import { Insurer }       from './models/insurer.model';
import { Claim }         from './models/claim.model';
import { AdmissionRequest } from './models/admission-request.model';
import { Report }        from './models/report.model';
import { generateReport } from './services/report.service';
import { MedicalRecord } from './models/medical-record.model';
import { DoctorRating }  from './models/doctor-rating.model';
import { BlogPost }      from './models/blog-post.model';
import { Shift }         from './models/shift.model';
import { Admission }     from './models/admission.model';
import { Room }          from './models/room.model';
import { Supplier }      from './models/supplier.model';
import { SupplyItem }    from './models/supply-item.model';
import { SupplyMovement } from './models/supply-movement.model';
import { PurchaseOrder } from './models/purchase-order.model';
import { VitalSign }     from './models/vital-sign.model';
import { CareTask }      from './models/care-task.model';
import { Transmission }  from './models/transmission.model';
import { LeaveRequest }  from './models/leave-request.model';
import { ImagingExamType } from './models/imaging-exam-type.model';
import { ImagingRequest }  from './models/imaging-request.model';
import { Incident }        from './models/incident.model';
import { MorgueBody }        from './models/morgue.model';
import { Equipment }         from './models/equipment.model';
import { BlocIntervention }  from './models/bloc.model';
import { OperatingRoom }     from './models/operatingRoom.model';
import { Pregnancy }              from './models/pregnancy.model';
import { Delivery }               from './models/delivery.model';
import { AccountingTransaction }  from './models/accountingTransaction.model';
import { Vehicle }                from './models/vehicle.model';
import { TransportRequest }       from './models/transportRequest.model';
import { Conversation }           from './models/conversation.model';
import { Message }                from './models/message.model';

const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medicare';

// ─── Données de référence ────────────────────────────────────────────────────

const DEPARTMENTS_DATA = [
  { name: 'Cardiologie',       code: 'cardio',   icon: 'department-cardio',    description: 'Maladies cardiovasculaires',      capacity: 15 },
  { name: 'Pédiatrie',         code: 'pediatric',icon: 'department-pediatric', description: "Santé de l'enfant",               capacity: 12 },
  { name: 'Gynécologie',       code: 'gyno',     icon: 'department-gyno',      description: 'Santé de la femme',               capacity: 10 },
  { name: 'Médecine générale', code: 'general',  icon: 'department-general',   description: 'Médecine de premier recours',     capacity: 24 },
  { name: 'Neurologie',        code: 'neuro',    icon: 'department-neuro',     description: 'Maladies du système nerveux',     capacity: 8  },
  { name: 'Orthopédie',        code: 'ortho',    icon: 'department-ortho',     description: 'Appareil locomoteur et fractures', capacity: 10 },
];

const DOCTORS_DATA = [
  { firstName: 'Aïssatou', lastName: 'Diallo', email: 'a.diallo@medicare.sn', specialty: 'Cardiologue',       deptCode: 'cardio',   exp: 15, fee: 25000 },
  { firstName: 'Moussa',   lastName: 'Sow',    email: 'm.sow@medicare.sn',    specialty: 'Pédiatre',          deptCode: 'pediatric',exp: 12, fee: 20000 },
  { firstName: 'Fatou',    lastName: 'Ndiaye', email: 'f.ndiaye@medicare.sn', specialty: 'Gynécologue',       deptCode: 'gyno',     exp: 18, fee: 22000 },
  { firstName: 'Ibrahim',  lastName: 'Touré',  email: 'i.toure@medicare.sn',  specialty: 'Médecin généraliste',deptCode: 'general', exp: 9,  fee: 15000 },
];

const PATIENTS_DATA = [
  { firstName: 'Awa',      lastName: 'Sarr',    email: 'awa.sarr@email.sn',      phone: '+221774582218', dob: '1992-03-14', gender: 'F' as const, blood: 'O+'  as const, allergies: ['Pénicilline', 'Arachides'], conditions: ['Hypertension légère'],          insurance: { provider: 'IPM Sonatel', memberId: 'IPM-2024-0012',   coverage: 80 }, vip: true  },
  { firstName: 'Cheikh',   lastName: 'Ndiaye',  email: 'c.ndiaye@email.sn',      phone: '+221773201540', dob: '1974-07-22', gender: 'M' as const, blood: 'A+'  as const, allergies: [],                             conditions: ['Diabète type 2'],              insurance: { provider: 'NSIA',        memberId: 'NSIA-2023-0445',  coverage: 70 }, vip: false },
  { firstName: 'Bineta',   lastName: 'Fall',    email: 'bineta.fall@email.sn',   phone: '+221706543210', dob: '1998-11-05', gender: 'F' as const, blood: 'B+'  as const, allergies: ['Aspirine'],                   conditions: [],                              insurance: { provider: '',            memberId: '',                coverage: 0  }, vip: false },
  { firstName: 'Ibrahima', lastName: 'Baldé',   email: 'i.balde@email.sn',       phone: '+221781234567', dob: '1981-05-10', gender: 'M' as const, blood: 'B+'  as const, allergies: ['Sulfamides'],                 conditions: ['Diabète type 2', 'Obésité'],   insurance: { provider: 'IPRES',       memberId: 'IPRES-2024-1203', coverage: 75 }, vip: false },
  { firstName: 'Mariama',  lastName: 'Cissé',   email: 'm.cisse@email.sn',       phone: '+221770987654', dob: '1998-09-22', gender: 'F' as const, blood: 'A-'  as const, allergies: [],                             conditions: ['Asthme'],                      insurance: { provider: 'Allianz',     memberId: 'ALZ-2025-0089',   coverage: 60 }, vip: false },
  { firstName: 'Oumar',    lastName: 'Diop',    email: 'o.diop@email.sn',        phone: '+221776543211', dob: '1965-04-18', gender: 'M' as const, blood: 'O+'  as const, allergies: [],                             conditions: ['HTA', 'Insuffisance rénale'],  insurance: { provider: 'NSIA',        memberId: 'NSIA-2024-0721',  coverage: 65 }, vip: false },
  { firstName: 'Rokhaya',  lastName: 'Mbaye',   email: 'r.mbaye@email.sn',       phone: '+221701234568', dob: '1995-08-30', gender: 'F' as const, blood: 'AB+' as const, allergies: ['Latex'],                      conditions: [],                              insurance: { provider: 'IPM Sonatel', memberId: 'IPM-2025-0334',   coverage: 80 }, vip: false },
  { firstName: 'Babacar',  lastName: 'Guèye',   email: 'b.gueye@email.sn',       phone: '+221785678901', dob: '2003-12-01', gender: 'M' as const, blood: 'B-'  as const, allergies: [],                             conditions: [],                              insurance: { provider: '',            memberId: '',                coverage: 0  }, vip: false },
];

// ─── Seed ────────────────────────────────────────────────────────────────────

async function seed() {
  await mongoose.connect(URI);
  console.log('✅ Connecté à MongoDB');

  // Nettoyage optionnel (commenter si tu veux préserver les données)
  await Promise.all([
    User.deleteMany({}),
    Patient.deleteMany({}),
    Doctor.deleteMany({}),
    Department.deleteMany({}),
    Appointment.deleteMany({}),
    Settings.deleteMany({}),
    Role.deleteMany({}),
    Emergency.deleteMany({}),
    LabTest.deleteMany({}),
    LabRequest.deleteMany({}),
    Drug.deleteMany({}),
    StockBatch.deleteMany({}),
    Dispensing.deleteMany({}),
    StockMovement.deleteMany({}),
    Invoice.deleteMany({}),
    Payment.deleteMany({}),
    CashSession.deleteMany({}),
    Insurer.deleteMany({}),
    Claim.deleteMany({}),
    AdmissionRequest.deleteMany({}),
    Report.deleteMany({}),
    MedicalRecord.deleteMany({}),
    DoctorRating.deleteMany({}),
    BlogPost.deleteMany({}),
    Shift.deleteMany({}),
    Admission.deleteMany({}),
    Room.deleteMany({}),
    Supplier.deleteMany({}),
    SupplyItem.deleteMany({}),
    SupplyMovement.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    VitalSign.deleteMany({}),
    CareTask.deleteMany({}),
    Transmission.deleteMany({}),
    LeaveRequest.deleteMany({}),
    ImagingExamType.deleteMany({}),
    ImagingRequest.deleteMany({}),
    Incident.deleteMany({}),
    MorgueBody.deleteMany({}),
    Equipment.deleteMany({}),
    BlocIntervention.deleteMany({}),
    OperatingRoom.deleteMany({}),
    Pregnancy.deleteMany({}),
    Delivery.deleteMany({}),
    AccountingTransaction.deleteMany({}),
    Vehicle.deleteMany({}),
    TransportRequest.deleteMany({}),
    Conversation.deleteMany({}),
    Message.deleteMany({}),
  ]);
  console.log('🗑️  Collections nettoyées');

  // 0. Settings par défaut
  await Settings.create({
    structureName: 'Clinique Pasteur',
    structureType: 'clinique',
    slogan: 'Votre santé, notre priorité',
    registrationNumber: 'MS-SN-2019-0042',
    primaryColor: '#1E40AF',
    accentColor: '#0D9488',
    address: { street: 'Avenue Léopold Sédar Senghor', city: 'Dakar', region: 'Dakar', country: 'Sénégal' },
    phones: ['+221 33 822 14 00', '+221 77 100 20 30'],
    email: 'contact@medicare.sn',
    website: 'https://medicare.sn',
    language: 'fr',
    currency: 'XOF',
    timezone: 'Africa/Dakar',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '24h',
    modules: {
      dpe: true, admissions: true, hospitalisation: true, urgences: true,
      agenda: true, consultations: true, teleconsultation: true, bloc: true,
      maternite: true, laboratoire: true, imagerie: true, pharmacie: true,
      soinsInfirmiers: true, facturation: true, paiements: true, assurances: true,
      comptabilite: true, approvisionnement: true, personnel: true,
      planning: true, conges: true, analytique: true, rapports: true,
      qualite: true, notifications: true, messagerie: true, portailPatient: true,
      equipements: true, transport: true, morgue: true,
    },
    isConfigured: true,
  });
  console.log('⚙️  Paramètres créés');

  // 0b. Rôles par défaut
  const roles = await Role.insertMany(DEFAULT_ROLES);
  const roleMap = Object.fromEntries(roles.map(r => [(r as any).code as string, r._id]));
  console.log(`🔑 ${roles.length} rôles créés`);

  // 1. Départements
  const depts = await Department.insertMany(DEPARTMENTS_DATA);
  const deptMap = Object.fromEntries(depts.map(d => [d.code, d._id]));
  console.log(`📁 ${depts.length} départements créés`);

  // 2. Admin
  const admin = await User.create({
    firstName: 'Admin', lastName: 'MediCare',
    email: 'admin@medicare.sn', password: 'Admin@2026!',
    role: 'admin', phone: '+221338221400',
    roleRef: roleMap['admin'],
  });
  console.log(`👤 Admin créé : admin@medicare.sn / Admin@2026!`);

  // 3. Médecins
  const doctors: { user: InstanceType<typeof User>; doctor: InstanceType<typeof Doctor> }[] = [];
  for (const d of DOCTORS_DATA) {
    const user = await User.create({
      firstName: d.firstName, lastName: d.lastName,
      email: d.email, password: 'Doctor@2026!', role: 'doctor',
      roleRef: roleMap['doctor'],
    });
    const doctor = await Doctor.create({
      user: user._id,
      department: deptMap[d.deptCode],
      specialty: d.specialty,
      experience: d.exp,
      consultationFee: d.fee,
      teleconsultationFee: Math.round(d.fee * 0.8),
      licenseNumber: `SN-MED-${String(Math.floor(Math.random() * 90000) + 10000)}`,
      rating: parseFloat((4.7 + Math.random() * 0.3).toFixed(1)),
      ratingCount: Math.floor(50 + Math.random() * 200),
      isAvailableNow: Math.random() > 0.3,
      availability: [
        { day: 'monday',    startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
        { day: 'tuesday',   startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
        { day: 'wednesday', startTime: '08:00', endTime: '13:00', slotDuration: 30, isAvailable: true },
        { day: 'thursday',  startTime: '08:00', endTime: '17:00', slotDuration: 30, isAvailable: true },
        { day: 'friday',    startTime: '08:00', endTime: '16:00', slotDuration: 30, isAvailable: true },
      ],
    });
    doctors.push({ user, doctor });
  }
  console.log(`👨‍⚕️  ${doctors.length} médecins créés (mot de passe : Doctor@2026!)`);

  // 4. Patients
  const patients = [];
  for (const p of PATIENTS_DATA) {
    const user = await User.create({
      firstName: p.firstName, lastName: p.lastName,
      email: p.email, password: 'Patient@2026!', role: 'patient', phone: p.phone,
    });
    const patient = await Patient.create({
      user: user._id,
      dateOfBirth: new Date(p.dob),
      gender: p.gender,
      bloodGroup: p.blood,
      allergies: p.allergies,
      chronicConditions: p.conditions ?? [],
      insurance: p.insurance,
      address: { city: 'Dakar', country: 'Sénégal' },
      emergencyContact: { name: 'Contact urgence', phone: '+221771234567', relationship: 'Famille' },
      isVip: p.vip,
    });
    patients.push({ user, patient });
  }
  console.log(`🧑‍🤝‍🧑 ${patients.length} patients créés (mot de passe : Patient@2026!)`);

  // 4b. Affectation des médecins traitants
  // Index : doctors[0]=Cardio, [1]=Pédiatre, [2]=Gynéco, [3]=Généraliste
  const doctorAssignments: [number, number[]][] = [
    [0, [0, 3]],  // Awa Sarr       → Cardio + Généraliste (HTA)
    [1, [3]],     // Cheikh Ndiaye  → Généraliste (Diabète)
    [2, [2]],     // Bineta Fall    → Gynécologue
    [3, [0, 3]],  // Ibrahima Baldé → Cardio + Généraliste (Diabète + Obésité)
    [4, [1, 3]],  // Mariama Cissé  → Pédiatre + Généraliste (Asthme)
    [5, [0, 3]],  // Oumar Diop     → Cardio + Généraliste (HTA + Insuffisance rénale)
    [6, [2, 3]],  // Rokhaya Mbaye  → Gynéco + Généraliste
    [7, [1, 3]],  // Babacar Guèye  → Pédiatre + Généraliste (jeune patient)
  ];
  for (const [pi, dis] of doctorAssignments) {
    await Patient.findByIdAndUpdate(
      patients[pi].patient._id,
      { doctors: dis.map(di => doctors[di].doctor._id) }
    );
  }
  console.log('🔗 Médecins traitants affectés aux patients');

  // 5. RDV de démo (aujourd'hui + demain)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const rdvData = [
    { pi: 0, di: 0, h: '09:00', h2: '09:30', type: 'in-person'       as const, status: 'confirmed' as const, motif: 'Bilan cardio annuel',          fee: 25000 },
    { pi: 1, di: 3, h: '10:00', h2: '10:30', type: 'teleconsultation' as const, status: 'confirmed' as const, motif: 'Suivi diabète',                 fee: 12000 },
    { pi: 2, di: 1, h: '11:00', h2: '11:30', type: 'in-person'       as const, status: 'pending'   as const, motif: 'Consultation pédiatrique',      fee: 20000 },
    { pi: 0, di: 2, h: '14:00', h2: '14:30', type: 'in-person'       as const, status: 'confirmed' as const, motif: 'Suivi grossesse',                fee: 22000 },
    { pi: 1, di: 3, h: '15:30', h2: '16:00', type: 'in-person'       as const, status: 'pending'   as const, motif: 'Consultation médecine générale', fee: 15000 },
  ];

  for (let i = 0; i < rdvData.length; i++) {
    const r = rdvData[i];
    const date = new Date(today);
    date.setDate(date.getDate() + (i < 3 ? 0 : 1));
    await Appointment.create({
      patient:    patients[r.pi].patient._id,
      doctor:     doctors[r.di].doctor._id,
      department: (doctors[r.di].doctor as typeof doctors[0]['doctor'] & { department: mongoose.Types.ObjectId }).department,
      date, startTime: r.h, endTime: r.h2,
      type: r.type, status: r.status, motif: r.motif,
      fee: r.fee, paymentStatus: r.status === 'confirmed' ? 'paid' : 'pending',
      paymentMethod: 'orange-money',
    });
  }
  console.log(`📅 ${rdvData.length} rendez-vous de démo créés`);

  // 6. Urgences ──────────────────────────────────────────────────────────────
  // doctors: [0]=Cardio(Diallo), [1]=Pédiatre(Sow), [2]=Gynéco(Ndiaye), [3]=Généraliste(Touré)
  // depts  : cardio, pediatric, gyno, general, neuro, ortho
  // patients: [0]=Awa Sarr, [1]=Cheikh Ndiaye, [2]=Bineta Fall, [3]=Ibrahima Baldé,
  //           [4]=Mariama Cissé, [5]=Oumar Diop, [6]=Rokhaya Mbaye, [7]=Babacar Guèye

  const now  = new Date();
  const minsAgo = (n: number) => new Date(now.getTime() - n * 60_000);

  // ── EN ATTENTE (waiting) — aucun médecin encore ────────────────────────────

  // N1 — douleur thoracique, patient anonyme, arrivé il y a 5 min
  await Emergency.create({
    patientName: 'Amadou Fall', patientAge: 52, patientGender: 'M',
    triageLevel: 1, status: 'waiting',
    motif: 'Douleur thoracique irradiante bras gauche, sueurs froides',
    arrivalTime: minsAgo(5),
    vitals: { bloodPressure: '160/100', heartRate: 112, temperature: 37.2, oxygenSaturation: 94 },
    notes: 'Antécédents HTA, fumeur 30 paquets-an. ECG demandé en urgence.',
    createdBy: admin._id,
  });

  // N2 — traumatisme crânien, patient anonyme, arrivé il y a 18 min
  await Emergency.create({
    patientName: 'Inconnu(e)', patientAge: 30, patientGender: 'M',
    triageLevel: 2, status: 'waiting',
    motif: 'Traumatisme crânien suite accident de moto, perte de connaissance brève',
    arrivalTime: minsAgo(18),
    vitals: { bloodPressure: '145/90', heartRate: 98, temperature: 36.8, oxygenSaturation: 97 },
    notes: 'Pas de pièce d\'identité. GCS 14/15. Scanner cérébral demandé.',
    createdBy: admin._id,
  });

  // N3 — crise d'asthme, Mariama Cissé (patiente connue), arrivée il y a 25 min
  await Emergency.create({
    patientName: 'Mariama Cissé', patientAge: 27, patientGender: 'F',
    triageLevel: 3, status: 'waiting',
    motif: 'Crise d\'asthme sévère, dyspnée au repos, sibilants diffus',
    arrivalTime: minsAgo(25),
    vitals: { bloodPressure: '130/82', heartRate: 120, temperature: 37.0, oxygenSaturation: 91 },
    linkedPatient: patients[4].patient._id,
    notes: 'Connue asthmatique, traitement de fond Seretide 250. Pas pris son traitement depuis 3 jours.',
    createdBy: admin._id,
  });

  // ── EN COURS (in-progress) — médecin assigné ──────────────────────────────

  // N1 — infarctus du myocarde, Oumar Diop → Dr Aïssatou Diallo (Cardio)
  await Emergency.create({
    patientName: 'Oumar Diop', patientAge: 61, patientGender: 'M',
    triageLevel: 1, status: 'in-progress',
    motif: 'Infarctus du myocarde suspecté — sus-décalage ST antérieur étendu',
    arrivalTime: minsAgo(42),
    takenInChargeAt: minsAgo(38),
    vitals: { bloodPressure: '100/65', heartRate: 58, temperature: 36.5, oxygenSaturation: 89 },
    linkedPatient:  patients[5].patient._id,
    assignedDoctor: doctors[0].doctor._id,
    department:     deptMap['cardio'],
    notes: 'Oxygène 10 L/min, double antiagrégation initiée. Transfert coronarographie en attente.',
    createdBy: admin._id,
  });

  // N2 — fracture ouverte radius, Ibrahima Baldé → Dr Ibrahim Touré (Généraliste, attente ortho)
  await Emergency.create({
    patientName: 'Ibrahima Baldé', patientAge: 44, patientGender: 'M',
    triageLevel: 2, status: 'in-progress',
    motif: 'Fracture ouverte du radius distal droit suite chute de hauteur',
    arrivalTime: minsAgo(55),
    takenInChargeAt: minsAgo(50),
    vitals: { bloodPressure: '138/88', heartRate: 105, temperature: 37.4, oxygenSaturation: 98 },
    linkedPatient:  patients[3].patient._id,
    assignedDoctor: doctors[3].doctor._id,
    department:     deptMap['general'],
    notes: 'Plaie nettoyée, attelle posée. Antibioprophylaxie amoxicilline débutée. Chirurgien orthopédique appelé.',
    createdBy: admin._id,
  });

  // N3 — poussée hypertensive, Awa Sarr → Dr Aïssatou Diallo (Cardio)
  await Emergency.create({
    patientName: 'Awa Sarr', patientAge: 33, patientGender: 'F',
    triageLevel: 3, status: 'in-progress',
    motif: 'Poussée hypertensive 190/120, céphalées intenses, phosphènes',
    arrivalTime: minsAgo(70),
    takenInChargeAt: minsAgo(63),
    vitals: { bloodPressure: '190/122', heartRate: 88, temperature: 36.7, oxygenSaturation: 98 },
    linkedPatient:  patients[0].patient._id,
    assignedDoctor: doctors[0].doctor._id,
    department:     deptMap['cardio'],
    notes: 'Amlodipine 10 mg donné. Nicardipine IV en cours. Fond d\'œil normal. Surveillance toutes les 15 min.',
    createdBy: admin._id,
  });

  // N4 — douleurs abdominales, Babacar Guèye (21 ans) → Dr Moussa Sow (Pédiatre)
  await Emergency.create({
    patientName: 'Babacar Guèye', patientAge: 22, patientGender: 'M',
    triageLevel: 4, status: 'in-progress',
    motif: 'Douleurs abdominales péri-ombilicales migratrices fosse iliaque droite, fièvre',
    arrivalTime: minsAgo(90),
    takenInChargeAt: minsAgo(85),
    vitals: { bloodPressure: '122/78', heartRate: 96, temperature: 38.6, oxygenSaturation: 99 },
    linkedPatient:  patients[7].patient._id,
    assignedDoctor: doctors[1].doctor._id,
    department:     deptMap['pediatric'],
    notes: 'NFS + CRP demandés. Score d\'Alvarado 7/10. Chirurgien de garde prévenu pour appendicite probable.',
    createdBy: admin._id,
  });

  // ── ORIENTÉS / SORTIS (discharged) ────────────────────────────────────────

  // Cheikh Ndiaye — hypoglycémie sévère → sorti à domicile après resucrage
  await Emergency.create({
    patientName: 'Cheikh Ndiaye', patientAge: 51, patientGender: 'M',
    triageLevel: 2, status: 'discharged',
    motif: 'Hypoglycémie sévère (0,32 g/L), confusion, sueurs, tremblement',
    arrivalTime: minsAgo(240),
    takenInChargeAt: minsAgo(235),
    dischargedAt: minsAgo(150),
    vitals: { bloodPressure: '118/75', heartRate: 102, temperature: 36.4, oxygenSaturation: 99 },
    linkedPatient:  patients[1].patient._id,
    assignedDoctor: doctors[3].doctor._id,
    department:     deptMap['general'],
    orientation: 'sortie',
    diagnosisRetenu: 'Hypoglycémie sévère iatrogène (surdosage Metformine + Glibenclamide)',
    ordonnanceSortie: 'Arrêt temporaire glibenclamide\nGlucose per os à chaque repas pendant 48h\nContrôle glycémie capillaire matin et soir\nConsultation médecin traitant dans 48h',
    notes: 'G30% IV 2 ampoules, récupération complète en 20 min. Éducation patient sur hypoglycémie.',
    createdBy: admin._id,
  });

  // Bineta Fall — douleur abdomino-pelvienne → hospitalisée en gynéco
  await Emergency.create({
    patientName: 'Bineta Fall', patientAge: 28, patientGender: 'F',
    triageLevel: 3, status: 'discharged',
    motif: 'Douleurs abdomino-pelviennes intenses, métrorragies, HCG positif',
    arrivalTime: minsAgo(300),
    takenInChargeAt: minsAgo(293),
    dischargedAt: minsAgo(180),
    vitals: { bloodPressure: '102/68', heartRate: 114, temperature: 37.1, oxygenSaturation: 97 },
    linkedPatient:  patients[2].patient._id,
    assignedDoctor: doctors[2].doctor._id,
    department:     deptMap['gyno'],
    orientation: 'hospitalisation',
    departmentDestination: deptMap['gyno'],
    diagnosisRetenu: 'Grossesse extra-utérine rompue — trompe droite',
    notes: 'Échographie : épanchement intra-péritonéal, masse annexielle droite 4 cm. Bloc opératoire urgent.',
    createdBy: admin._id,
  });

  // Patient anonyme — entorse cheville — sorti à domicile
  await Emergency.create({
    patientName: 'Seydou Kamara', patientAge: 26, patientGender: 'M',
    triageLevel: 4, status: 'discharged',
    motif: 'Entorse cheville droite suite chute en jouant au football, impotence fonctionnelle partielle',
    arrivalTime: minsAgo(360),
    takenInChargeAt: minsAgo(350),
    dischargedAt: minsAgo(290),
    vitals: { heartRate: 72, oxygenSaturation: 99 },
    assignedDoctor: doctors[3].doctor._id,
    department:     deptMap['general'],
    orientation: 'sortie',
    diagnosisRetenu: 'Entorse externe cheville droite grade II (ligament talo-fibulaire antérieur)',
    ordonnanceSortie: 'Ibuprofène 400 mg x3/j pendant 5 jours (avec repas)\nParacétamol 1g si douleur résiduelle\nAttelle de cheville + béquilles 10 jours\nKiné : 5 séances\nRéévaluation si douleur persistante à J7',
    notes: 'Radio cheville : pas de fracture. Ottawa négatif. Bandage strapping posé.',
    createdBy: admin._id,
  });

  console.log('🚑 10 urgences créées (3 en attente, 4 en cours, 3 orientées)');

  // 7. Catalogue d'analyses ──────────────────────────────────────────────────

  const LAB_TESTS_DATA = [
    // ── Hématologie ──
    { name: 'Numération Formule Sanguine', code: 'NFS',     category: 'hematologie',   unit: 'multiple',  price: 5000,  turnaroundHours: 4,  normalRange: { text: 'Hb ♂12-17 / ♀12-16 g/dL, GB 4-10 G/L, Plaq 150-400 G/L' } },
    { name: 'Vitesse de Sédimentation',   code: 'VS',      category: 'hematologie',   unit: 'mm/1h',     price: 2500,  turnaroundHours: 24, normalRange: { text: '♂ <15 mm/h, ♀ <20 mm/h' } },
    { name: 'Temps de Prothrombine + TCA',code: 'TPTCA',   category: 'coagulation',   unit: '%',         price: 4500,  turnaroundHours: 2,  normalRange: { text: 'TP ≥70%, TCA ratio <1.2' } },
    { name: 'Groupage ABO-Rhésus',        code: 'GRPABO',  category: 'hematologie',   unit: '',          price: 3500,  turnaroundHours: 1,  normalRange: { text: 'A, B, AB ou O / Rh+ ou Rh-' } },
    // ── Biochimie ──
    { name: 'Glycémie à jeun',            code: 'GLYC',    category: 'biochimie',     unit: 'g/L',       price: 2500,  turnaroundHours: 2,  normalRange: { min: 0.7, max: 1.1, text: '0.70 - 1.10 g/L' } },
    { name: 'Hémoglobine Glyquée HbA1c',  code: 'HBA1C',   category: 'biochimie',     unit: '%',         price: 8000,  turnaroundHours: 4,  normalRange: { max: 6.5, text: '< 6.5% (diabétique : <7%)' } },
    { name: 'Créatinine + DFG',           code: 'CREAT',   category: 'biochimie',     unit: 'µmol/L',    price: 3500,  turnaroundHours: 2,  normalRange: { text: '♂ 62-106 µmol/L, ♀ 44-80 µmol/L' } },
    { name: 'Urée sanguine',              code: 'UREE',    category: 'biochimie',     unit: 'mmol/L',    price: 2500,  turnaroundHours: 2,  normalRange: { min: 2.5, max: 7.5, text: '2.5 - 7.5 mmol/L' } },
    { name: 'Transaminases ASAT/ALAT',    code: 'TRANS',   category: 'biochimie',     unit: 'U/L',       price: 5000,  turnaroundHours: 2,  normalRange: { text: 'ASAT <40 U/L, ALAT <56 U/L' } },
    { name: 'Lipidogramme complet',       code: 'LIPID',   category: 'biochimie',     unit: 'mmol/L',    price: 8000,  turnaroundHours: 4,  normalRange: { text: 'CT <5.2, LDL <3.4, HDL >1.0, TG <1.7 mmol/L' } },
    { name: 'Protéine C Réactive (CRP)',  code: 'CRP',     category: 'biochimie',     unit: 'mg/L',      price: 3000,  turnaroundHours: 2,  normalRange: { max: 5, text: '< 5 mg/L' } },
    { name: 'Ionogramme sanguin',         code: 'IONO',    category: 'biochimie',     unit: 'mmol/L',    price: 6000,  turnaroundHours: 2,  normalRange: { text: 'Na 136-145, K 3.5-5.1, Cl 98-107, HCO3 22-29 mmol/L' } },
    // ── Microbiologie ──
    { name: 'Examen Cytobact. Urinaire',  code: 'ECBU',    category: 'microbiologie', unit: '',          price: 7500,  turnaroundHours: 48, normalRange: { text: 'Leucocytes <10^4/mL, pas de germe' } },
    { name: 'Hémoculture',               code: 'HEMOC',   category: 'microbiologie', unit: '',          price: 12000, turnaroundHours: 72, normalRange: { text: 'Stérile (absence de bactérie)' } },
    { name: 'Coproculture',              code: 'COPRO',   category: 'microbiologie', unit: '',          price: 8500,  turnaroundHours: 48, normalRange: { text: 'Flore normale, sans pathogène' } },
    { name: 'Test Rapide Paludisme',     code: 'TDRPALU', category: 'parasitologie', unit: '',          price: 3000,  turnaroundHours: 1,  normalRange: { text: 'Négatif' } },
    // ── Immunologie/Sérologie ──
    { name: 'Sérologie VIH 1+2',         code: 'VIH',     category: 'immunologie',   unit: '',          price: 5000,  turnaroundHours: 2,  normalRange: { text: 'Négatif' } },
    { name: 'TPHA-VDRL (Syphilis)',       code: 'TPHA',    category: 'immunologie',   unit: '',          price: 5000,  turnaroundHours: 2,  normalRange: { text: 'TPHA négatif, VDRL <1/8' } },
    // ── Hormonologie ──
    { name: 'Thyréostimuline (TSH)',      code: 'TSH',     category: 'hormonologie',  unit: 'mUI/L',     price: 10000, turnaroundHours: 4,  normalRange: { min: 0.4, max: 4.0, text: '0.4 - 4.0 mUI/L' } },
    { name: 'Test de grossesse βHCG',     code: 'BHCG',    category: 'hormonologie',  unit: 'mUI/mL',    price: 4000,  turnaroundHours: 2,  normalRange: { text: 'Non enceinte : <5 mUI/mL' } },
  ];

  const labTests = await LabTest.insertMany(LAB_TESTS_DATA);
  const testMap  = Object.fromEntries(labTests.map(t => [t.code, t._id]));
  console.log(`🧪 ${labTests.length} analyses labo créées`);

  // 8. Demandes labo de démo ─────────────────────────────────────────────────
  // doctors: [0]=Cardio(Diallo), [1]=Pédiatre(Sow), [2]=Gynéco(Ndiaye), [3]=Généraliste(Touré)
  // patients:[0]=Awa Sarr, [1]=Cheikh Ndiaye, [5]=Oumar Diop, [4]=Mariama Cissé, [7]=Babacar Guèye

  // REQ-2026-0001 : Babacar Guèye — NFS + CRP — urgent — in-progress
  await LabRequest.create({
    requestNumber: 'REQ-2026-0001',
    patient:     patients[7].patient._id,
    doctor:      doctors[1].doctor._id,
    urgency:     'urgent',
    status:      'in-progress',
    clinicalInfo:'Douleurs abdominales FID, fièvre 38.6°C, Score Alvarado 7/10. Suspicion appendicite.',
    tests: [
      {
        test: testMap['NFS'], status: 'completed',
        result: { value: '14.2 g/dL — GB 14.8 G/L — Plaq 312 G/L', numericValue: 14.8, isAbnormal: true,
                  flag: 'H', comment: 'Hyperleucocytose à PNN 85%, en faveur d\'une infection bactérienne',
                  enteredBy: admin._id, enteredAt: minsAgo(15) },
      },
      { test: testMap['CRP'], status: 'pending' },
    ],
    sampleCollectedAt: minsAgo(80),
    requestedBy: admin._id,
  });

  // REQ-2026-0002 : Oumar Diop — NFS + TP-TCA — stat — completed
  await LabRequest.create({
    requestNumber: 'REQ-2026-0002',
    patient:     patients[5].patient._id,
    doctor:      doctors[0].doctor._id,
    urgency:     'stat',
    status:      'completed',
    clinicalInfo:'Infarctus du myocarde sus-décalage ST antérieur. Bilan pré-thrombolyse.',
    tests: [
      {
        test: testMap['NFS'], status: 'completed',
        result: { value: '13.1 g/dL — GB 11.2 G/L — Plaq 198 G/L', numericValue: 11.2, isAbnormal: true,
                  flag: 'H', comment: 'Leucocytose modérée réactionnelle', enteredBy: admin._id, enteredAt: minsAgo(30) },
      },
      {
        test: testMap['TPTCA'], status: 'completed',
        result: { value: 'TP 68% — TCA ratio 1.05', numericValue: 68, isAbnormal: true,
                  flag: 'L', comment: 'TP légèrement abaissé, surveillance sous anticoagulants', enteredBy: admin._id, enteredAt: minsAgo(28) },
      },
    ],
    sampleCollectedAt: minsAgo(45),
    completedAt:       minsAgo(25),
    requestedBy: admin._id,
  });

  // REQ-2026-0003 : Cheikh Ndiaye — Glycémie + HbA1c — routine — completed
  await LabRequest.create({
    requestNumber: 'REQ-2026-0003',
    patient:     patients[1].patient._id,
    doctor:      doctors[3].doctor._id,
    urgency:     'routine',
    status:      'completed',
    clinicalInfo:'Suivi diabète type 2. Bilan trimestriel de contrôle glycémique.',
    tests: [
      {
        test: testMap['GLYC'], status: 'completed',
        result: { value: '1.82 g/L', numericValue: 1.82, isAbnormal: true,
                  flag: 'H', comment: 'Hyperglycémie à jeun, objectif non atteint', enteredBy: admin._id, enteredAt: minsAgo(120) },
      },
      {
        test: testMap['HBA1C'], status: 'completed',
        result: { value: '8.4%', numericValue: 8.4, isAbnormal: true,
                  flag: 'H', comment: 'Déséquilibre glycémique (objectif <7%), renforcer traitement', enteredBy: admin._id, enteredAt: minsAgo(118) },
      },
    ],
    sampleCollectedAt: new Date(now.getTime() - 2 * 3600_000),
    completedAt:       minsAgo(110),
    requestedBy: admin._id,
  });

  // REQ-2026-0004 : Mariama Cissé — NFS — urgent — sample-collected
  await LabRequest.create({
    requestNumber: 'REQ-2026-0004',
    patient:     patients[4].patient._id,
    doctor:      doctors[1].doctor._id,
    urgency:     'urgent',
    status:      'sample-collected',
    clinicalInfo:'Crise d\'asthme sévère, SpO₂ 91%, vérifier anémie et polynucléose.',
    tests: [
      { test: testMap['NFS'], status: 'pending' },
    ],
    sampleCollectedAt: minsAgo(20),
    requestedBy: admin._id,
  });

  // REQ-2026-0005 : Awa Sarr — Ionogramme + Créatinine — urgent — requested
  await LabRequest.create({
    requestNumber: 'REQ-2026-0005',
    patient:     patients[0].patient._id,
    doctor:      doctors[0].doctor._id,
    urgency:     'urgent',
    status:      'requested',
    clinicalInfo:'Poussée hypertensive 190/120. Évaluation retentissement rénal et ionogramme.',
    tests: [
      { test: testMap['IONO'],  status: 'pending' },
      { test: testMap['CREAT'], status: 'pending' },
    ],
    requestedBy: admin._id,
  });

  console.log('🧫 5 demandes labo créées (1 reçue, 1 collecte, 1 en cours, 2 terminées)');

  // 9. Médicaments ──────────────────────────────────────────────────────────────

  const DRUGS_DATA = [
    // Antibiotiques
    { name: 'Amoxicilline',              brandName: 'Clamoxyl',  form: 'comprimé',   dosage: '500 mg',     unit: 'comprimé', category: 'antibiotique',    requiresPrescription: true,  alertThreshold: 50,  defaultSalePrice: 150  },
    { name: 'Ciprofloxacine',            brandName: 'Ciflox',    form: 'comprimé',   dosage: '500 mg',     unit: 'comprimé', category: 'antibiotique',    requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 250  },
    { name: 'Métronidazole',             brandName: 'Flagyl',    form: 'comprimé',   dosage: '500 mg',     unit: 'comprimé', category: 'antibiotique',    requiresPrescription: true,  alertThreshold: 40,  defaultSalePrice: 100  },
    { name: 'Doxycycline',               brandName: 'Vibramycine',form: 'gélule',    dosage: '100 mg',     unit: 'gélule',   category: 'antibiotique',    requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 200  },
    // Antalgiques / AINS
    { name: 'Paracétamol',               brandName: 'Doliprane', form: 'comprimé',   dosage: '1000 mg',    unit: 'comprimé', category: 'antalgique',      requiresPrescription: false, alertThreshold: 100, defaultSalePrice: 50   },
    { name: 'Ibuprofène',                brandName: 'Advil',     form: 'comprimé',   dosage: '400 mg',     unit: 'comprimé', category: 'antalgique',      requiresPrescription: false, alertThreshold: 60,  defaultSalePrice: 75   },
    // Antihypertenseurs
    { name: 'Amlodipine',                brandName: 'Amlor',     form: 'comprimé',   dosage: '10 mg',      unit: 'comprimé', category: 'antihypertenseur',requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 300  },
    { name: 'Énalapril',                 brandName: 'Renitec',   form: 'comprimé',   dosage: '5 mg',       unit: 'comprimé', category: 'antihypertenseur',requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 200  },
    { name: 'Furosémide',                brandName: 'Lasilix',   form: 'comprimé',   dosage: '40 mg',      unit: 'comprimé', category: 'cardiovasculaire',requiresPrescription: true,  alertThreshold: 20,  defaultSalePrice: 150  },
    // Antidiabétiques
    { name: 'Metformine',                brandName: 'Glucophage',form: 'comprimé',   dosage: '850 mg',     unit: 'comprimé', category: 'antidiabétique',  requiresPrescription: true,  alertThreshold: 50,  defaultSalePrice: 100  },
    { name: 'Glibenclamide',             brandName: 'Daonil',    form: 'comprimé',   dosage: '5 mg',       unit: 'comprimé', category: 'antidiabétique',  requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 80   },
    // Antipaludéens
    { name: 'Artéméther/Luméfantrine',   brandName: 'Coartem',   form: 'comprimé',   dosage: '20/120 mg',  unit: 'comprimé', category: 'antipaludéen',    requiresPrescription: true,  alertThreshold: 24,  defaultSalePrice: 500  },
    { name: 'Artésunate',                brandName: 'Malacef',   form: 'injectable', dosage: '60 mg/flacon',unit: 'flacon',  category: 'antipaludéen',    requiresPrescription: true,  alertThreshold: 10,  defaultSalePrice: 2500 },
    // Cardiovasculaire
    { name: 'Atorvastatine',             brandName: 'Tahor',     form: 'comprimé',   dosage: '20 mg',      unit: 'comprimé', category: 'cardiovasculaire',requiresPrescription: true,  alertThreshold: 30,  defaultSalePrice: 400  },
    { name: 'Acide acétylsalicylique',   brandName: 'Aspirine',  form: 'comprimé',   dosage: '100 mg',     unit: 'comprimé', category: 'cardiovasculaire',requiresPrescription: false, alertThreshold: 50,  defaultSalePrice: 60   },
    // Respiratoire
    { name: 'Salbutamol',                brandName: 'Ventoline', form: 'sirop',      dosage: '2 mg/5 mL',  unit: 'flacon',   category: 'respiratoire',    requiresPrescription: true,  alertThreshold: 10,  defaultSalePrice: 1500 },
    { name: 'Béclométasone/Formotérol',  brandName: 'Seretide',  form: 'autre',      dosage: '250/25 µg',  unit: 'inhalateur',category: 'respiratoire',   requiresPrescription: true,  alertThreshold: 5,   defaultSalePrice: 8500 },
    // Gastro-entérologie
    { name: 'Oméprazole',                brandName: 'Mopral',    form: 'gélule',     dosage: '20 mg',      unit: 'gélule',   category: 'gastroenterologie',requiresPrescription: false,alertThreshold: 40,  defaultSalePrice: 200  },
    // Gynécologie
    { name: 'Oxytocine',                 brandName: 'Syntocinon',form: 'injectable', dosage: '10 UI/mL',   unit: 'ampoule',  category: 'gynécologie',     requiresPrescription: true,  alertThreshold: 10,  defaultSalePrice: 500  },
    // Neurologie
    { name: 'Diazépam',                  brandName: 'Valium',    form: 'comprimé',   dosage: '5 mg',       unit: 'comprimé', category: 'neurologie',      requiresPrescription: true,  alertThreshold: 20,  defaultSalePrice: 120  },
  ];

  const drugs = await Drug.insertMany(DRUGS_DATA);
  const dMap  = Object.fromEntries(drugs.map(d => [d.name, d._id]));
  console.log(`💊 ${drugs.length} médicaments créés`);

  // 10. Lots de stock (StockBatch) ─────────────────────────────────────────────

  const daysFromNow = (n: number) => new Date(Date.now() + n * 86400_000);
  const daysAgo     = (n: number) => new Date(Date.now() - n * 86400_000);

  const BATCHES_DATA = [
    // Amoxicilline
    { drug: dMap['Amoxicilline'],             batchNumber: 'AMX-2024-001', expirationDate: daysFromNow(180), quantity: 200, initialQuantity: 200, unitCostPrice: 80,   unitSalePrice: 150,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(30), receivedBy: admin._id },
    { drug: dMap['Amoxicilline'],             batchNumber: 'AMX-2025-002', expirationDate: daysFromNow(360), quantity: 300, initialQuantity: 300, unitCostPrice: 80,   unitSalePrice: 150,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(5),  receivedBy: admin._id },
    // Ciprofloxacine
    { drug: dMap['Ciprofloxacine'],           batchNumber: 'CIP-2024-001', expirationDate: daysFromNow(200), quantity: 120, initialQuantity: 120, unitCostPrice: 150,  unitSalePrice: 250,  supplier: 'DPSP',              receivedAt: daysAgo(20), receivedBy: admin._id },
    // Métronidazole
    { drug: dMap['Métronidazole'],            batchNumber: 'MTZ-2024-001', expirationDate: daysFromNow(150), quantity: 180, initialQuantity: 200, unitCostPrice: 60,   unitSalePrice: 100,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(15), receivedBy: admin._id },
    // Paracétamol
    { drug: dMap['Paracétamol'],              batchNumber: 'PAR-2024-001', expirationDate: daysFromNow(400), quantity: 500, initialQuantity: 500, unitCostPrice: 25,   unitSalePrice: 50,   supplier: 'DPSP',              receivedAt: daysAgo(10), receivedBy: admin._id },
    // Ibuprofène
    { drug: dMap['Ibuprofène'],               batchNumber: 'IBU-2024-001', expirationDate: daysFromNow(300), quantity: 240, initialQuantity: 250, unitCostPrice: 40,   unitSalePrice: 75,   supplier: 'Laborex Sénégal',   receivedAt: daysAgo(25), receivedBy: admin._id },
    // Amlodipine — stock bas
    { drug: dMap['Amlodipine'],               batchNumber: 'AML-2024-001', expirationDate: daysFromNow(90),  quantity: 18,  initialQuantity: 100, unitCostPrice: 180,  unitSalePrice: 300,  supplier: 'DPSP',              receivedAt: daysAgo(60), receivedBy: admin._id },
    // Énalapril
    { drug: dMap['Énalapril'],                batchNumber: 'ENA-2024-001', expirationDate: daysFromNow(270), quantity: 150, initialQuantity: 150, unitCostPrice: 120,  unitSalePrice: 200,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(20), receivedBy: admin._id },
    // Furosémide — stock bas
    { drug: dMap['Furosémide'],               batchNumber: 'FUR-2024-001', expirationDate: daysFromNow(120), quantity: 8,   initialQuantity: 80,  unitCostPrice: 80,   unitSalePrice: 150,  supplier: 'DPSP',              receivedAt: daysAgo(45), receivedBy: admin._id },
    // Metformine
    { drug: dMap['Metformine'],               batchNumber: 'MET-2024-001', expirationDate: daysFromNow(365), quantity: 300, initialQuantity: 300, unitCostPrice: 60,   unitSalePrice: 100,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(8),  receivedBy: admin._id },
    // Glibenclamide
    { drug: dMap['Glibenclamide'],            batchNumber: 'GLI-2024-001', expirationDate: daysFromNow(200), quantity: 120, initialQuantity: 120, unitCostPrice: 45,   unitSalePrice: 80,   supplier: 'DPSP',              receivedAt: daysAgo(12), receivedBy: admin._id },
    // Coartem
    { drug: dMap['Artéméther/Luméfantrine'],  batchNumber: 'COA-2024-001', expirationDate: daysFromNow(180), quantity: 48,  initialQuantity: 60,  unitCostPrice: 350,  unitSalePrice: 500,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(30), receivedBy: admin._id },
    // Artésunate
    { drug: dMap['Artésunate'],               batchNumber: 'ART-2024-001', expirationDate: daysFromNow(100), quantity: 15,  initialQuantity: 20,  unitCostPrice: 1800, unitSalePrice: 2500, supplier: 'DPSP',              receivedAt: daysAgo(20), receivedBy: admin._id },
    // Atorvastatine
    { drug: dMap['Atorvastatine'],            batchNumber: 'ATO-2024-001', expirationDate: daysFromNow(350), quantity: 90,  initialQuantity: 90,  unitCostPrice: 250,  unitSalePrice: 400,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(10), receivedBy: admin._id },
    // Aspirine
    { drug: dMap['Acide acétylsalicylique'],  batchNumber: 'ASP-2024-001', expirationDate: daysFromNow(500), quantity: 400, initialQuantity: 400, unitCostPrice: 30,   unitSalePrice: 60,   supplier: 'DPSP',              receivedAt: daysAgo(5),  receivedBy: admin._id },
    // Salbutamol
    { drug: dMap['Salbutamol'],               batchNumber: 'SAL-2024-001', expirationDate: daysFromNow(150), quantity: 12,  initialQuantity: 15,  unitCostPrice: 900,  unitSalePrice: 1500, supplier: 'Laborex Sénégal',   receivedAt: daysAgo(25), receivedBy: admin._id },
    // Seretide — stock bas (bientôt expirant aussi)
    { drug: dMap['Béclométasone/Formotérol'], batchNumber: 'SER-2024-001', expirationDate: daysFromNow(25),  quantity: 3,   initialQuantity: 10,  unitCostPrice: 6500, unitSalePrice: 8500, supplier: 'DPSP',              receivedAt: daysAgo(30), receivedBy: admin._id },
    // Oméprazole
    { drug: dMap['Oméprazole'],               batchNumber: 'OME-2024-001', expirationDate: daysFromNow(280), quantity: 180, initialQuantity: 200, unitCostPrice: 120,  unitSalePrice: 200,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(15), receivedBy: admin._id },
    // Oxytocine — expiration proche (22 jours)
    { drug: dMap['Oxytocine'],                batchNumber: 'OXY-2024-001', expirationDate: daysFromNow(22),  quantity: 8,   initialQuantity: 20,  unitCostPrice: 300,  unitSalePrice: 500,  supplier: 'DPSP',              receivedAt: daysAgo(40), receivedBy: admin._id },
    // Diazépam
    { drug: dMap['Diazépam'],                 batchNumber: 'DIA-2024-001', expirationDate: daysFromNow(365), quantity: 80,  initialQuantity: 80,  unitCostPrice: 70,   unitSalePrice: 120,  supplier: 'Laborex Sénégal',   receivedAt: daysAgo(10), receivedBy: admin._id },
    // Doxycycline
    { drug: dMap['Doxycycline'],              batchNumber: 'DOX-2024-001', expirationDate: daysFromNow(240), quantity: 120, initialQuantity: 120, unitCostPrice: 120,  unitSalePrice: 200,  supplier: 'DPSP',              receivedAt: daysAgo(8),  receivedBy: admin._id },
    // Amlodipine nouveau lot
    { drug: dMap['Amlodipine'],               batchNumber: 'AML-2025-002', expirationDate: daysFromNow(420), quantity: 100, initialQuantity: 100, unitCostPrice: 180,  unitSalePrice: 300,  supplier: 'DPSP',              receivedAt: daysAgo(2),  receivedBy: admin._id },
  ];

  const batches = await StockBatch.insertMany(BATCHES_DATA);
  const bMap    = Object.fromEntries(batches.map(b => [(b.drug.toString() + '-' + b.batchNumber), b._id]));
  console.log(`📦 ${batches.length} lots de stock créés`);

  // StockMovements d'entrée pour chaque lot
  const entryMovements = BATCHES_DATA.map((b, i) => ({
    drug:        b.drug,
    batch:       batches[i]._id,
    type:        'entry',
    quantity:    b.initialQuantity,
    reason:      `Réception initiale lot ${b.batchNumber}`,
    reference:   b.batchNumber,
    performedBy: admin._id,
    createdAt:   b.receivedAt,
  }));
  await StockMovement.insertMany(entryMovements);

  // 11. Dispensations de démo ────────────────────────────────────────────────

  const getFirstBatch = (drugName: string) => batches.find(b => b.drug.toString() === dMap[drugName]?.toString());

  const minsAgoD = (n: number) => new Date(Date.now() - n * 60_000);

  // DISP-2026-0001 : Cheikh Ndiaye (diabétique) — Metformine + Glibenclamide + Aspirine
  const bMetf  = getFirstBatch('Metformine')!;
  const bGlib  = getFirstBatch('Glibenclamide')!;
  const bAspi  = getFirstBatch('Acide acétylsalicylique')!;
  await Dispensing.create({
    dispensingNumber: 'DISP-2026-0001',
    patient:     patients[1].patient._id,
    dispensedBy: admin._id,
    items: [
      { drug: dMap['Metformine'],              batch: bMetf._id,  quantity: 30, unitPrice: 100, totalPrice: 3000  },
      { drug: dMap['Glibenclamide'],           batch: bGlib._id,  quantity: 30, unitPrice: 80,  totalPrice: 2400  },
      { drug: dMap['Acide acétylsalicylique'], batch: bAspi._id,  quantity: 30, unitPrice: 60,  totalPrice: 1800  },
    ],
    totalAmount: 7200,
    status: 'completed',
    notes: 'Renouvellement ordonnance mensuelle — Diabète type 2',
    dispensedAt: minsAgoD(120),
  });

  // DISP-2026-0002 : Awa Sarr (HTA) — Amlodipine + Énalapril + Atorvastatine
  const bAmlo  = batches.find(b => b.batchNumber === 'AML-2024-001')!;
  const bEna   = getFirstBatch('Énalapril')!;
  const bAto   = getFirstBatch('Atorvastatine')!;
  await Dispensing.create({
    dispensingNumber: 'DISP-2026-0002',
    patient:     patients[0].patient._id,
    dispensedBy: admin._id,
    items: [
      { drug: dMap['Amlodipine'],   batch: bAmlo._id, quantity: 30, unitPrice: 300, totalPrice: 9000  },
      { drug: dMap['Énalapril'],    batch: bEna._id,  quantity: 30, unitPrice: 200, totalPrice: 6000  },
      { drug: dMap['Atorvastatine'],batch: bAto._id,  quantity: 30, unitPrice: 400, totalPrice: 12000 },
    ],
    totalAmount: 27000,
    status: 'completed',
    notes: 'Traitement HTA + dyslipidémie — Awa Sarr',
    dispensedAt: minsAgoD(240),
  });

  // DISP-2026-0003 : Babacar Guèye (urgence infection) — Amoxicilline + Ibuprofène
  const bAmox  = batches.find(b => b.batchNumber === 'AMX-2024-001')!;
  const bIbu   = getFirstBatch('Ibuprofène')!;
  await Dispensing.create({
    dispensingNumber: 'DISP-2026-0003',
    patient:     patients[7].patient._id,
    dispensedBy: admin._id,
    items: [
      { drug: dMap['Amoxicilline'], batch: bAmox._id, quantity: 21, unitPrice: 150, totalPrice: 3150 },
      { drug: dMap['Ibuprofène'],   batch: bIbu._id,  quantity: 15, unitPrice: 75,  totalPrice: 1125 },
    ],
    totalAmount: 4275,
    status: 'completed',
    notes: 'Post-consultation urgence — suspicion appendicite. En attente résultat labo.',
    dispensedAt: minsAgoD(50),
  });

  // DISP-2026-0004 : Mariama Cissé (asthme) — Salbutamol + Seretide
  const bSal   = getFirstBatch('Salbutamol')!;
  const bSer   = getFirstBatch('Béclométasone/Formotérol')!;
  await Dispensing.create({
    dispensingNumber: 'DISP-2026-0004',
    patient:     patients[4].patient._id,
    dispensedBy: admin._id,
    items: [
      { drug: dMap['Salbutamol'],                batch: bSal._id, quantity: 1, unitPrice: 1500, totalPrice: 1500 },
      { drug: dMap['Béclométasone/Formotérol'],  batch: bSer._id, quantity: 1, unitPrice: 8500, totalPrice: 8500 },
    ],
    totalAmount: 10000,
    status: 'completed',
    notes: 'Traitement asthme — renouvellement Seretide + Ventoline',
    dispensedAt: minsAgoD(30),
  });

  // DISP-2026-0005 : Oumar Diop (cardio) — Furosémide + Paracétamol
  const bFur   = getFirstBatch('Furosémide')!;
  const bPar   = getFirstBatch('Paracétamol')!;
  await Dispensing.create({
    dispensingNumber: 'DISP-2026-0005',
    patient:     patients[5].patient._id,
    dispensedBy: admin._id,
    items: [
      { drug: dMap['Furosémide'],  batch: bFur._id, quantity: 30, unitPrice: 150, totalPrice: 4500 },
      { drug: dMap['Paracétamol'], batch: bPar._id, quantity: 20, unitPrice: 50,  totalPrice: 1000 },
    ],
    totalAmount: 5500,
    status: 'completed',
    notes: 'Traitement post-infarctus — Oumar Diop',
    dispensedAt: minsAgoD(10),
  });

  // Mouvements de sortie pour les dispensations
  await StockMovement.insertMany([
    { drug: dMap['Metformine'],              batch: bMetf._id, type: 'dispensing', quantity: -30, reference: 'DISP-2026-0001', performedBy: admin._id, createdAt: minsAgoD(120) },
    { drug: dMap['Glibenclamide'],           batch: bGlib._id, type: 'dispensing', quantity: -30, reference: 'DISP-2026-0001', performedBy: admin._id, createdAt: minsAgoD(120) },
    { drug: dMap['Acide acétylsalicylique'], batch: bAspi._id, type: 'dispensing', quantity: -30, reference: 'DISP-2026-0001', performedBy: admin._id, createdAt: minsAgoD(120) },
    { drug: dMap['Amlodipine'],              batch: bAmlo._id, type: 'dispensing', quantity: -30, reference: 'DISP-2026-0002', performedBy: admin._id, createdAt: minsAgoD(240) },
    { drug: dMap['Énalapril'],               batch: bEna._id,  type: 'dispensing', quantity: -30, reference: 'DISP-2026-0002', performedBy: admin._id, createdAt: minsAgoD(240) },
    { drug: dMap['Atorvastatine'],           batch: bAto._id,  type: 'dispensing', quantity: -30, reference: 'DISP-2026-0002', performedBy: admin._id, createdAt: minsAgoD(240) },
    { drug: dMap['Amoxicilline'],            batch: bAmox._id, type: 'dispensing', quantity: -21, reference: 'DISP-2026-0003', performedBy: admin._id, createdAt: minsAgoD(50)  },
    { drug: dMap['Ibuprofène'],              batch: bIbu._id,  type: 'dispensing', quantity: -15, reference: 'DISP-2026-0003', performedBy: admin._id, createdAt: minsAgoD(50)  },
    { drug: dMap['Salbutamol'],              batch: bSal._id,  type: 'dispensing', quantity: -1,  reference: 'DISP-2026-0004', performedBy: admin._id, createdAt: minsAgoD(30)  },
    { drug: dMap['Béclométasone/Formotérol'],batch: bSer._id,  type: 'dispensing', quantity: -1,  reference: 'DISP-2026-0004', performedBy: admin._id, createdAt: minsAgoD(30)  },
    { drug: dMap['Furosémide'],              batch: bFur._id,  type: 'dispensing', quantity: -30, reference: 'DISP-2026-0005', performedBy: admin._id, createdAt: minsAgoD(10)  },
    { drug: dMap['Paracétamol'],             batch: bPar._id,  type: 'dispensing', quantity: -20, reference: 'DISP-2026-0005', performedBy: admin._id, createdAt: minsAgoD(10)  },
  ]);

  console.log('💉 5 dispensations créées + mouvements de stock enregistrés');

  // 12. Factures de démo ─────────────────────────────────────────────────────

  const [inv_d1, inv_d2, inv_d3, inv_d4, inv_d5] = await Promise.all([
    Dispensing.findOne({ dispensingNumber: 'DISP-2026-0001' }),
    Dispensing.findOne({ dispensingNumber: 'DISP-2026-0002' }),
    Dispensing.findOne({ dispensingNumber: 'DISP-2026-0003' }),
    Dispensing.findOne({ dispensingNumber: 'DISP-2026-0004' }),
    Dispensing.findOne({ dispensingNumber: 'DISP-2026-0005' }),
  ]);
  const [inv_lr2, inv_lr3] = await Promise.all([
    LabRequest.findOne({ requestNumber: 'REQ-2026-0002' }),
    LabRequest.findOne({ requestNumber: 'REQ-2026-0003' }),
  ]);

  // FAC-2026-0001 — Cheikh Ndiaye — Renouvellement diabète — Payée (espèces)
  const fac1 = await Invoice.create({
    invoiceNumber: 'FAC-2026-0001',
    patient:    patients[1].patient._id,
    dispensings: inv_d1 ? [inv_d1._id] : [],
    lines: [
      { description: 'Metformine 850 mg',              quantity: 30, unitPrice: 100, totalPrice: 3000, type: 'pharmacy' },
      { description: 'Glibenclamide 5 mg',             quantity: 30, unitPrice: 80,  totalPrice: 2400, type: 'pharmacy' },
      { description: 'Acide acétylsalicylique 100 mg', quantity: 30, unitPrice: 60,  totalPrice: 1800, type: 'pharmacy' },
    ],
    subtotal: 7200, discount: 0, totalAmount: 7200,
    status: 'paid', paymentMethod: 'cash', paidAt: minsAgoD(115), amountPaid: 7200,
    notes: 'Renouvellement ordonnance mensuelle — Diabète type 2',
    createdBy: admin._id,
  });

  // FAC-2026-0002 — Awa Sarr — Traitement HTA + dyslipidémie — Acompte versé
  const fac2 = await Invoice.create({
    invoiceNumber: 'FAC-2026-0002',
    patient:    patients[0].patient._id,
    dispensings: inv_d2 ? [inv_d2._id] : [],
    lines: [
      { description: 'Amlodipine 10 mg',    quantity: 30, unitPrice: 300, totalPrice: 9000,  type: 'pharmacy' },
      { description: 'Énalapril 5 mg',      quantity: 30, unitPrice: 200, totalPrice: 6000,  type: 'pharmacy' },
      { description: 'Atorvastatine 20 mg', quantity: 30, unitPrice: 400, totalPrice: 12000, type: 'pharmacy' },
    ],
    subtotal: 27000, discount: 21600, totalAmount: 5400,
    insuranceProvider: 'IPM Sonatel', insuranceCoverage: 80,
    status: 'partial', sentAt: minsAgoD(230), amountPaid: 2400,
    createdBy: admin._id,
  });

  // FAC-2026-0003 — Oumar Diop — Bilan cardiaque + traitement — Brouillon
  await Invoice.create({
    invoiceNumber: 'FAC-2026-0003',
    patient:    patients[5].patient._id,
    labRequests: inv_lr2 ? [inv_lr2._id] : [],
    dispensings: inv_d5 ? [inv_d5._id] : [],
    lines: [
      { description: 'Analyse : Numération Formule Sanguine (NFS)',    quantity: 1,  unitPrice: 5000, totalPrice: 5000, type: 'lab' },
      { description: 'Analyse : Temps de Prothrombine + TCA (TPTCA)', quantity: 1,  unitPrice: 4500, totalPrice: 4500, type: 'lab' },
      { description: 'Furosémide 40 mg',                              quantity: 30, unitPrice: 150,  totalPrice: 4500, type: 'pharmacy' },
      { description: 'Paracétamol 1000 mg',                           quantity: 20, unitPrice: 50,   totalPrice: 1000, type: 'pharmacy' },
    ],
    subtotal: 15000, discount: 9750, totalAmount: 5250,
    insuranceProvider: 'NSIA', insuranceCoverage: 65,
    status: 'draft',
    notes: 'Bilan post-infarctus — à valider avant envoi',
    createdBy: admin._id,
  });

  // FAC-2026-0004 — Mariama Cissé — Traitement asthme — Brouillon
  await Invoice.create({
    invoiceNumber: 'FAC-2026-0004',
    patient:    patients[4].patient._id,
    dispensings: inv_d4 ? [inv_d4._id] : [],
    lines: [
      { description: 'Salbutamol 2 mg/5 mL',                 quantity: 1, unitPrice: 1500, totalPrice: 1500, type: 'pharmacy' },
      { description: 'Béclométasone/Formotérol 250/25 µg',   quantity: 1, unitPrice: 8500, totalPrice: 8500, type: 'pharmacy' },
    ],
    subtotal: 10000, discount: 6000, totalAmount: 4000,
    insuranceProvider: 'Allianz', insuranceCoverage: 60,
    status: 'draft',
    createdBy: admin._id,
  });

  // FAC-2026-0005 — Babacar Guèye — Antibiothérapie — Payée (mobile money)
  const fac5 = await Invoice.create({
    invoiceNumber: 'FAC-2026-0005',
    patient:    patients[7].patient._id,
    dispensings: inv_d3 ? [inv_d3._id] : [],
    lines: [
      { description: 'Amoxicilline 500 mg', quantity: 21, unitPrice: 150, totalPrice: 3150, type: 'pharmacy' },
      { description: 'Ibuprofène 400 mg',   quantity: 15, unitPrice: 75,  totalPrice: 1125, type: 'pharmacy' },
    ],
    subtotal: 4275, discount: 0, totalAmount: 4275,
    status: 'paid', paymentMethod: 'mobile_money', paidAt: minsAgoD(40), amountPaid: 4275,
    createdBy: admin._id,
  });

  // FAC-2026-0006 — Cheikh Ndiaye — Bilan trimestriel labo — Payée (assurance)
  const fac6 = await Invoice.create({
    invoiceNumber: 'FAC-2026-0006',
    patient:    patients[1].patient._id,
    labRequests: inv_lr3 ? [inv_lr3._id] : [],
    lines: [
      { description: 'Analyse : Glycémie à jeun (GLYC)',      quantity: 1, unitPrice: 2500, totalPrice: 2500, type: 'lab' },
      { description: 'Analyse : Hémoglobine Glyquée HbA1c',   quantity: 1, unitPrice: 8000, totalPrice: 8000, type: 'lab' },
    ],
    subtotal: 10500, discount: 7350, totalAmount: 3150,
    insuranceProvider: 'NSIA', insuranceCoverage: 70,
    status: 'paid', paymentMethod: 'insurance', paidAt: minsAgoD(100), amountPaid: 3150,
    createdBy: admin._id,
  });

  console.log('🧾 6 factures créées (3 payées, 1 acompte, 2 brouillons)');

  // 12 bis. Caisse : sessions et reçus ────────────────────────────────────────
  // Une session ouverte (la journée en cours) et une session clôturée la veille,
  // pour que l'écran Caisse ait de quoi montrer dès la première connexion.
  await CashSession.create({
    sessionNumber: 'CAI-2026-0001',
    cashier:  admin._id,
    status:   'closed',
    openedAt: new Date(Date.now() - 32 * 3600_000),
    openingFloat: 50_000,
    movements: [
      { type: 'out', amount: 5_000, reason: 'Achat fournitures accueil', at: new Date(Date.now() - 27 * 3600_000), by: admin._id },
    ],
    closedAt:     new Date(Date.now() - 24 * 3600_000),
    expectedCash: 48_150,
    countedCash:  48_000,
    variance:     -150,
    closingNotes: 'Écart de 150 FCFA — appoint non retrouvé.',
    closedBy:     admin._id,
  });

  const openSession = await CashSession.create({
    sessionNumber: 'CAI-2026-0002',
    cashier:  admin._id,
    status:   'open',
    openedAt: minsAgoD(240),
    openingFloat: 50_000,
    movements: [],
  });

  await Payment.create([
    {
      receiptNumber: 'REC-2026-0001',
      invoice: fac1._id, patient: patients[1].patient._id,
      amount: 7200, method: 'cash', session: openSession._id,
      status: 'completed', paidAt: minsAgoD(115), receivedBy: admin._id,
    },
    {
      receiptNumber: 'REC-2026-0002',
      invoice: fac5._id, patient: patients[7].patient._id,
      amount: 4275, method: 'wave', reference: 'WV-884213097',
      status: 'completed', paidAt: minsAgoD(40), receivedBy: admin._id,
    },
    {
      receiptNumber: 'REC-2026-0003',
      invoice: fac6._id, patient: patients[1].patient._id,
      amount: 3150, method: 'insurance', reference: 'NSIA-2026-4471',
      payerName: 'NSIA Assurances',
      status: 'completed', paidAt: minsAgoD(100), receivedBy: admin._id,
    },
    {
      receiptNumber: 'REC-2026-0004',
      invoice: fac2._id, patient: patients[0].patient._id,
      amount: 2400, method: 'orange_money', reference: 'OM-77410268',
      status: 'completed', paidAt: minsAgoD(90), receivedBy: admin._id,
      notes: 'Acompte — solde à régler au prochain passage',
    },
    {
      receiptNumber: 'REC-2026-0005',
      patient: patients[4].patient._id,
      amount: 10_000, method: 'cash', session: openSession._id,
      status: 'completed', paidAt: minsAgoD(30), receivedBy: admin._id,
      notes: 'Avance sur hospitalisation à venir',
    },
  ]);

  console.log('💰 2 sessions de caisse et 5 reçus créés');

  // 12 ter. Assurances : organismes payeurs et bordereaux ─────────────────────
  // Référentiel des payeurs du marché sénégalais, avec des taux par type d'acte
  // (une IPM couvre bien l'hospitalisation, beaucoup moins la pharmacie).
  const insurers = await Insurer.create([
    {
      name: 'IPM Sonatel', code: 'IPMSON', type: 'ipm',
      agreementNumber: 'CONV-IPM-2024-017', defaultCoverage: 80,
      rules: [
        { lineType: 'consultation',    coverage: 80 },
        { lineType: 'lab',             coverage: 80 },
        { lineType: 'imagerie',        coverage: 70 },
        { lineType: 'hospitalisation', coverage: 90 },
        { lineType: 'bloc',            coverage: 85, ceiling: 1_500_000 },
        { lineType: 'pharmacy',        coverage: 60 },
      ],
      contactName: 'Mme Fatou Ndoye', phone: '+221338391000', email: 'ipm@sonatel.sn',
      address: 'Immeuble Sonatel, VDN, Dakar', paymentTermDays: 45, isActive: true,
      createdBy: admin._id,
    },
    {
      name: 'NSIA Assurances', code: 'NSIA', type: 'assurance',
      agreementNumber: 'CONV-NSIA-2023-204', defaultCoverage: 70,
      rules: [
        { lineType: 'consultation', coverage: 70 },
        { lineType: 'lab',          coverage: 70 },
        { lineType: 'imagerie',     coverage: 65 },
        { lineType: 'pharmacy',     coverage: 50, ceiling: 50_000 },
        { lineType: 'maternite',    coverage: 80 },
      ],
      contactName: 'M. Alioune Sy', phone: '+221338495050', email: 'sante@nsia.sn',
      address: '2 Place de l\'Indépendance, Dakar', paymentTermDays: 30, isActive: true,
      createdBy: admin._id,
    },
    {
      name: 'IPRES', code: 'IPRES', type: 'etat',
      agreementNumber: 'CONV-IPRES-2022-008', defaultCoverage: 75,
      rules: [
        { lineType: 'all',      coverage: 75 },
        { lineType: 'pharmacy', coverage: 55 },
      ],
      phone: '+221338890400', email: 'conventions@ipres.sn',
      address: 'Avenue Général de Gaulle, Dakar', paymentTermDays: 60, isActive: true,
      createdBy: admin._id,
    },
    {
      name: 'Allianz Sénégal', code: 'ALLIANZ', type: 'assurance',
      agreementNumber: 'CONV-ALZ-2025-061', defaultCoverage: 60,
      rules: [
        { lineType: 'consultation', coverage: 60 },
        { lineType: 'pharmacy',     coverage: 60 },
        { lineType: 'lab',          coverage: 55 },
      ],
      contactName: 'Mme Aïssatou Ba', phone: '+221338230909', email: 'sante@allianz.sn',
      address: 'Rue Amadou Assane Ndoye, Dakar', paymentTermDays: 30, isActive: true,
      createdBy: admin._id,
    },
    {
      name: 'Mutuelle de Santé de Pikine', code: 'MUTPIK', type: 'mutuelle',
      defaultCoverage: 50,
      rules: [
        { lineType: 'consultation', coverage: 50, ceiling: 5_000 },
        { lineType: 'lab',          coverage: 40 },
        { lineType: 'pharmacy',     coverage: 0 },
      ],
      contactName: 'M. Moussa Diagne', phone: '+221776104488',
      address: 'Pikine Guinaw Rails, Dakar', paymentTermDays: 90, isActive: true,
      notes: 'Pharmacie non couverte — à encaisser auprès du patient.',
      createdBy: admin._id,
    },
  ]);

  const insurerByName = new Map(insurers.map(i => [i.name, i]));
  const ipm     = insurerByName.get('IPM Sonatel')!;
  const nsia    = insurerByName.get('NSIA Assurances')!;
  const ipres   = insurerByName.get('IPRES')!;
  const allianz = insurerByName.get('Allianz Sénégal')!;

  // Rattachement des dossiers patients au référentiel (les noms saisis à la
  // main avant le module restent affichés tels quels)
  await Promise.all([
    Patient.updateMany({ 'insurance.provider': 'IPM Sonatel' }, { 'insurance.insurer': ipm._id }),
    Patient.updateMany({ 'insurance.provider': 'NSIA' },        { 'insurance.insurer': nsia._id, 'insurance.provider': 'NSIA Assurances' }),
    Patient.updateMany({ 'insurance.provider': 'IPRES' },       { 'insurance.insurer': ipres._id }),
    Patient.updateMany({ 'insurance.provider': 'Allianz' },     { 'insurance.insurer': allianz._id, 'insurance.provider': 'Allianz Sénégal' }),
  ]);

  // Parts assureur des factures déjà émises
  const insuredInvoices: [string, any][] = [
    ['FAC-2026-0002', ipm],
    ['FAC-2026-0003', nsia],
    ['FAC-2026-0004', allianz],
    ['FAC-2026-0006', nsia],
  ];
  for (const [number, ins] of insuredInvoices) {
    const inv = await Invoice.findOne({ invoiceNumber: number });
    if (!inv) continue;
    inv.insurer         = ins._id;
    inv.insurerAmount   = inv.discount;
    inv.insuranceStatus = inv.discount > 0 ? 'pending' : undefined;
    await inv.save();
  }

  // Bordereau transmis à l'IPM, réglé partiellement
  const facIpm = await Invoice.findOne({ invoiceNumber: 'FAC-2026-0002' })
    .populate({ path: 'patient', select: 'insurance user', populate: { path: 'user', select: 'firstName lastName' } });

  if (facIpm) {
    const patIpm = facIpm.patient as any;
    const claim1 = await Claim.create({
      claimNumber: 'BOR-2026-0001',
      insurer:     ipm._id,
      periodFrom:  new Date(Date.now() - 30 * 86400_000),
      periodTo:    new Date(Date.now() - 1 * 86400_000),
      lines: [{
        invoice:       facIpm._id,
        invoiceNumber: facIpm.invoiceNumber,
        patient:       patIpm._id,
        patientName:   `${patIpm.user.firstName} ${patIpm.user.lastName}`,
        memberId:      patIpm.insurance?.memberId,
        careDate:      (facIpm as any).createdAt,
        amount:        facIpm.insurerAmount ?? 0,
        status:        'pending',
      }],
      totalClaimed:  facIpm.insurerAmount ?? 0,
      totalSettled:  15_000,
      totalRejected: 0,
      status:        'partial',
      submittedAt:   new Date(Date.now() - 12 * 86400_000),
      dueDate:       new Date(Date.now() + 33 * 86400_000),
      settlements: [{
        date:      new Date(Date.now() - 3 * 86400_000),
        amount:    15_000,
        method:    'bank_transfer',
        reference: 'VIR-IPM-26-0914',
        notes:     'Acompte sur bordereau de juin',
        recordedBy: admin._id,
      }],
      notes:     'Reste à recevoir : solde annoncé pour la prochaine échéance.',
      createdBy: admin._id,
    });
    facIpm.insuranceStatus = 'claimed';
    facIpm.claim = claim1._id as any;
    await facIpm.save();
  }

  // Bordereau NSIA en préparation
  const facNsia = await Invoice.findOne({ invoiceNumber: 'FAC-2026-0006' })
    .populate({ path: 'patient', select: 'insurance user', populate: { path: 'user', select: 'firstName lastName' } });

  if (facNsia) {
    const patNsia = facNsia.patient as any;
    const claim2 = await Claim.create({
      claimNumber: 'BOR-2026-0002',
      insurer:     nsia._id,
      periodFrom:  new Date(Date.now() - 15 * 86400_000),
      periodTo:    new Date(),
      lines: [{
        invoice:       facNsia._id,
        invoiceNumber: facNsia.invoiceNumber,
        patient:       patNsia._id,
        patientName:   `${patNsia.user.firstName} ${patNsia.user.lastName}`,
        memberId:      patNsia.insurance?.memberId,
        careDate:      (facNsia as any).createdAt,
        amount:        facNsia.insurerAmount ?? 0,
        status:        'pending',
      }],
      totalClaimed:  facNsia.insurerAmount ?? 0,
      totalSettled:  0,
      totalRejected: 0,
      status:        'draft',
      createdBy:     admin._id,
    });
    facNsia.insuranceStatus = 'claimed';
    facNsia.claim = claim2._id as any;
    await facNsia.save();
  }

  console.log('🛡️  5 organismes payeurs et 2 bordereaux créés');

  // 13. Consultations passées (MedicalRecord) ───────────────────────────────────
  // doctors: [0]=Diallo(Cardio) [1]=Sow(Pédiatre) [2]=Ndiaye(Gynéco) [3]=Touré(Généraliste)
  // patients:[0]=Awa [1]=Cheikh [2]=Bineta [3]=Ibrahima [4]=Mariama [5]=Oumar [6]=Rokhaya [7]=Babacar

  const pastConsultData = [
    // 0 — Awa Sarr + Diallo (Cardio) — 60j — bilan HTA
    { pi: 0, di: 0, deptCode: 'cardio',    daysBack: 60, startTime: '09:00', endTime: '09:30', apptType: 'in-person' as const, fee: 25000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '148/92', heartRate: 78, temperature: 36.8, weight: 62, oxygenSaturation: 98 },
        chiefComplaint: 'Suivi hypertension artérielle, céphalées matinales fréquentes depuis 2 semaines.',
        diagnosis:      'HTA stade 1 insuffisamment contrôlée. Cardiopathie hypertensive légère à l\'échocardiographie.',
        treatment:      'Optimisation traitement antihypertenseur. Mesures hygiénodiététiques renforcées. Réduction sel < 6 g/j.',
        notes:          'TA 148/92 mmHg. Fond d\'oeil normal. ECG : HVG légère. Bonne observance rapportée.',
        prescriptions: [
          { medication: 'Amlodipine 10 mg',     dosage: '10 mg', frequency: '1 comprimé le soir',           duration: '30 jours', instructions: 'Ne pas arrêter brutalement' },
          { medication: 'Enalapril 5 mg',        dosage: '5 mg',  frequency: '1 comprimé matin et soir',     duration: '30 jours', instructions: '' },
          { medication: 'Atorvastatine 20 mg',   dosage: '20 mg', frequency: '1 comprimé le soir',           duration: '30 jours', instructions: 'Surveillance transaminases a 3 mois' },
        ], followUpDays: 30 } },

    // 1 — Cheikh Ndiaye + Toure (Generaliste) — 55j — suivi diabete
    { pi: 1, di: 3, deptCode: 'general',   daysBack: 55, startTime: '10:00', endTime: '10:30', apptType: 'in-person' as const, fee: 15000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '138/86', heartRate: 82, temperature: 37.0, weight: 91, oxygenSaturation: 99 },
        chiefComplaint: 'Bilan trimestriel diabete type 2. Fatigue persistante, polyurie nocturne.',
        diagnosis:      'Diabete type 2 desequilibre (HbA1c 8.4%). Objectif glycemique non atteint. Pas de complication evolutive decelée.',
        treatment:      'Majoration Metformine et introduction Glibenclamide. Renforcement education dietetique. Activite physique 30 min/j.',
        notes:          'Poids stable 91 kg. Glycemie a jeun 1.82 g/L. Pas de signe d\'hypoglycemie. Pieds examines : peau seche intacte.',
        prescriptions: [
          { medication: 'Metformine 850 mg',              dosage: '850 mg', frequency: '1 cp matin midi et soir (avec repas)', duration: '90 jours', instructions: 'Arreter si DFG < 30' },
          { medication: 'Glibenclamide 5 mg',             dosage: '5 mg',   frequency: '1/2 cp matin et soir avant repas',    duration: '90 jours', instructions: 'Surveiller hypoglycemies' },
          { medication: 'Acide acetylsalicylique 100 mg', dosage: '100 mg', frequency: '1 cp le soir',                        duration: '90 jours', instructions: 'Prendre avec un repas' },
        ], followUpDays: 90 } },

    // 2 — Oumar Diop + Diallo (Cardio) — 50j — suivi post-IDM
    { pi: 5, di: 0, deptCode: 'cardio',    daysBack: 50, startTime: '11:00', endTime: '11:30', apptType: 'in-person' as const, fee: 25000,
      mr: { type: 'follow-up' as const,
        vitals: { bloodPressure: '118/74', heartRate: 68, temperature: 36.6, weight: 78, oxygenSaturation: 97 },
        chiefComplaint: 'Suivi cardiologique post-infarctus du myocarde anterieur (6 semaines).',
        diagnosis:      'Recuperation satisfaisante. FEVG 45% (baisse moderee persistante). Absence de syndrome d\'insuffisance cardiaque.',
        treatment:      'Maintien traitement cardioprotecteur. Poursuite reeducation cardiaque 3x/semaine. Reprise activite physique legere.',
        notes:          'Pas d\'angor residuel. Pas d\'OAP ni oedemes. TA bien controlee a 118/74 mmHg.',
        prescriptions: [
          { medication: 'Furosemide 40 mg',              dosage: '40 mg',  frequency: '1 cp le matin', duration: '30 jours', instructions: 'Surveiller kaliemie' },
          { medication: 'Acide acetylsalicylique 100 mg',dosage: '100 mg', frequency: '1 cp le soir',  duration: '30 jours', instructions: 'Ne pas arreter sans avis medical' },
          { medication: 'Enalapril 5 mg',                dosage: '5 mg',   frequency: '1 cp matin et soir', duration: '30 jours', instructions: '' },
        ], followUpDays: 30 } },

    // 3 — Bineta Fall + Ndiaye (Gyneco) — 45j — bilan gynecologique
    { pi: 2, di: 2, deptCode: 'gyno',      daysBack: 45, startTime: '14:00', endTime: '14:30', apptType: 'in-person' as const, fee: 22000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '112/72', heartRate: 76, temperature: 36.7, weight: 59, oxygenSaturation: 99 },
        chiefComplaint: 'Douleurs pelviennes cycliques severes depuis 6 mois, dysmenorrhee invalidante, saignements intermenstruels.',
        diagnosis:      'Endometriose pelvienne probable. Kyste endometriosique ovarien gauche 3 cm a l\'echographie.',
        treatment:      'Contraceptif oral en continu pour suspendre les cycles. AINS en crise. IRM pelvienne programmee.',
        notes:          'Examen clinique : douleurs a la mobilisation uterine. Frottis cervical realise. IRM dans 3 semaines.',
        prescriptions: [
          { medication: 'Levonorgestrel/Ethinylestradiol', dosage: 'dose standard', frequency: '1 cp/j en continu', duration: '90 jours', instructions: 'Prendre a la meme heure' },
          { medication: 'Ibuprofene 400 mg', dosage: '400 mg', frequency: '3 cp/j pendant les douleurs', duration: 'si besoin', instructions: 'Toujours avec repas' },
        ], followUpDays: 30 } },

    // 4 — Ibrahima Balde + Toure (Generaliste) — 42j — suivi diabete+obesite
    { pi: 3, di: 3, deptCode: 'general',   daysBack: 42, startTime: '09:30', endTime: '10:00', apptType: 'in-person' as const, fee: 15000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '142/90', heartRate: 86, temperature: 37.1, weight: 108, oxygenSaturation: 98 },
        chiefComplaint: 'Suivi diabete type 2 et obesite. Gonalgies bilaterales a la marche depuis 3 mois.',
        diagnosis:      'Diabete type 2 desequilibre. Obesite grade II (IMC 35.4 kg/m2). Gonarthrose bilaterale debutante.',
        treatment:      'Regime hypocalorique 1600 kcal/j. Activite physique adaptee : natation ou marche en piscine. Genouilleres conseillee.',
        notes:          'Poids 108 kg. HbA1c 8.2%. Radio genoux : pincement interligne interne bilateral modere. Adresse rhumatologue.',
        prescriptions: [
          { medication: 'Metformine 850 mg', dosage: '850 mg', frequency: '1 cp matin midi et soir (avec repas)', duration: '90 jours', instructions: '' },
          { medication: 'Glibenclamide 5 mg',dosage: '5 mg',   frequency: '1 cp matin et soir',                   duration: '90 jours', instructions: 'Eviter a jeun' },
          { medication: 'Ibuprofene 400 mg', dosage: '400 mg', frequency: '1 cp si douleurs max 3/j',             duration: 'si besoin', instructions: 'Avec repas' },
        ], followUpDays: 45 } },

    // 5 — Mariama Cisse + Sow (Pediatrie) — 38j — suivi asthme
    { pi: 4, di: 1, deptCode: 'pediatric', daysBack: 38, startTime: '11:00', endTime: '11:30', apptType: 'in-person' as const, fee: 20000,
      mr: { type: 'follow-up' as const,
        vitals: { bloodPressure: '108/68', heartRate: 88, temperature: 36.8, weight: 54, oxygenSaturation: 97 },
        chiefComplaint: 'Suivi asthme persistant modere. Dyspnee d\'effort reapparue, reveils nocturnes 2x/semaine.',
        diagnosis:      'Asthme modere persistant partiellement controle (GINA etape 3). Controle insuffisant malgre traitement de fond.',
        treatment:      'Revision technique d\'inhalation (chambre d\'inhalation recommandee). Augmentation dose Seretide. Plan d\'action ecrit remis.',
        notes:          'DEP 72% de la theorique. Absence de signes de lutte au repos. Facteurs declenchants : poussières + fumee de bois.',
        prescriptions: [
          { medication: 'Beclometasone/Formoterol 250/25 µg', dosage: '2 bouffees', frequency: '2 fois par jour matin et soir', duration: '60 jours', instructions: 'Rincer la bouche apres utilisation' },
          { medication: 'Salbutamol 100 µg',                  dosage: '2 bouffees', frequency: 'a la demande si gene respiratoire', duration: 'si besoin', instructions: 'Max 4x/j. Urgences si pas d\'amelioration.' },
        ], followUpDays: 30 } },

    // 6 — Rokhaya Mbaye + Ndiaye (Gyneco) — 35j — consultation prenatale
    { pi: 6, di: 2, deptCode: 'gyno',      daysBack: 35, startTime: '14:00', endTime: '14:45', apptType: 'in-person' as const, fee: 22000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '118/76', heartRate: 84, temperature: 36.9, weight: 67, oxygenSaturation: 99 },
        chiefComplaint: 'Premiere consultation prenatale. Grossesse confirmee. Dernieres regles il y a 10 semaines.',
        diagnosis:      'Grossesse monofoetale intra-uterine 10 SA+3J evolutive. Depistage T1 conforme. Groupe AB+ confirme.',
        treatment:      'Supplementation fer + acide folique. Conseils hygienodietetiques. Planning examens prenataux remis.',
        notes:          'Echographie T1 : LCC 35 mm conforme. Clarite nucale 1.2 mm normale. Date terme dans 30 semaines environ.',
        prescriptions: [
          { medication: 'Fer + Acide folique',    dosage: '100 mg + 0.4 mg', frequency: '1 cp le matin a jeun',          duration: 'jusqu\'a l\'accouchement', instructions: 'Avec jus d\'orange pour absorption' },
          { medication: 'Vitamine D3 200 000 UI', dosage: '1 ampoule',       frequency: '1 ampoule par trimestre',        duration: 'une prise',               instructions: '' },
        ], followUpDays: 28 } },

    // 7 — Babacar Gueye + Toure (Generaliste) — 28j — pneumopathie
    { pi: 7, di: 3, deptCode: 'general',   daysBack: 28, startTime: '10:30', endTime: '11:00', apptType: 'in-person' as const, fee: 15000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '120/78', heartRate: 92, temperature: 38.4, weight: 75, oxygenSaturation: 96 },
        chiefComplaint: 'Toux productive avec expectoration jaune-verdatre depuis 10 jours. Fievre a 38.4 C. Douleur basi-thoracique droite.',
        diagnosis:      'Pneumopathie communautaire lobe inferieur droit. Score PSI II (faible risque). Traitement ambulatoire possible.',
        treatment:      'Antibiotherapie Amoxicilline-acide clavulanique 7 jours. Repos strict 5 jours. Surveillance clinique a J3.',
        notes:          'Auscultation : crepitants basi-droits. Rx thorax : opacite basi-droite homogene. SpO2 96% au repos.',
        prescriptions: [
          { medication: 'Amoxicilline-acide clavulanique 1g', dosage: '1g',     frequency: '3 cp/j pendant 7 jours avec repas', duration: '7 jours', instructions: '' },
          { medication: 'Paracetamol 1000 mg',                dosage: '1000 mg',frequency: '1 cp toutes les 8h si fievre',      duration: '5 jours', instructions: 'Max 3 g/j' },
        ], followUpDays: 7 } },

    // 8 — Awa Sarr + Toure (Generaliste) — 22j — controle tensionnel + rhinopharyngite
    { pi: 0, di: 3, deptCode: 'general',   daysBack: 22, startTime: '09:00', endTime: '09:30', apptType: 'in-person' as const, fee: 15000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '145/94', heartRate: 80, temperature: 36.9, weight: 62, oxygenSaturation: 98 },
        chiefComplaint: 'Controle tensionnel mensuel + rhinopharyngite avec obstruction nasale et odynophagie depuis 3 jours.',
        diagnosis:      'HTA toujours insuffisamment controlee. Rhinopharyngite virale aigue sans complication bacterienne.',
        treatment:      'Adaptation antihypertenseur avec cardiologue recommandee. Traitement symptomatique rhinopharyngite.',
        notes:          'TA 145/94 malgre traitement. Referée Dre Diallo pour adaptation. Gorge erythemateuse, pas de depots blancs.',
        prescriptions: [
          { medication: 'Paracetamol 1000 mg',        dosage: '1000 mg', frequency: '1 cp toutes les 6-8h si douleurs', duration: '5 jours', instructions: '' },
          { medication: 'Decongestionnant nasal',      dosage: '1 dose', frequency: '1 dose par narine 3x/j',           duration: '5 jours', instructions: 'Max 5 jours' },
        ], followUpDays: 15 } },

    // 9 — Cheikh Ndiaye + Toure (Generaliste) — 18j — teleconsultation resultats labo
    { pi: 1, di: 3, deptCode: 'general',   daysBack: 18, startTime: '16:00', endTime: '16:20', apptType: 'teleconsultation' as const, fee: 12000,
      mr: { type: 'teleconsultation' as const,
        vitals: { bloodPressure: '130/82', heartRate: 78, temperature: 37.0, weight: 91, oxygenSaturation: 99 },
        chiefComplaint: 'Retour resultats HbA1c post-adaptation traitement. Bilan suivi du diabete.',
        diagnosis:      'Diabete type 2 en voie d\'amelioration. HbA1c 7.8% (vs 8.4% il y a 3 mois). Objectif < 7% a atteindre.',
        treatment:      'Poursuite traitement actuel. Renforcement education therapeutique. Felicitations pour efforts. Augmentation activite physique.',
        notes:          'Teleconsultation satisfaisante. Patient motive. Glycemie a jeun 1.42 g/L. Pas d\'hypoglycemie signalee.',
        prescriptions: [
          { medication: 'Metformine 1000 mg', dosage: '1000 mg', frequency: '1 cp matin midi et soir', duration: '90 jours', instructions: 'Avec les repas' },
          { medication: 'Glibenclamide 5 mg', dosage: '5 mg',    frequency: '1 cp matin et soir',      duration: '90 jours', instructions: 'Surveiller hypoglycemies' },
        ], followUpDays: 90 } },

    // 10 — Oumar Diop + Diallo (Cardio) — 12j — bilan trimestriel cardio
    { pi: 5, di: 0, deptCode: 'cardio',    daysBack: 12, startTime: '11:00', endTime: '11:30', apptType: 'in-person' as const, fee: 25000,
      mr: { type: 'follow-up' as const,
        vitals: { bloodPressure: '122/78', heartRate: 65, temperature: 36.6, weight: 77, oxygenSaturation: 98 },
        chiefComplaint: 'Bilan cardiologique trimestriel post-infarctus. Patient asymptomatique, reprise partielle du travail.',
        diagnosis:      'Recuperation cardiaque tres satisfaisante. FEVG remontee a 52%. Pas de signe d\'insuffisance cardiaque residuelle.',
        treatment:      'Allegement progressif traitement diuretique. Maintien double antiagreation. Autorisation reprise activite a mi-temps.',
        notes:          'Echo coeur : FEVG 52%, cinetique segmentaire normale. Pas d\'epanchement pericardique. Excellent pronostic.',
        prescriptions: [
          { medication: 'Furosemide 40 mg',              dosage: '40 mg',  frequency: '1 cp le matin (dose reduite)', duration: '30 jours', instructions: 'Reduction progressive sur 1 mois' },
          { medication: 'Acide acetylsalicylique 100 mg',dosage: '100 mg', frequency: '1 cp le soir',                 duration: '30 jours', instructions: '' },
          { medication: 'Atorvastatine 40 mg',           dosage: '40 mg',  frequency: '1 cp le soir',                 duration: '30 jours', instructions: 'Surveillance transaminases' },
        ], followUpDays: 30 } },

    // 11 — Ibrahima Balde + Diallo (Cardio) — 7j — bilan cardiovasculaire
    { pi: 3, di: 0, deptCode: 'cardio',    daysBack: 7,  startTime: '09:30', endTime: '10:00', apptType: 'in-person' as const, fee: 25000,
      mr: { type: 'consultation' as const,
        vitals: { bloodPressure: '148/94', heartRate: 90, temperature: 37.0, weight: 107, oxygenSaturation: 97 },
        chiefComplaint: 'Bilan cardiovasculaire demande par medecin traitant. Cumul facteurs de risque : diabete + HTA + obesite.',
        diagnosis:      'HTA grade 2 associee au diabete. Micro-albuminurie positive (45 mg/g) : nephropathie diabetique debutante.',
        treatment:      'Introduction Losartan (ARAII) pour nephroprotection. Reduction stricte apports sodes < 5 g/j. Objectif TA < 130/80.',
        notes:          'ECG : tachycardie sinusale, pas d\'HVG. Echo coeur programmee dans 6 semaines. Fond d\'oeil dans 3 mois.',
        prescriptions: [
          { medication: 'Losartan 50 mg',    dosage: '50 mg',  frequency: '1 cp le matin',                       duration: '30 jours', instructions: 'Surveiller kaliemie et creatinine a J15' },
          { medication: 'Amlodipine 5 mg',   dosage: '5 mg',   frequency: '1 cp le soir',                        duration: '30 jours', instructions: '' },
          { medication: 'Metformine 850 mg', dosage: '850 mg', frequency: '1 cp matin midi et soir avec repas',   duration: '30 jours', instructions: 'Suspendre si clairance < 30 mL/min' },
        ], followUpDays: 14 } },
  ];

  const createdConsults: { mr: InstanceType<typeof MedicalRecord>; pi: number; di: number }[] = [];
  for (const c of pastConsultData) {
    const apptDate = daysAgo(c.daysBack);
    const appt = await Appointment.create({
      patient:       patients[c.pi].patient._id,
      doctor:        doctors[c.di].doctor._id,
      department:    deptMap[c.deptCode],
      date:          apptDate,
      startTime:     c.startTime,
      endTime:       c.endTime,
      type:          c.apptType,
      status:        'completed',
      motif:         c.mr.chiefComplaint.substring(0, 80),
      fee:           c.fee,
      paymentStatus: 'paid',
      paymentMethod: 'cash',
    });
    const mr = await MedicalRecord.create({
      patient:        patients[c.pi].patient._id,
      doctor:         doctors[c.di].doctor._id,
      appointment:    appt._id,
      date:           apptDate,
      type:           c.mr.type,
      vitals:         c.mr.vitals,
      chiefComplaint: c.mr.chiefComplaint,
      diagnosis:      c.mr.diagnosis,
      treatment:      c.mr.treatment,
      notes:          c.mr.notes,
      prescriptions:  c.mr.prescriptions,
      followUpDate:   daysAgo(c.daysBack - c.mr.followUpDays),
      documents:      [],
    });
    createdConsults.push({ mr, pi: c.pi, di: c.di });
  }
  console.log(`📋 ${createdConsults.length} consultations passees creees`);

  // 14. Notes médecins (DoctorRating) ──────────────────────────────────────────
  const ratingsData = [
    { ci: 0,  score: 5, comment: 'Docteure tres professionnelle et a l\'ecoute. Explications claires sur ma tension arterielle.' },
    { ci: 1,  score: 4, comment: 'Bon suivi de mon diabete. Quelques attentes mais prise en charge efficace.' },
    { ci: 2,  score: 5, comment: 'Excellente cardiologue, tres rassurante apres mon infarctus. Suivi impeccable.' },
    { ci: 3,  score: 5, comment: 'Tres bonne consultation gynecologique, medecin attentionnee et tres professionnelle.' },
    { ci: 4,  score: 3, comment: 'Consultation correcte mais trop courte pour mes deux problemes de sante.' },
    { ci: 5,  score: 4, comment: 'Dr. Sow tres bon avec les patients asthmatiques. Conseils pratiques et plan d\'action remis.' },
    { ci: 6,  score: 5, comment: 'Suivi prenatal excellent ! Dre Ndiaye est formidable avec les futures mamans.' },
    { ci: 7,  score: 4, comment: 'Prise en charge rapide et efficace de ma pneumonie. Gueri en moins d\'une semaine.' },
    { ci: 8,  score: 4, comment: 'Consultation rapide mais efficace. Bon medecin generaliste, rassurant et clair.' },
    { ci: 9,  score: 4, comment: undefined },
    { ci: 10, score: 5, comment: 'Dr. Diallo est remarquable. Grace a son suivi assidu ma recuperation se passe tres bien.' },
  ];

  for (const r of ratingsData) {
    const c = createdConsults[r.ci];
    await DoctorRating.create({
      doctor:       doctors[c.di].doctor._id,
      patient:      patients[c.pi].patient._id,
      consultation: c.mr._id,
      score:        r.score,
      ...(r.comment && { comment: r.comment }),
    });
  }
  console.log(`⭐ ${ratingsData.length} notes medecins creees`);

  // 15. Articles de blog ────────────────────────────────────────────────────────
  const BLOG_POSTS_DATA = [
    {
      title: 'Hypertension : les signes à ne pas ignorer',
      slug: 'hypertension-signes-a-ne-pas-ignorer',
      excerpt: "L'hypertension artérielle est souvent silencieuse, mais certains signaux d'alarme doivent vous conduire aux urgences. Dr Aïssatou Diallo fait le point.",
      category: 'Cardiologie',
      coverImage: 'https://images.unsplash.com/photo-1628348068343-c6a848d2b6dd?w=1200&q=80',
      author: 'Dr Aïssatou Diallo',
      isPublished: true,
      publishedAt: daysAgo(45),
      readTime: 5,
      content: `<p>L'hypertension artérielle touche près d'un adulte sur trois au Sénégal, souvent sans aucun symptôme perceptible. C'est précisément pour cela qu'on l'appelle le « tueur silencieux ». Pourtant, lorsque la pression artérielle monte brusquement, le corps envoie des signaux d'alerte qu'il ne faut jamais ignorer.</p>
<h2>Les signes d'alerte à connaître</h2>
<p>Une tension supérieure à 180/120 mmHg constitue une urgence hypertensive absolue. Elle peut se manifester par :</p>
<ul>
<li>Des maux de tête intenses et soudains, souvent décrits comme un « coup de tonnerre »</li>
<li>Des troubles visuels : vision floue, éclairs lumineux, ou perte partielle de la vue</li>
<li>Des douleurs thoraciques ou une oppression dans la poitrine</li>
<li>Des difficultés respiratoires au repos</li>
<li>Un engourdissement ou une faiblesse d'un côté du corps</li>
<li>Des troubles de la parole ou de la conscience</li>
</ul>
<h2>Quand appeler les secours ?</h2>
<p>Si vous ressentez plusieurs de ces symptômes simultanément, ne perdez pas une minute : appelez le SAMU ou demandez à quelqu'un de vous conduire aux urgences. Ne prenez jamais le volant seul dans cet état. Un traitement d'urgence administré rapidement peut éviter un AVC ou un infarctus du myocarde.</p>
<blockquote>« Chaque minute passée sans traitement lors d'une crise hypertensive augmente le risque de séquelles définitives. » — Dr Aïssatou Diallo, Cardiologue</blockquote>
<h2>Prévention au quotidien</h2>
<p>La prévention reste le meilleur traitement. Un contrôle régulier de la tension (au moins une fois par an après 40 ans), une alimentation pauvre en sel (moins de 5 g/jour), l'arrêt du tabac, la limitation de l'alcool et une activité physique modérée de 30 minutes par jour constituent les piliers de la prévention.</p>
<p>Si vous êtes déjà hypertendu, prenez votre traitement chaque jour sans interruption, même en l'absence de symptômes. L'arrêt brutal d'un antihypertenseur peut provoquer un effet rebond dangereux. En cas de doute, consultez votre médecin traitant avant toute modification de votre traitement.</p>`,
    },
    {
      title: "Calendrier vaccinal 2026 : tout ce que les parents doivent savoir",
      slug: 'calendrier-vaccinal-2026-guide-parents',
      excerpt: "Quels vaccins, à quel âge et pourquoi ? Le Dr Moussa Sow répond aux questions des parents et rappelle l'importance de respecter le calendrier vaccinal.",
      category: 'Pédiatrie',
      coverImage: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=1200&q=80',
      author: 'Dr Moussa Sow',
      isPublished: true,
      publishedAt: daysAgo(32),
      readTime: 6,
      content: `<p>La vaccination est l'un des actes de prévention les plus efficaces de la médecine moderne. Au Sénégal, le Programme Élargi de Vaccination (PEV) protège les enfants dès la naissance contre les maladies les plus graves. En 2026, quelques mises à jour importantes sont à connaître.</p>
<h2>Le calendrier vaccinal de la naissance à 2 ans</h2>
<ul>
<li><strong>À la naissance :</strong> BCG (tuberculose) + 1ère dose hépatite B</li>
<li><strong>À 6 semaines :</strong> Pentavalent (DTC-HepB-Hib) + Polio oral + Pneumocoque</li>
<li><strong>À 10 semaines :</strong> 2ème dose Pentavalent + Polio + Pneumocoque</li>
<li><strong>À 14 semaines :</strong> 3ème dose Pentavalent + Polio + Pneumocoque + Vaccin antirotavirus</li>
<li><strong>À 9 mois :</strong> Rougeole-Rubéole + Méningite A (MenAfriVac)</li>
<li><strong>À 15-18 mois :</strong> Rappel rougeole-rubéole + vaccin contre la fièvre jaune</li>
</ul>
<h2>Pourquoi ne pas sauter de doses ?</h2>
<p>Chaque dose du calendrier a un rôle précis dans la construction progressive de l'immunité. Retarder ou sauter une injection expose l'enfant à une fenêtre de vulnérabilité pouvant durer plusieurs semaines. La bonne nouvelle : en cas de retard, il est toujours possible de « rattraper » le calendrier vaccinal — consultez votre pédiatre sans attendre.</p>
<h2>Questions fréquentes des parents</h2>
<p><strong>Mon enfant a de la fièvre après le vaccin, est-ce normal ?</strong> Oui, une fièvre légère (inférieure à 38,5°C) dans les 24h suivant une vaccination est normale et attendue. C'est le signe que le système immunitaire réagit et construit sa défense. Une dose de paracétamol adapté au poids de l'enfant suffit généralement. Si la fièvre dépasse 39°C ou persiste plus de 48h, consultez votre médecin.</p>
<p><strong>Les vaccins peuvent-ils déclencher la maladie ?</strong> Non. Les vaccins utilisés au Sénégal ne contiennent pas de virus ou bactéries vivants capables de provoquer la maladie. Ils sont composés de fragments inactifs ou de protéines spécifiques qui entraînent le système immunitaire sans risque d'infection.</p>`,
    },
    {
      title: "Alimentation saine en Afrique de l'Ouest : nos conseils pratiques",
      slug: 'alimentation-saine-afrique-ouest-conseils',
      excerpt: "Riz, céréales, légumineuses... Adapter les recommandations nutritionnelles à nos habitudes alimentaires locales pour prévenir diabète et maladies cardiovasculaires.",
      category: 'Prévention',
      coverImage: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=1200&q=80',
      author: 'Dr Ibrahim Touré',
      isPublished: true,
      publishedAt: daysAgo(21),
      readTime: 4,
      content: `<p>Les maladies chroniques liées à l'alimentation — diabète de type 2, hypertension, maladies cardiovasculaires — sont en forte augmentation en Afrique de l'Ouest. Pourtant, notre alimentation traditionnelle recèle de nombreux atouts nutritionnels souvent sous-estimés.</p>
<h2>Les trésors de notre cuisine locale</h2>
<p>Le mil, le sorgho et le fonio sont des céréales complètes à faible index glycémique, bien supérieures au riz blanc sur le plan nutritionnel. Les légumineuses — niébé, lentilles, arachides (avec modération) — apportent des protéines végétales, des fibres et du fer. Les feuilles de bissap, de moringa et de baobab sont de véritables concentrés de vitamines et d'antioxydants.</p>
<h2>Ce qu'il faut surveiller</h2>
<ul>
<li><strong>Le sel :</strong> Les bouillons industriels et les assaisonnements en cube sont très riches en sodium. Privilégiez les épices naturelles (poivre, gingembre, ail, oignon).</li>
<li><strong>L'huile de palme :</strong> Riche en acides gras saturés, à utiliser avec modération. Préférez l'huile d'arachide ou l'huile d'olive pour la cuisson.</li>
<li><strong>Le sucre :</strong> Les boissons sucrées (bissap sucré, jus industriels) sont une source cachée de sucre. Un verre de jus de fruit peut contenir l'équivalent de 6 morceaux de sucre.</li>
</ul>
<h2>Conseils pratiques du quotidien</h2>
<p>Commencez par remplacer le riz blanc par du riz brun ou du fonio au moins 3 fois par semaine. Augmentez votre consommation de poisson (source d'oméga-3) au détriment des viandes grasses. Mangez au moins 2 portions de légumes par repas : tomates, aubergines, gombo, épinards locaux sont vos alliés. Et hydratez-vous ! L'eau reste la meilleure boisson — visez 1,5 à 2 litres par jour.</p>`,
    },
    {
      title: 'AVC : reconnaître les signes et réagir vite',
      slug: 'avc-reconnaitre-signes-reagir-vite',
      excerpt: "Chaque minute compte lors d'un AVC. Apprenez à identifier les symptômes grâce au test FAST et à appeler les secours sans délai.",
      category: 'Urgences',
      coverImage: 'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?w=1200&q=80',
      author: 'Dr Aïssatou Diallo',
      isPublished: true,
      publishedAt: daysAgo(15),
      readTime: 3,
      content: `<p>L'accident vasculaire cérébral (AVC) est la 2ème cause de mortalité et la 1ère cause de handicap acquis en Afrique subsaharienne. Au Sénégal, on estime à plus de 15 000 le nombre de nouveaux cas par an. La bonne nouvelle : un AVC pris en charge dans les 4h30 peut être traité efficacement par thrombolyse.</p>
<h2>Le test FAST : 4 secondes qui sauvent</h2>
<p>Mémorisez cet acronyme pour réagir en urgence :</p>
<ul>
<li><strong>F — Face (Visage) :</strong> Demandez à la personne de sourire. Un côté du visage tombe-t-il ?</li>
<li><strong>A — Arms (Bras) :</strong> Demandez-lui de lever les deux bras. L'un d'eux retombe-t-il ?</li>
<li><strong>S — Speech (Parole) :</strong> Demandez-lui de répéter une phrase simple. Le discours est-il confus ou incompréhensible ?</li>
<li><strong>T — Time (Temps) :</strong> Si vous observez l'un de ces signes, appelez le SAMU immédiatement. <strong>Ne perdez pas une minute.</strong></li>
</ul>
<h2>D'autres signes à connaître</h2>
<p>Un AVC peut aussi se manifester par : une perte soudaine de la vision dans un œil, une céphalée d'une intensité inhabituelle, des vertiges soudains avec perte d'équilibre, ou un engourdissement soudain d'un membre ou d'une moitié du corps.</p>
<blockquote>« Dans un AVC, chaque minute perdue équivaut à la mort de 1,9 million de neurones. Time is brain. » — Neurologie clinique</blockquote>
<h2>Ce qu'il ne faut PAS faire</h2>
<p>N'attendez pas que les symptômes « passent seuls ». Ne donnez pas à manger ou à boire à la personne. Ne lui donnez pas d'aspirine sans avis médical (certains AVC sont d'origine hémorragique et l'aspirine aggraverait la situation). Allongez la victime sur le côté et attendez les secours.</p>`,
    },
    {
      title: 'Grossesse : les 5 examens incontournables du premier trimestre',
      slug: 'grossesse-5-examens-premier-trimestre',
      excerpt: "Prise de sang, échographie, bilan infectieux... La Dre Fatou Ndiaye détaille les examens à ne pas manquer lors des 3 premiers mois de grossesse.",
      category: 'Gynécologie',
      coverImage: 'https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?w=1200&q=80',
      author: 'Dr Fatou Ndiaye',
      isPublished: true,
      publishedAt: daysAgo(9),
      readTime: 5,
      content: `<p>La première consultation prénatale est un moment clé de votre grossesse. Idéalement réalisée avant la 10ème semaine d'aménorrhée (SA), elle permet de confirmer la grossesse, d'évaluer les risques et de planifier votre suivi. Voici les 5 examens essentiels à programmer dès le premier trimestre.</p>
<h2>1. L'échographie du premier trimestre (11-13 SA)</h2>
<p>Cette échographie est la plus importante de la grossesse. Elle permet de confirmer la vitalité et le nombre de fœtus, de dater précisément la grossesse, et surtout de mesurer la clarté nucale — un marqueur de dépistage de la trisomie 21. Elle se réalise idéalement entre 11 et 13 semaines et 6 jours d'aménorrhée.</p>
<h2>2. Le groupe sanguin et la rhésus</h2>
<p>Si votre groupe n'est pas connu, un prélèvement sanguin permet de le déterminer. En cas de rhésus négatif, une surveillance particulière sera mise en place pour prévenir les incompatibilités fœto-maternelles pouvant affecter les grossesses suivantes.</p>
<h2>3. Le bilan infectieux</h2>
<p>Plusieurs infections peuvent nuire au développement fœtal si elles surviennent pendant la grossesse. Les sérologies à réaliser incluent : rubéole, toxoplasmose, syphilis (TPHA-VDRL), hépatite B, et dépistage VIH (avec consentement). Une NFS complète et une recherche d'anémie sont également systématiques.</p>
<h2>4. La glycémie à jeun</h2>
<p>Un dépistage précoce du diabète gestationnel est recommandé chez les femmes à risque (antécédents familiaux, surpoids, âge supérieur à 35 ans, antécédent de macrosomie). Une glycémie normale au premier trimestre n'exclut pas l'apparition d'un diabète gestationnel au 2ème trimestre.</p>
<h2>5. L'examen clinique complet</h2>
<p>Poids, tension artérielle, examen du col utérin (frottis si non réalisé récemment), palpation abdominale et bilan bucco-dentaire font partie du bilan initial. N'oubliez pas : votre suivi dentaire est pris en charge à 100% pendant la grossesse — consultez votre dentiste dès le premier trimestre.</p>`,
    },
    {
      title: 'Migraine : distinguer la crise de la céphalée de tension',
      slug: 'migraine-distinguer-crise-cephalee-tension',
      excerpt: "Maux de tête persistants, nausées, sensibilité à la lumière... Comment savoir si vous faites une vraie migraine ? Les clés du diagnostic et les traitements disponibles.",
      category: 'Neurologie',
      coverImage: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?w=1200&q=80',
      author: 'Dr Ibrahim Touré',
      isPublished: true,
      publishedAt: daysAgo(4),
      readTime: 7,
      content: `<p>La migraine touche environ 12% de la population mondiale, avec une nette prédominance féminine (3 femmes pour 1 homme). Souvent confondue avec une simple « grosse tête », elle constitue pourtant la 3ème maladie la plus répandue dans le monde. Savoir la distinguer d'une céphalée de tension change radicalement sa prise en charge.</p>
<h2>La migraine : ses caractéristiques spécifiques</h2>
<p>Une migraine typique se présente comme :</p>
<ul>
<li>Une douleur unilatérale (d'un seul côté de la tête), pulsatile (battements), d'intensité modérée à sévère</li>
<li>Aggravée par l'activité physique habituelle (monter des escaliers, marcher)</li>
<li>Accompagnée de nausées et/ou vomissements</li>
<li>Avec une photophobie (sensibilité à la lumière) ET/OU une phonophobie (sensibilité aux sons)</li>
<li>Durée : 4 à 72 heures sans traitement</li>
</ul>
<p>Dans environ 30% des cas, la migraine est précédée d'une « aura » : troubles visuels en zigzag, fourmillements dans les doigts ou le visage, rarement troubles de la parole. L'aura dure 20 à 60 minutes.</p>
<h2>La céphalée de tension : ce qui la différencie</h2>
<p>La céphalée de tension est bilatérale, à type de pression ou de serrement (« casque »), d'intensité légère à modérée. Elle n'est pas aggravée par l'effort et n'entraîne généralement ni nausées ni vomissements. Elle peut durer de 30 minutes à plusieurs jours.</p>
<h2>Les traitements disponibles</h2>
<p><strong>En crise :</strong> Les anti-inflammatoires non stéroïdiens (ibuprofène) et le paracétamol sont efficaces en première intention si pris tôt. Pour les migraines modérées à sévères, les triptans (sur ordonnance) sont le traitement de référence. L'aspirine effervescente reste une option utile et peu coûteuse.</p>
<p><strong>Traitement de fond :</strong> Si vous avez plus de 3 crises invalidantes par mois, un traitement préventif quotidien peut être envisagé (bêtabloquants, antidépresseurs, antiépileptiques à faible dose). Discutez-en avec votre médecin ou un neurologue.</p>
<blockquote>Tenir un « journal de migraines » (date, durée, intensité, facteurs déclenchants) aide considérablement votre médecin à adapter votre traitement.</blockquote>`,
    },
    {
      title: 'Diabète de type 2 : peut-on inverser la maladie ?',
      slug: 'diabete-type-2-peut-on-inverser-maladie',
      excerpt: "Régime alimentaire, activité physique, perte de poids... De nouvelles études montrent qu'une rémission du diabète de type 2 est possible pour certains patients.",
      category: 'Prévention',
      coverImage: 'https://images.unsplash.com/photo-1505576399279-565b52d4ac71?w=1200&q=80',
      author: 'Dr Ibrahim Touré',
      isPublished: true,
      publishedAt: daysAgo(2),
      readTime: 6,
      content: `<p>Pendant longtemps, le diabète de type 2 était considéré comme une maladie inéluctablement progressive. Mais de nouvelles données scientifiques ont bouleversé cette vision : pour certains patients, une rémission — c'est-à-dire un retour à des glycémies normales sans traitement médicamenteux — est désormais possible.</p>
<h2>Qu'est-ce que la rémission du diabète de type 2 ?</h2>
<p>On parle de rémission lorsque l'HbA1c (hémoglobine glyquée) reste inférieure à 6,5% pendant au moins 3 mois, sans traitement antidiabétique. Cela ne signifie pas que le diabète est « guéri » définitivement, mais que la maladie est mise en pause, souvent plusieurs années.</p>
<h2>Qui peut bénéficier d'une rémission ?</h2>
<p>Les meilleures chances de rémission concernent les patients qui :</p>
<ul>
<li>Ont un diabète récent (moins de 6 ans de diagnostic)</li>
<li>Sont en surpoids ou obèses et parviennent à perdre 10 à 15% de leur poids corporel</li>
<li>N'ont pas encore développé de complications micro- ou macrovasculaires</li>
<li>Maintiennent une activité physique régulière et durable</li>
</ul>
<h2>Comment y parvenir ?</h2>
<p>L'étude DiRECT (menée au Royaume-Uni) a montré qu'une perte de poids de 15 kg ou plus conduisait à la rémission chez 86% des patients après 1 an. Les approches qui ont prouvé leur efficacité incluent : régime très basse calorie encadré médicalement, chirurgie bariatrique pour les cas d'obésité sévère, et programme structuré combinant alimentation équilibrée et activité physique d'endurance.</p>
<p><strong>Important :</strong> toute modification de votre traitement antidiabétique doit se faire sous supervision médicale stricte. N'arrêtez jamais votre traitement de votre propre initiative, même si vos glycémies s'améliorent. Parlez-en à votre médecin.</p>`,
    },
    {
      title: 'Santé de la femme : comprendre le cycle menstruel',
      slug: 'sante-femme-comprendre-cycle-menstruel',
      excerpt: "Cycle irrégulier, douleurs pelviennes, saignements abondants... La Dre Fatou Ndiaye explique ce qui est normal et quand consulter un spécialiste.",
      category: 'Gynécologie',
      author: 'Dr Fatou Ndiaye',
      isPublished: false,
      readTime: 5,
      content: `<p>Le cycle menstruel est un indicateur précieux de la santé générale de la femme. Pourtant, de nombreuses femmes ne connaissent pas vraiment les mécanismes qui régissent leur cycle, ni les signes qui doivent alerter.</p>
<h2>Un cycle normal : qu'est-ce que c'est ?</h2>
<p>Un cycle menstruel dure en moyenne 28 jours, mais peut varier normalement de 21 à 35 jours. Les règles durent de 2 à 7 jours, avec un flux allant de 30 à 80 mL au total. Ces chiffres varient d'une femme à l'autre — ce qui compte, c'est la régularité de votre propre cycle.</p>
<h2>Quand consulter ?</h2>
<ul>
<li>Règles très abondantes (changer de protection toutes les heures pendant plusieurs heures)</li>
<li>Douleurs pelviennes invalidantes empêchant les activités quotidiennes</li>
<li>Saignements en dehors des règles ou après un rapport sexuel</li>
<li>Cycles trop courts (moins de 21 jours) ou trop longs (plus de 35 jours)</li>
<li>Absence de règles pendant plus de 3 mois (en dehors d'une grossesse)</li>
</ul>
<p>Ces symptômes peuvent indiquer une endométriose, des fibromes utérins, un syndrome des ovaires polykystiques (SOPK), ou d'autres pathologies traitables. Plus tôt le diagnostic est posé, meilleures sont les chances de préserver la fertilité et la qualité de vie.</p>`,
    },
  ];

  const blogPosts = await BlogPost.insertMany(BLOG_POSTS_DATA);
  const publishedCount = BLOG_POSTS_DATA.filter(p => p.isPublished).length;
  console.log(`📝 ${blogPosts.length} articles de blog créés (${publishedCount} publiés, ${blogPosts.length - publishedCount} brouillon)`);

  // ── Chambres + Hospitalisations ──────────────────────────────────────────────
  const admDaysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

  // Chambres par service (avec lits)
  const roomsData = [
    // Cardiologie — 3 chambres
    { number: '101',   department: deptMap['cardio'],    floor: '1er étage',  type: 'standard',    status: 'available',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }] },
    { number: '102',   department: deptMap['cardio'],    floor: '1er étage',  type: 'standard',    status: 'available',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }] },
    { number: 'CC-1',  department: deptMap['cardio'],    floor: '1er étage',  type: 'icu',         status: 'available',  notes: 'Unité de soins intensifs coronaires',
      beds: [{ number: 'A', status: 'available' }] },
    // Pédiatrie — 2 chambres
    { number: '201',   department: deptMap['pediatric'], floor: '2ème étage', type: 'standard',    status: 'available',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }, { number: 'C', status: 'available' }] },
    { number: '202',   department: deptMap['pediatric'], floor: '2ème étage', type: 'observation', status: 'reserved',   notes: 'Réservée chirurgie J+1',
      beds: [{ number: 'A', status: 'reserved' }, { number: 'B', status: 'reserved' }] },
    // Gynécologie — 2 chambres
    { number: '301',   department: deptMap['gyno'],      floor: '3ème étage', type: 'private',     status: 'available',
      beds: [{ number: 'A', status: 'available' }] },
    { number: 'MAT-1', department: deptMap['gyno'],      floor: '3ème étage', type: 'maternity',   status: 'available',  notes: 'Salle de naissance',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }] },
    // Médecine générale — 3 chambres
    { number: '401',   department: deptMap['general'],   floor: '4ème étage', type: 'standard',    status: 'available',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }, { number: 'C', status: 'available' }, { number: 'D', status: 'available' }] },
    { number: '402',   department: deptMap['general'],   floor: '4ème étage', type: 'standard',    status: 'maintenance', notes: 'Rénovation électrique — reprises J+3',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }, { number: 'C', status: 'available' }] },
    { number: '403',   department: deptMap['general'],   floor: '4ème étage', type: 'standard',    status: 'available',
      beds: [{ number: 'A', status: 'available' }, { number: 'B', status: 'available' }, { number: 'C', status: 'available' }] },
  ];

  const rooms = await Room.insertMany(roomsData);
  const roomByNum = Object.fromEntries(rooms.map(r => [r.number, r]));

  // Admissions avec roomRef
  const admissionsData = [
    // 0 — Awa Sarr → Cardiologie ch.101 lit A — en soins (depuis urgences)
    {
      patient:         patients[0].patient._id,
      doctor:          doctors[0].doctor._id,
      department:      deptMap['cardio'],
      room:            '101 — Lit A',
      roomRef:         roomByNum['101']._id,
      bedNumber:       'A',
      admissionDate:   admDaysAgo(5),
      status:          'in-care',
      motif:           'Insuffisance cardiaque décompensée avec dyspnée d\'effort',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '145/90', heartRate: 98, temperature: 37.2, oxygenSaturation: 92, weight: 68 },
      notes:           'Patiente connue pour cardiopathie dilatée. Augmentation du traitement diurétique. Furosémide IV 80 mg/j.',
      createdBy:       admin._id,
    },
    // 1 — Cheikh Ndiaye → Médecine générale ch.401 lit A — admis (depuis consultation)
    {
      patient:         patients[1].patient._id,
      doctor:          doctors[3].doctor._id,
      department:      deptMap['general'],
      room:            '401 — Lit A',
      roomRef:         roomByNum['401']._id,
      bedNumber:       'A',
      admissionDate:   admDaysAgo(2),
      status:          'admitted',
      motif:           'Pneumonie communautaire avec fièvre à 39,8°C',
      admissionSource: 'consultation',
      vitals: { bloodPressure: '118/72', heartRate: 105, temperature: 39.8, oxygenSaturation: 94 },
      notes:           'Antibiothérapie IV Amoxicilline-clavulanate initiée. NFS + CRP en cours.',
      createdBy:       admin._id,
    },
    // 2 — Ibrahima Baldé → Cardiologie ch.102 lit A — sorti (chambre libérée)
    {
      patient:         patients[3].patient._id,
      doctor:          doctors[0].doctor._id,
      department:      deptMap['cardio'],
      room:            '102 — Lit A',
      roomRef:         roomByNum['102']._id,
      bedNumber:       'A',
      admissionDate:   admDaysAgo(8),
      dischargeDate:   admDaysAgo(1),
      status:          'discharged',
      motif:           'Syndrome coronarien aigu — NSTEMI',
      diagnosis:       'NSTEMI — Angioplastie coronaire réussie (stent actif LAD)',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '160/95', heartRate: 88, temperature: 36.9, oxygenSaturation: 96 },
      notes:           'Cathétérisme J2 : sténose 90% IVA. Stent posé. Suite suites simples.',
      dischargeNotes:  'Sortie à domicile avec double antiagrégation (Aspirine + Ticagrelor). Suivi cardio à J30.',
      createdBy:       admin._id,
    },
    // 3 — Bineta Fall → Gynécologie ch.301 lit A — admise (orientée depuis urgences → GEU)
    {
      patient:         patients[2].patient._id,
      doctor:          doctors[2].doctor._id,
      department:      deptMap['gyno'],
      room:            '301 — Lit A',
      roomRef:         roomByNum['301']._id,
      bedNumber:       'A',
      admissionDate:   admDaysAgo(1),
      status:          'admitted',
      motif:           'Grossesse extra-utérine rompue — trompe droite, orientation urgences',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '102/68', heartRate: 114, temperature: 37.1, oxygenSaturation: 97, weight: 58 },
      notes:           'Échographie : épanchement intra-péritonéal, masse annexielle droite 4 cm. Bloc opératoire urgence.',
      createdBy:       admin._id,
    },
    // 4 — Mariama Cissé → Pédiatrie ch.201 lit A — en soins (depuis urgences)
    {
      patient:         patients[4].patient._id,
      doctor:          doctors[1].doctor._id,
      department:      deptMap['pediatric'],
      room:            '201 — Lit A',
      roomRef:         roomByNum['201']._id,
      bedNumber:       'A',
      admissionDate:   admDaysAgo(3),
      status:          'in-care',
      motif:           'Paludisme grave avec anémie sévère (Hb 5,8 g/dL)',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '100/60', heartRate: 120, temperature: 40.1, oxygenSaturation: 93 },
      notes:           'Artésunate IV débuté. Transfusion CG 1 culot réalisée J1 — Hb remontée à 7,2. Parents informés.',
      createdBy:       admin._id,
    },
  ];

  const admissions = await Admission.insertMany(admissionsData);

  // Assigner les lits occupés (positional $ operator)
  await Promise.all([
    // 101 — Awa Sarr → lit A → partial
    Room.updateOne(
      { _id: roomByNum['101']._id, 'beds.number': 'A' },
      { $set: { 'beds.$.status': 'occupied', 'beds.$.currentAdmission': admissions[0]._id, status: 'partial' } }
    ),
    // 401 — Cheikh Ndiaye → lit A → partial
    Room.updateOne(
      { _id: roomByNum['401']._id, 'beds.number': 'A' },
      { $set: { 'beds.$.status': 'occupied', 'beds.$.currentAdmission': admissions[1]._id, status: 'partial' } }
    ),
    // 301 — Bineta Fall → lit A → full (chambre 1 lit)
    Room.updateOne(
      { _id: roomByNum['301']._id, 'beds.number': 'A' },
      { $set: { 'beds.$.status': 'occupied', 'beds.$.currentAdmission': admissions[3]._id, status: 'full' } }
    ),
    // 201 — Mariama Cissé → lit A → partial
    Room.updateOne(
      { _id: roomByNum['201']._id, 'beds.number': 'A' },
      { $set: { 'beds.$.status': 'occupied', 'beds.$.currentAdmission': admissions[4]._id, status: 'partial' } }
    ),
    // 102 — Ibrahima Baldé sorti → lit reste disponible, room reste 'available'
  ]);

  console.log(`🛏️  ${rooms.length} chambres créées · 🏥 ${admissions.length} hospitalisations (4 actives, 1 sortie)`);

  // 17 bis. Bureau des entrées : dossiers d'admission ─────────────────────────
  // Trois situations typiques du guichet : une entrée programmée dont l'acompte
  // est partiellement versé, une urgence à régulariser, et un dossier déjà admis
  // rattaché à une hospitalisation réelle.
  const ipmSonatel = await Insurer.findOne({ code: 'IPMSON' });
  const admReqDays = (n: number) => new Date(Date.now() + n * 86400_000);

  const admissionRequests = await AdmissionRequest.create([
    {
      requestNumber: 'ADM-2026-0001',
      patient:    patients[6].patient._id,          // Rokhaya Mbaye — IPM Sonatel
      department: deptMap['gyno'],
      doctor:     doctors[2].doctor._id,
      type:       'programmee',
      origin:     'consultation',
      status:     'approved',
      plannedDate: admReqDays(2),
      motif:      'Césarienne programmée à 39 semaines',
      diagnosis:  'Utérus bicicatriciel',
      expectedDays: 4,
      insurer:      ipmSonatel?._id,
      coverageRate: 80,
      depositRequired: 150_000,
      depositPaid:     0,
      formalities: { identityVerified: true, consentSigned: true, insuranceVerified: true, depositSettled: false },
      accompanyingPerson: { name: 'Modou Mbaye', phone: '+221776104499', relationship: 'Époux' },
      roomRef:   roomByNum['MAT-1']?._id,
      notes:     'Prévoir pédiatre en salle. Acompte à encaisser avant l\'entrée.',
      approvedBy: admin._id,
      approvedAt: new Date(Date.now() - 2 * 3600_000),
      createdBy:  admin._id,
    },
    {
      requestNumber: 'ADM-2026-0002',
      patient:    patients[3].patient._id,          // Ibrahima Baldé — IPRES
      department: deptMap['general'],
      doctor:     doctors[3].doctor._id,
      type:       'urgence',
      origin:     'urgences',
      status:     'pending',
      plannedDate: new Date(),
      motif:      'Décompensation diabétique — surveillance 48 h',
      expectedDays: 2,
      depositRequired: 50_000,
      depositPaid:     0,
      formalities: { identityVerified: true, consentSigned: false, insuranceVerified: false, depositSettled: false },
      notes:      'Entré par les urgences : formalités à régulariser auprès de la famille.',
      createdBy:  admin._id,
    },
    {
      requestNumber: 'ADM-2026-0003',
      patient:    patients[1].patient._id,          // Cheikh Ndiaye — déjà hospitalisé
      department: deptMap['general'],
      doctor:     doctors[3].doctor._id,
      type:       'programmee',
      origin:     'consultation',
      status:     'admitted',
      plannedDate: new Date(Date.now() - 2 * 86400_000),
      motif:      'Bilan et équilibration du traitement antidiabétique',
      expectedDays: 3,
      depositRequired: 0,
      depositPaid:     0,
      formalities: { identityVerified: true, consentSigned: true, insuranceVerified: true, depositSettled: true },
      admission:  admissions[1]._id,
      admittedAt: admissions[1].admissionDate,
      roomRef:    roomByNum['401']?._id,
      bedNumber:  'A',
      createdBy:  admin._id,
    },
  ]);

  console.log(`📝 ${admissionRequests.length} dossiers d'admission créés (1 validé, 1 à régulariser, 1 admis)`);

  // ── Personnel soignant (infirmier·ère·s + secrétaire) ────────────────────────
  const nurseRole     = roleMap['nurse'];
  const secretaryRole = roleMap['secretary'];
  const driverRole    = roleMap['driver'];

  const STAFF_DATA = [
    { firstName: 'Aminata', lastName: 'Dieng',  email: 'a.dieng@medicare.sn',  roleRef: nurseRole,     phone: '+221771234560', position: "Infirmier(ère)" },
    { firstName: 'Mamadou', lastName: 'Kane',   email: 'm.kane@medicare.sn',   roleRef: nurseRole,     phone: '+221771234561', position: "Infirmier(ère)" },
    { firstName: 'Seynabou',lastName: 'Ba',     email: 's.ba@medicare.sn',     roleRef: nurseRole,     phone: '+221771234562', position: "Infirmier(ère)" },
    { firstName: 'Coumba',  lastName: 'Faye',   email: 'c.faye@medicare.sn',   roleRef: secretaryRole, phone: '+221771234563', position: 'Secrétaire médical(e)' },
    { firstName: 'Oumar',   lastName: 'Mboup',  email: 'o.mboup@medicare.sn',  roleRef: driverRole,    phone: '+221771234564', position: 'Chauffeur',         driverLicense: { number: 'DKR-B-2020-045789',  category: 'BC', expiryDate: new Date('2027-06-15') } },
    { firstName: 'Pape',    lastName: 'Diatta', email: 'p.diatta@medicare.sn', roleRef: driverRole,    phone: '+221771234565', position: "Ambulancier(ère)", driverLicense: { number: 'DKR-BC-2019-032156', category: 'BC', expiryDate: new Date('2025-12-31') } },
  ];
  const staffMembers: (typeof User.prototype)[] = [];
  for (const s of STAFF_DATA) {
    staffMembers.push(await User.create({
      firstName: s.firstName, lastName: s.lastName, email: s.email,
      password: 'Staff@2026!', role: 'staff', roleRef: s.roleRef, phone: s.phone, isActive: true,
      position: (s as any).position, driverLicense: (s as any).driverLicense,
    }));
  }
  console.log(`👩‍⚕️  ${staffMembers.length} membres du personnel créés (mot de passe : Staff@2026!)`);

  // 16. Approvisionnement (Fournisseurs, Stock général, Commandes) ─────────────

  const SUPPLIERS_DATA = [
    { name: 'Sénégal Bureau Plus',    contactName: 'Cheikh Diouf',   phone: '+221338234567', email: 'contact@senegalbureauplus.sn', address: 'Zone Industrielle, Dakar' },
    { name: 'MedEquip Afrique',       contactName: 'Fatou Sow',      phone: '+221338765432', email: 'commercial@medequip-afrique.com', address: 'Liberté 6, Dakar' },
    { name: 'Hygiène Pro Sénégal',    contactName: 'Ousmane Kane',   phone: '+221776543210', email: 'ventes@hygienepro.sn', address: 'Rufisque, Dakar' },
    { name: 'Dakar Matériel Médical', contactName: 'Aminata Diallo', phone: '+221773456789', email: 'dmm@dakarmedical.sn', address: 'Sacré-Cœur, Dakar' },
  ];

  const suppliers = await Supplier.insertMany(SUPPLIERS_DATA);
  const supMap    = Object.fromEntries(suppliers.map(s => [s.name, s]));
  console.log(`🚚 ${suppliers.length} fournisseurs créés`);

  const SUPPLY_ITEMS_DATA = [
    { name: "Gants d'examen latex (taille M)", reference: 'GAN-M',       category: 'consommable_medical' as const, unit: 'boîte',   alertThreshold: 20, currentStock: 45, unitCostPrice: 3500   },
    { name: 'Seringues 5 mL',                  reference: 'SER-5ML',     category: 'consommable_medical' as const, unit: 'boîte',   alertThreshold: 15, currentStock: 8,  unitCostPrice: 6000   },
    { name: 'Compresses stériles 10x10',       reference: 'CMP-10',      category: 'consommable_medical' as const, unit: 'paquet',  alertThreshold: 25, currentStock: 60, unitCostPrice: 1500   },
    { name: 'Masques chirurgicaux 3 plis',     reference: 'MSK-3P',      category: 'consommable_medical' as const, unit: 'boîte',   alertThreshold: 30, currentStock: 12, unitCostPrice: 2500   },
    { name: 'Tensiomètre électronique',        reference: 'TEN-ELEC',    category: 'materiel'            as const, unit: 'unité',   alertThreshold: 3,  currentStock: 6,  unitCostPrice: 35000  },
    { name: 'Lit médicalisé électrique',        reference: 'LIT-ELEC',    category: 'materiel'            as const, unit: 'unité',   alertThreshold: 2,  currentStock: 1,  unitCostPrice: 450000 },
    { name: 'Ramette papier A4',               reference: 'PAP-A4',      category: 'fourniture_bureau'   as const, unit: 'ramette', alertThreshold: 10, currentStock: 25, unitCostPrice: 2500   },
    { name: 'Cartouche imprimante HP 305',     reference: 'CART-HP305',  category: 'fourniture_bureau'   as const, unit: 'unité',   alertThreshold: 5,  currentStock: 3,  unitCostPrice: 18000  },
    { name: 'Draps housse lit hôpital',        reference: 'DRP-HOP',     category: 'linge_hygiene'       as const, unit: 'unité',   alertThreshold: 20, currentStock: 50, unitCostPrice: 4500   },
    { name: 'Savon antiseptique liquide',      reference: 'SAV-ANTI',    category: 'linge_hygiene'       as const, unit: 'litre',   alertThreshold: 15, currentStock: 40, unitCostPrice: 3000   },
  ];

  const supplyItems = await SupplyItem.insertMany(SUPPLY_ITEMS_DATA);
  const itemMap      = Object.fromEntries(supplyItems.map(i => [i.name, i]));
  console.log(`📦 ${supplyItems.length} articles de stock général créés (${supplyItems.filter(i => i.currentStock <= i.alertThreshold).length} en alerte)`);

  // Commandes fournisseurs — une par statut du workflow
  const poItem = (name: string, quantityOrdered: number, quantityReceived: number, unitPrice: number) => ({
    item: itemMap[name]._id, quantityOrdered, quantityReceived, unitPrice,
  });

  const po1Items = [poItem('Ramette papier A4', 20, 0, 2500), poItem('Cartouche imprimante HP 305', 5, 0, 18000)];
  const po2Items = [poItem('Tensiomètre électronique', 3, 0, 35000)];
  const po3Items = [poItem("Gants d'examen latex (taille M)", 30, 30, 3500), poItem('Seringues 5 mL', 20, 0, 6000), poItem('Masques chirurgicaux 3 plis', 25, 0, 2500)];
  const po4Items = [poItem('Draps housse lit hôpital', 50, 50, 4500), poItem('Savon antiseptique liquide', 40, 40, 3000)];

  const sumTotal = (items: { quantityOrdered: number; unitPrice: number }[]) =>
    items.reduce((s, i) => s + i.quantityOrdered * i.unitPrice, 0);

  const purchaseOrders = await PurchaseOrder.insertMany([
    { orderNumber: 'BC-2026-0001', supplier: supMap['Sénégal Bureau Plus']._id,    items: po1Items, status: 'draft',              totalAmount: sumTotal(po1Items), orderDate: daysAgo(2),  createdBy: admin._id },
    { orderNumber: 'BC-2026-0002', supplier: supMap['MedEquip Afrique']._id,       items: po2Items, status: 'sent',               totalAmount: sumTotal(po2Items), orderDate: daysAgo(7),  expectedDate: daysFromNow(7), createdBy: admin._id },
    { orderNumber: 'BC-2026-0003', supplier: supMap['Dakar Matériel Médical']._id, items: po3Items, status: 'partially_received', totalAmount: sumTotal(po3Items), orderDate: daysAgo(12), expectedDate: daysAgo(2), createdBy: admin._id },
    { orderNumber: 'BC-2026-0004', supplier: supMap['Hygiène Pro Sénégal']._id,    items: po4Items, status: 'received',           totalAmount: sumTotal(po4Items), orderDate: daysAgo(20), expectedDate: daysAgo(10), receivedDate: daysAgo(9), createdBy: admin._id },
  ]);
  console.log(`🧾 ${purchaseOrders.length} commandes fournisseurs créées (1 brouillon, 1 envoyée, 1 partielle, 1 réceptionnée)`);

  // Mouvements de stock : stock initial (net des réceptions déjà comptées dans currentStock) + réceptions des commandes reçues/partielles
  const receivedQtyByItem: Record<string, number> = {};
  for (const it of [...po3Items, ...po4Items]) {
    if (it.quantityReceived > 0) {
      const key = it.item.toString();
      receivedQtyByItem[key] = (receivedQtyByItem[key] || 0) + it.quantityReceived;
    }
  }

  const initialStockMovements = supplyItems.map(i => ({
    item:        i._id,
    type:        'entry' as const,
    quantity:    i.currentStock - (receivedQtyByItem[i._id.toString()] || 0),
    reason:      'Stock initial',
    performedBy: admin._id,
    createdAt:   daysAgo(60),
  }));

  const receptionMovements = [
    { item: itemMap["Gants d'examen latex (taille M)"]._id, type: 'entry' as const, quantity: 30, reason: 'Réception commande', reference: 'BC-2026-0003', performedBy: admin._id, createdAt: daysAgo(2) },
    { item: itemMap['Draps housse lit hôpital']._id,        type: 'entry' as const, quantity: 50, reason: 'Réception commande', reference: 'BC-2026-0004', performedBy: admin._id, createdAt: daysAgo(9) },
    { item: itemMap['Savon antiseptique liquide']._id,      type: 'entry' as const, quantity: 40, reason: 'Réception commande', reference: 'BC-2026-0004', performedBy: admin._id, createdAt: daysAgo(9) },
  ];

  await SupplyMovement.insertMany([...initialStockMovements, ...receptionMovements]);

  // ── Planning & Gardes — 2 semaines ───────────────────────────────────────────
  const getMondayOf = (d: Date): Date => {
    const r = new Date(d); r.setHours(0, 0, 0, 0);
    const day = r.getDay();
    r.setDate(r.getDate() - (day === 0 ? 6 : day - 1));
    return r;
  };
  const addD = (d: Date, n: number): Date => {
    const r = new Date(d); r.setDate(r.getDate() + n); return r;
  };

  const mon1 = getMondayOf(new Date());    // lundi semaine courante
  const mon2 = addD(mon1, 7);             // lundi semaine suivante

  const [dr0, dr1, dr2, dr3] = doctors.map(d => d.user._id);
  const [nu0, nu1, nu2, nu3] = staffMembers.map(s => s._id);
  const cardioId    = deptMap['cardio'];
  const pediatricId = deptMap['pediatric'];
  const gynoId      = deptMap['gyno'];
  const generalId   = deptMap['general'];

  type ST = 'garde' | 'consultation' | 'astreinte' | 'repos';

  const mk = (
    staffId: mongoose.Types.ObjectId,
    staffRole: 'doctor' | 'staff',
    weekStart: Date,
    dayOffset: number,
    type: ST,
    start: string,
    end: string,
    deptId?: mongoose.Types.ObjectId,
  ) => ({
    staff:      staffId,
    staffRole,
    department: deptId,
    date:       addD(weekStart, dayOffset),
    startTime:  type === 'repos' ? '00:00' : start,
    endTime:    type === 'repos' ? '23:59' : end,
    type,
    createdBy:  admin._id,
  });

  const shifts = [
    // ──────────────────────────────────────────────────────────
    // SEMAINE 1 (courante)
    // ──────────────────────────────────────────────────────────

    // Dr. Aïssatou Diallo — Cardiologie
    // Lun,Mar,Jeu,Ven = consultation ; Mer = garde ; Sam = repos
    ...([0,1,3,4] as const).map(d => mk(dr0,'doctor',mon1,d,'consultation','08:00','17:00',cardioId)),
    mk(dr0,'doctor',mon1,2,'garde','07:00','19:00',cardioId),
    mk(dr0,'doctor',mon1,5,'repos','',''),

    // Dr. Moussa Sow — Pédiatrie
    // Lun,Mar,Mer,Ven = consultation ; Jeu = garde ; Sam = astreinte
    ...([0,1,2,4] as const).map(d => mk(dr1,'doctor',mon1,d,'consultation','08:00','16:00',pediatricId)),
    mk(dr1,'doctor',mon1,3,'garde','07:00','19:00',pediatricId),
    mk(dr1,'doctor',mon1,5,'astreinte','08:00','20:00',pediatricId),

    // Dr. Fatou Ndiaye — Gynécologie
    // Mar,Mer,Jeu = consultation ; Ven = repos ; Sam = garde
    ...([1,2,3] as const).map(d => mk(dr2,'doctor',mon1,d,'consultation','09:00','17:00',gynoId)),
    mk(dr2,'doctor',mon1,4,'repos','',''),
    mk(dr2,'doctor',mon1,5,'garde','08:00','20:00',gynoId),

    // Dr. Ibrahim Touré — Médecine générale
    // Lun-Ven = consultation ; Sam = consultation demi-journée
    ...([0,1,2,3,4] as const).map(d => mk(dr3,'doctor',mon1,d,'consultation','08:00','17:00',generalId)),
    mk(dr3,'doctor',mon1,5,'consultation','08:00','13:00',generalId),

    // Aminata Dieng — Infirmière chef
    // Lun,Mar,Mer = garde matin ; Jeu,Ven = repos ; Sam,Dim = garde longue
    ...([0,1,2] as const).map(d => mk(nu0,'staff',mon1,d,'garde','07:00','15:00')),
    mk(nu0,'staff',mon1,3,'repos','',''),
    mk(nu0,'staff',mon1,4,'repos','',''),
    ...([5,6] as const).map(d => mk(nu0,'staff',mon1,d,'garde','07:00','19:00')),

    // Mamadou Kane — Infirmier
    // Lun,Mar = repos ; Mer,Jeu,Ven = garde matin ; Sam = astreinte
    mk(nu1,'staff',mon1,0,'repos','',''),
    mk(nu1,'staff',mon1,1,'repos','',''),
    ...([2,3,4] as const).map(d => mk(nu1,'staff',mon1,d,'garde','07:00','15:00')),
    mk(nu1,'staff',mon1,5,'astreinte','08:00','20:00'),

    // Seynabou Ba — Infirmière (équipe après-midi)
    // Lun-Jeu = garde après-midi/soir ; Ven,Sam = repos
    ...([0,1,2,3] as const).map(d => mk(nu2,'staff',mon1,d,'garde','15:00','23:00')),
    mk(nu2,'staff',mon1,4,'repos','',''),
    mk(nu2,'staff',mon1,5,'repos','',''),

    // Coumba Faye — Secrétaire médicale
    // Lun-Ven = horaires bureau ; Sam = demi-journée
    ...([0,1,2,3,4] as const).map(d => mk(nu3,'staff',mon1,d,'consultation','08:00','17:00')),
    mk(nu3,'staff',mon1,5,'consultation','08:00','13:00'),

    // ──────────────────────────────────────────────────────────
    // SEMAINE 2 (suivante) — rotation décalée
    // ──────────────────────────────────────────────────────────

    // Dr. Diallo — Lun = garde ; Mar-Ven = consultation ; Sam = astreinte
    mk(dr0,'doctor',mon2,0,'garde','07:00','19:00',cardioId),
    ...([1,2,3,4] as const).map(d => mk(dr0,'doctor',mon2,d,'consultation','08:00','17:00',cardioId)),
    mk(dr0,'doctor',mon2,5,'astreinte','08:00','14:00',cardioId),

    // Dr. Sow — Mar = garde ; Lun,Mer,Jeu,Ven = consultation ; Sam = repos
    mk(dr1,'doctor',mon2,1,'garde','07:00','19:00',pediatricId),
    ...([0,2,3,4] as const).map(d => mk(dr1,'doctor',mon2,d,'consultation','08:00','16:00',pediatricId)),
    mk(dr1,'doctor',mon2,5,'repos','',''),

    // Dr. Ndiaye — Mer = garde ; Lun,Mar,Ven = consultation ; Jeu,Sam = repos
    mk(dr2,'doctor',mon2,2,'garde','08:00','20:00',gynoId),
    ...([0,1,4] as const).map(d => mk(dr2,'doctor',mon2,d,'consultation','09:00','17:00',gynoId)),
    mk(dr2,'doctor',mon2,3,'repos','',''),
    mk(dr2,'doctor',mon2,5,'repos','',''),

    // Dr. Touré — même pattern semaine 2
    ...([0,1,2,3,4] as const).map(d => mk(dr3,'doctor',mon2,d,'consultation','08:00','17:00',generalId)),
    mk(dr3,'doctor',mon2,5,'consultation','08:00','13:00',generalId),

    // Aminata — rotation : Lun,Mar = repos ; Mer-Ven = garde ; Sam = astreinte
    mk(nu0,'staff',mon2,0,'repos','',''),
    mk(nu0,'staff',mon2,1,'repos','',''),
    ...([2,3,4] as const).map(d => mk(nu0,'staff',mon2,d,'garde','07:00','15:00')),
    mk(nu0,'staff',mon2,5,'astreinte','08:00','20:00'),

    // Mamadou — rotation : Lun-Mer = garde ; Jeu,Ven = repos ; Sam,Dim = garde longue
    ...([0,1,2] as const).map(d => mk(nu1,'staff',mon2,d,'garde','07:00','15:00')),
    mk(nu1,'staff',mon2,3,'repos','',''),
    mk(nu1,'staff',mon2,4,'repos','',''),
    ...([5,6] as const).map(d => mk(nu1,'staff',mon2,d,'garde','07:00','19:00')),

    // Seynabou — rotation : Lun = repos ; Mar-Ven = garde soir ; Sam = repos
    mk(nu2,'staff',mon2,0,'repos','',''),
    ...([1,2,3,4] as const).map(d => mk(nu2,'staff',mon2,d,'garde','15:00','23:00')),
    mk(nu2,'staff',mon2,5,'repos','',''),

    // Coumba — même pattern
    ...([0,1,2,3,4] as const).map(d => mk(nu3,'staff',mon2,d,'consultation','08:00','17:00')),
    mk(nu3,'staff',mon2,5,'consultation','08:00','13:00'),
  ];

  await Shift.insertMany(shifts);
  console.log(`📋 ${shifts.length} gardes créées sur 2 semaines (semaine courante + suivante)`);

  // 17. Soins infirmiers (Constantes, Soins/tâches, Transmissions) ─────────────

  const hoursAgo  = (n: number) => new Date(Date.now() - n * 3600 * 1000);
  const hoursFrom = (n: number) => new Date(Date.now() + n * 3600 * 1000);

  const [nurseAminata, nurseMamadou, nurseSeynabou] = staffMembers;
  const admCardio   = admissions[0]; // Awa Sarr — en soins
  const admGeneral  = admissions[1]; // Cheikh Ndiaye — admis
  const admGyno     = admissions[3]; // Bineta Fall — admise
  const admPediatric = admissions[4]; // Mariama Cissé — en soins

  const vitalSignsData = [
    // Awa Sarr (cardio) — surveillance rapprochée, SpO2 en amélioration progressive
    { admission: admCardio._id,    recordedAt: hoursAgo(18), bloodPressure: '145/90', heartRate: 98,  temperature: 37.2, oxygenSaturation: 92, respiratoryRate: 22, painLevel: 2, recordedBy: nurseAminata._id, notes: 'Dyspnée légère au repos.' },
    { admission: admCardio._id,    recordedAt: hoursAgo(12), bloodPressure: '138/86', heartRate: 92,  temperature: 37.0, oxygenSaturation: 94, respiratoryRate: 20, painLevel: 1, recordedBy: nurseSeynabou._id },
    { admission: admCardio._id,    recordedAt: hoursAgo(4),  bloodPressure: '130/82', heartRate: 88,  temperature: 36.8, oxygenSaturation: 95, respiratoryRate: 18, painLevel: 1, recordedBy: nurseAminata._id, notes: 'Amélioration sous diurétique IV.' },

    // Cheikh Ndiaye (pneumonie) — fièvre en décroissance
    { admission: admGeneral._id,   recordedAt: hoursAgo(20), bloodPressure: '118/72', heartRate: 105, temperature: 39.8, oxygenSaturation: 94, respiratoryRate: 24, recordedBy: nurseMamadou._id, notes: 'Pic fébrile, paracétamol administré.' },
    { admission: admGeneral._id,   recordedAt: hoursAgo(8),  bloodPressure: '120/76', heartRate: 96,  temperature: 38.4, oxygenSaturation: 95, respiratoryRate: 21, recordedBy: nurseMamadou._id },
    { admission: admGeneral._id,   recordedAt: hoursAgo(2),  bloodPressure: '116/74', heartRate: 89,  temperature: 37.5, oxygenSaturation: 96, respiratoryRate: 19, recordedBy: nurseSeynabou._id },

    // Bineta Fall (GEU rompue, pré/post-op)
    { admission: admGyno._id,      recordedAt: hoursAgo(10), bloodPressure: '102/68', heartRate: 114, temperature: 37.1, oxygenSaturation: 97, painLevel: 6, recordedBy: nurseAminata._id, notes: 'Douleur abdominale vive avant bloc.' },
    { admission: admGyno._id,      recordedAt: hoursAgo(3),  bloodPressure: '110/70', heartRate: 96,  temperature: 37.4, oxygenSaturation: 98, painLevel: 3, recordedBy: nurseSeynabou._id, notes: 'Post-opératoire, douleur soulagée sous antalgiques.' },

    // Mariama Cissé (paludisme grave, enfant)
    { admission: admPediatric._id, recordedAt: hoursAgo(16), bloodPressure: '100/60', heartRate: 120, temperature: 40.1, oxygenSaturation: 93, bloodGlucose: 4.2, recordedBy: nurseMamadou._id, notes: 'Hyperthermie, enveloppement frais + paracétamol.' },
    { admission: admPediatric._id, recordedAt: hoursAgo(6),  bloodPressure: '98/62',  heartRate: 110, temperature: 38.6, oxygenSaturation: 95, bloodGlucose: 4.8, recordedBy: nurseAminata._id },
  ];

  await VitalSign.insertMany(vitalSignsData);
  console.log(`💓 ${vitalSignsData.length} relevés de constantes créés`);

  const careTasksData = [
    // Awa Sarr
    { admission: admCardio._id,    type: 'medicament',   label: 'Furosémide 80 mg IV',                 scheduledAt: hoursAgo(6),  status: 'fait',     completedAt: hoursAgo(6),  completedBy: nurseAminata._id,  createdBy: admin._id },
    { admission: admCardio._id,    type: 'mobilisation', label: 'Lever au fauteuil 15 min',             scheduledAt: hoursAgo(2),  status: 'fait',     completedAt: hoursAgo(2),  completedBy: nurseSeynabou._id, createdBy: admin._id },
    { admission: admCardio._id,    type: 'medicament',   label: 'Furosémide 80 mg IV',                 scheduledAt: hoursFrom(2), status: 'planifie', createdBy: admin._id },
    { admission: admCardio._id,    type: 'autre',        label: 'Surveillance scope + diurèse/24h',     scheduledAt: hoursFrom(6), status: 'planifie', createdBy: admin._id },

    // Cheikh Ndiaye
    { admission: admGeneral._id,   type: 'medicament',   label: 'Amoxicilline-clavulanate 1g IV',       scheduledAt: hoursAgo(4),  status: 'fait',     completedAt: hoursAgo(4),  completedBy: nurseMamadou._id,  createdBy: admin._id },
    { admission: admGeneral._id,   type: 'medicament',   label: 'Amoxicilline-clavulanate 1g IV',       scheduledAt: hoursAgo(1),  status: 'manque',   createdBy: admin._id },
    { admission: admGeneral._id,   type: 'hygiene',      label: 'Toilette complète',                    scheduledAt: hoursFrom(3), status: 'planifie', createdBy: admin._id },

    // Bineta Fall
    { admission: admGyno._id,      type: 'perfusion',    label: 'Sérum physiologique 500 mL',           scheduledAt: hoursAgo(3),  status: 'fait',     completedAt: hoursAgo(3),  completedBy: nurseSeynabou._id, createdBy: admin._id },
    { admission: admGyno._id,      type: 'pansement',    label: 'Réfection pansement cicatrice',        scheduledAt: hoursFrom(1), status: 'planifie', createdBy: admin._id },
    { admission: admGyno._id,      type: 'medicament',   label: 'Antalgique palier 2',                   scheduledAt: hoursFrom(4), status: 'planifie', createdBy: admin._id },

    // Mariama Cissé
    { admission: admPediatric._id, type: 'perfusion',    label: 'Artésunate IV (protocole paludisme grave)', scheduledAt: hoursAgo(5), status: 'fait', completedAt: hoursAgo(5), completedBy: nurseAminata._id, createdBy: admin._id },
    { admission: admPediatric._id, type: 'alimentation', label: 'Reprise alimentation orale progressive',     scheduledAt: hoursAgo(1), status: 'fait', completedAt: hoursAgo(1), completedBy: nurseMamadou._id, createdBy: admin._id },
    { admission: admPediatric._id, type: 'perfusion',    label: 'Artésunate IV (protocole paludisme grave)', scheduledAt: hoursFrom(3), status: 'planifie', createdBy: admin._id },
  ];

  await CareTask.insertMany(careTasksData);
  console.log(`🩹 ${careTasksData.length} soins/tâches créés`);

  const transmissionsData = [
    { department: deptMap['cardio'],     admission: admCardio._id,    priority: 'normale', author: nurseAminata._id,  createdAt: hoursAgo(6),
      content: 'Mme Sarr mieux tolérée hémodynamiquement, SpO2 remontée à 95%. Poursuivre surveillance diurèse et scope.' },
    { department: deptMap['general'],    admission: admGeneral._id,   priority: 'urgente',  author: nurseMamadou._id,  createdAt: hoursAgo(1),
      content: 'M. Ndiaye a refusé sa dose d\'antibiotique de 13h (nauséeux). Prévenir le médecin avant la prochaine administration.' },
    { department: deptMap['gyno'],       admission: admGyno._id,      priority: 'normale', author: nurseSeynabou._id, createdAt: hoursAgo(2),
      content: 'Mme Fall stable en post-opératoire, douleur bien contrôlée. Pansement à refaire à 14h.' },
    { department: deptMap['pediatric'],  admission: admPediatric._id, priority: 'urgente',  author: nurseAminata._id,  createdAt: hoursAgo(4),
      content: 'Mariama Cissé : température remontée à 38,6°C malgré paracétamol. Surveiller rapproché, prévenir si > 39°C.' },
    { department: deptMap['cardio'],     priority: 'normale', author: nurseSeynabou._id, createdAt: hoursAgo(10),
      content: 'Service cardiologie calme cette nuit. Aucun incident à signaler. Chariot d\'urgence vérifié et complet.' },
  ];

  await Transmission.insertMany(transmissionsData);
  console.log(`📋 ${transmissionsData.length} transmissions créées`);

  // 18. Congés & Absences ───────────────────────────────────────────────────────

  const leaveDaysAgo  = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
  const leaveDaysFrom = (n: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };

  const leaveRequestsData = [
    // Mamadou Kane (infirmier) — demande en attente, à venir
    { staff: nurseMamadou._id, staffRole: 'staff' as const, type: 'conge_paye', status: 'en_attente',
      startDate: leaveDaysFrom(10), endDate: leaveDaysFrom(14), days: 5,
      reason: 'Voyage familial à Saint-Louis.', requestedBy: nurseMamadou._id },

    // Seynabou Ba (infirmière) — congé maladie déjà approuvé et terminé
    { staff: nurseSeynabou._id, staffRole: 'staff' as const, type: 'maladie', status: 'approuve',
      startDate: leaveDaysAgo(20), endDate: leaveDaysAgo(17), days: 4,
      reason: 'Grippe — arrêt de travail.', requestedBy: nurseSeynabou._id,
      reviewedBy: admin._id, reviewedAt: leaveDaysAgo(20), reviewNote: 'Certificat médical fourni.' },

    // Coumba Faye (secrétaire) — congé payé approuvé, en cours actuellement
    { staff: staffMembers[3]._id, staffRole: 'staff' as const, type: 'conge_paye', status: 'approuve',
      startDate: leaveDaysAgo(2), endDate: leaveDaysFrom(3), days: 6,
      reason: 'Congés annuels.', requestedBy: staffMembers[3]._id,
      reviewedBy: admin._id, reviewedAt: leaveDaysAgo(5) },

    // Dr Moussa Sow (pédiatre) — demande de formation refusée
    { staff: doctors[1].user._id, staffRole: 'doctor' as const, type: 'formation', status: 'refuse',
      startDate: leaveDaysFrom(5), endDate: leaveDaysFrom(7), days: 3,
      reason: 'Congrès de pédiatrie à Abidjan.', requestedBy: doctors[1].user._id,
      reviewedBy: admin._id, reviewedAt: leaveDaysAgo(1), reviewNote: 'Effectif insuffisant en pédiatrie sur cette période.' },

    // Dr Aïssatou Diallo (cardiologue) — congé payé approuvé, à venir
    { staff: doctors[0].user._id, staffRole: 'doctor' as const, type: 'conge_paye', status: 'approuve',
      startDate: leaveDaysFrom(30), endDate: leaveDaysFrom(36), days: 7,
      reason: 'Congés annuels.', requestedBy: doctors[0].user._id,
      reviewedBy: admin._id, reviewedAt: leaveDaysAgo(3) },

    // Aminata Dieng (infirmière chef) — demande sans solde annulée par elle-même
    { staff: nurseAminata._id, staffRole: 'staff' as const, type: 'sans_solde', status: 'annule',
      startDate: leaveDaysAgo(40), endDate: leaveDaysAgo(38), days: 3,
      reason: 'Projet personnel — finalement annulé.', requestedBy: nurseAminata._id },
  ];

  await LeaveRequest.insertMany(leaveRequestsData);
  console.log(`🗓️  ${leaveRequestsData.length} demandes de congés créées`);

  // ── Imagerie ─────────────────────────────────────────────────────────────────

  const imagingExamTypesData = [
    // Radiologie
    { name: 'Radiographie thoracique', code: 'RX-THORAX',  category: 'radiologie', bodyPart: 'Thorax',     price: 12000, turnaroundHours: 4,  preparation: 'Retirer les bijoux et objets métalliques.'                            },
    { name: 'Radiographie main/poignet', code: 'RX-MAIN',  category: 'radiologie', bodyPart: 'Main',       price: 10000, turnaroundHours: 4,  description: 'Face + profil'                                                       },
    { name: 'Radiographie du rachis lombaire', code: 'RX-RACHIS', category: 'radiologie', bodyPart: 'Rachis', price: 15000, turnaroundHours: 4                                                                                    },
    { name: 'Radiographie du bassin', code: 'RX-BASSIN',   category: 'radiologie', bodyPart: 'Bassin',     price: 12000, turnaroundHours: 4                                                                                       },
    // Scanner
    { name: 'Scanner cérébral', code: 'TDM-CRANE',         category: 'scanner',    bodyPart: 'Crâne',      price: 85000, turnaroundHours: 12, preparation: 'À jeun 4h. Déclarer toute allergie aux produits de contraste.'       },
    { name: 'Scanner abdomino-pelvien', code: 'TDM-ABDOPELV', category: 'scanner', bodyPart: 'Abdomen',    price: 95000, turnaroundHours: 12, preparation: 'À jeun 4h. Allergie au contraste iodé à signaler.'                  },
    { name: 'Scanner thoracique', code: 'TDM-THORAX',      category: 'scanner',    bodyPart: 'Thorax',     price: 80000, turnaroundHours: 12, preparation: 'À jeun 4h.'                                                          },
    // IRM
    { name: 'IRM cérébrale',     code: 'IRM-CRANE',        category: 'irm',        bodyPart: 'Crâne',      price: 150000,turnaroundHours: 24, preparation: 'Retirer prothèses, stimulateurs cardiaques contre-indiqués. Allergie au gadolinium à signaler.' },
    { name: 'IRM lombaire',      code: 'IRM-RACHIS',       category: 'irm',        bodyPart: 'Rachis',     price: 140000,turnaroundHours: 24, preparation: 'Retirer tous objets métalliques.'                                    },
    { name: 'IRM genou',         code: 'IRM-GENOU',        category: 'irm',        bodyPart: 'Genou',      price: 130000,turnaroundHours: 24                                                                                      },
    // Échographie
    { name: 'Échographie abdominale', code: 'ECHO-ABDO',   category: 'echographie',bodyPart: 'Abdomen',    price: 25000, turnaroundHours: 2,  preparation: 'À jeun 6h. Vessie pleine recommandée.'                              },
    { name: 'Échographie pelvienne',  code: 'ECHO-PELV',   category: 'echographie',bodyPart: 'Pelvis',     price: 25000, turnaroundHours: 2,  preparation: 'Vessie pleine obligatoire.'                                          },
    { name: 'Échographie thyroïde',   code: 'ECHO-THYRO',  category: 'echographie',bodyPart: 'Cou',        price: 20000, turnaroundHours: 2                                                                                       },
    { name: 'Échographie cardiaque (ETT)', code: 'ECHO-COEUR', category: 'echographie', bodyPart: 'Cœur',  price: 35000, turnaroundHours: 4,  description: 'Échocardiographie transthoracique'                                   },
    { name: 'Échographie obstétricale',   code: 'ECHO-OBST',  category: 'echographie', bodyPart: 'Utérus', price: 22000, turnaroundHours: 1,  preparation: 'Vessie semi-pleine.'                                                 },
    // Mammographie
    { name: 'Mammographie bilatérale', code: 'MAMMO-BIL',  category: 'mammographie',bodyPart: 'Seins',     price: 45000, turnaroundHours: 8,  preparation: 'Ne pas utiliser de déodorant ou talc le jour de l\'examen.'         },
  ];

  const examTypes = await ImagingExamType.insertMany(imagingExamTypesData);
  const examTypeMap: Record<string, typeof examTypes[0]> = {};
  examTypes.forEach(et => { examTypeMap[et.code] = et; });
  console.log(`🩻 ${examTypes.length} types d'examens d'imagerie créés`);

  // Récupérer les données créées (patients, doctors, admin)
  const allPatients      = await (await import('./models/patient.model')).Patient.find().populate('user');
  const allDoctors       = await (await import('./models/doctor.model')).Doctor.find().populate('user');
  const adminUser        = await (await import('./models/user.model')).User.findOne({ role: 'admin' });
  const staffUser        = await (await import('./models/user.model')).User.findOne({ role: 'staff' });

  const pat0 = allPatients[0]; const doc0 = allDoctors[0]; // Awa Sarr / Dr Diallo
  const pat1 = allPatients[1]; const doc3 = allDoctors[3]; // Cheikh Ndiaye / Dr Touré
  const pat2 = allPatients[2]; const doc2 = allDoctors[2]; // Bineta Fall / Dr Ndiaye
  const pat5 = allPatients[5]; // Oumar Diop

  const imgNow = new Date();
  const imgDaysAgo = (n: number) => new Date(imgNow.getTime() - n * 86_400_000);

  const imagingRequestsData = [
    {
      requestNumber: `IMG-${imgNow.getFullYear()}-0001`,
      patient: pat0._id, doctor: doc0._id, requestedBy: adminUser!._id,
      urgency: 'urgent', status: 'completed',
      clinicalInfo: 'Douleurs thoraciques atypiques. Recherche pathologie pulmonaire.',
      exams: [
        {
          examType: examTypeMap['RX-THORAX']._id, status: 'completed',
          images: [],
          report: { text: 'Transparence pulmonaire conservée. Pas d\'opacité suspecte. Index cardiothoracique normal.', impression: 'Radiographie thoracique normale.', enteredBy: adminUser!._id, enteredAt: imgDaysAgo(3) },
        },
      ],
      completedAt: imgDaysAgo(3), createdAt: imgDaysAgo(5),
    },
    {
      requestNumber: `IMG-${imgNow.getFullYear()}-0002`,
      patient: pat1._id, doctor: doc3._id, requestedBy: adminUser!._id,
      urgency: 'routine', status: 'completed',
      clinicalInfo: 'Lombalgies chroniques. Suspicion discopathie.',
      exams: [
        {
          examType: examTypeMap['IRM-RACHIS']._id, status: 'completed',
          images: [],
          report: { text: 'Discopathie dégénérative étagée L4-L5 et L5-S1. Protrusion discale postéro-médiane L5-S1 sans compression radiculaire franche.', impression: 'Discopathie L4-L5 et L5-S1. Protrusion L5-S1 à corréler cliniquement.', enteredBy: adminUser!._id, enteredAt: imgDaysAgo(7) },
        },
      ],
      completedAt: imgDaysAgo(7), createdAt: imgDaysAgo(10),
    },
    {
      requestNumber: `IMG-${imgNow.getFullYear()}-0003`,
      patient: pat2._id, doctor: doc2._id, requestedBy: adminUser!._id,
      urgency: 'routine', status: 'completed',
      clinicalInfo: 'Douleur pelvienne. Bilan gynécologique.',
      exams: [
        {
          examType: examTypeMap['ECHO-PELV']._id, status: 'completed',
          images: [],
          report: { text: 'Utérus en antéversion de taille normale. Endomètre fin. Ovaires de morphologie habituelle. Pas d\'épanchement péritonéal.', impression: 'Échographie pelvienne sans anomalie décelable.', enteredBy: adminUser!._id, enteredAt: imgDaysAgo(2) },
        },
      ],
      completedAt: imgDaysAgo(2), createdAt: imgDaysAgo(4),
    },
    {
      requestNumber: `IMG-${imgNow.getFullYear()}-0004`,
      patient: pat5._id, doctor: doc0._id, requestedBy: staffUser!._id,
      urgency: 'urgent', status: 'in-progress',
      clinicalInfo: 'HTA sévère. Évaluation cardiaque.',
      exams: [
        { examType: examTypeMap['ECHO-COEUR']._id, status: 'pending', images: [] },
        { examType: examTypeMap['RX-THORAX']._id,  status: 'pending', images: [] },
      ],
      scheduledAt: new Date(imgNow.getTime() + 1 * 86_400_000), createdAt: imgDaysAgo(1),
    },
    {
      requestNumber: `IMG-${imgNow.getFullYear()}-0005`,
      patient: pat0._id, doctor: doc0._id, requestedBy: staffUser!._id,
      urgency: 'routine', status: 'requested',
      clinicalInfo: 'Bilan annuel. Contrôle thyroïde.',
      exams: [
        { examType: examTypeMap['ECHO-THYRO']._id, status: 'pending', images: [] },
      ],
      createdAt: new Date(),
    },
  ];

  await ImagingRequest.insertMany(imagingRequestsData);
  console.log(`🩻 ${imagingRequestsData.length} demandes d'imagerie créées`);

  // ── Qualité & Incidents ───────────────────────────────────────────────────────

  const staffUsers = await (await import('./models/user.model')).User.find({ role: 'staff' });
  const doctorUsers = await (await import('./models/user.model')).User.find({ role: 'doctor' });

  const incidentsData = [
    {
      incidentNumber: `INC-${now.getFullYear()}-0001`,
      title: 'Chute d\'un patient en chambre',
      type: 'ei', category: 'chute', severity: 'moderee', status: 'closed',
      description: 'Patient M. Diop, 65 ans, trouvé par terre à côté de son lit à 03h15. Pas de fracture détectée à la radio. Contusion au genou gauche. Le patient avait tenté de se lever seul pour aller aux toilettes.',
      location: 'Chambre 214 — Médecine générale',
      occurredAt: daysAgo(15),
      patient: pat5._id,
      declaredBy: staffUsers[0]?._id ?? adminUser!._id,
      assignedTo: adminUser!._id,
      analysisNotes: 'Analyse des causes : lit non sécurisé (barrières non relevées), patient non informé de l\'appel infirmier. Facteurs contributifs : nuit, éclairage insuffisant.',
      closedAt: daysAgo(8), closedBy: adminUser!._id,
      closureNotes: 'Actions correctives réalisées. Protocole chute renforcé dans l\'unité.',
      isAnonymous: false,
      actions: [
        { description: 'Afficher la procédure "prévention chutes" dans toutes les chambres', responsible: adminUser!._id, dueDate: daysAgo(10), completedAt: daysAgo(9), status: 'completed' },
        { description: 'Formation des soignants de nuit au protocole chute', responsible: staffUsers[0]?._id ?? adminUser!._id, dueDate: daysAgo(5), completedAt: daysAgo(4), status: 'completed' },
      ],
    },
    {
      incidentNumber: `INC-${now.getFullYear()}-0002`,
      title: 'Erreur de dosage médicamenteux',
      type: 'eig', category: 'medicament', severity: 'majeure', status: 'action-plan',
      description: 'Administration d\'insuline Glargine 30 UI au lieu de 10 UI prescrites pour la patiente Mme Sarr. Erreur détectée lors du contrôle de 18h. Glycémie à 0,58 g/L. Prise en charge immédiate : resucrage IV. Évolution favorable.',
      location: 'Salle de soins — Diabétologie',
      occurredAt: daysAgo(5),
      patient: pat0._id,
      declaredBy: staffUsers[1]?._id ?? adminUser!._id,
      assignedTo: adminUser!._id,
      analysisNotes: 'Cause directe : confusion entre les stylos insuline (conditionnement similaire). Cause système : absence de double contrôle pour les insulines.',
      isAnonymous: false,
      actions: [
        { description: 'Mise en place du double contrôle obligatoire pour toute insuline injectable', responsible: adminUser!._id, dueDate: new Date(now.getTime() + 3 * 86_400_000), status: 'in-progress' },
        { description: 'Séparation physique des insulines dans les armoires à pharmacie', responsible: staffUsers[0]?._id ?? adminUser!._id, dueDate: new Date(now.getTime() + 5 * 86_400_000), status: 'pending' },
        { description: 'Déclaration à la pharmacovigilance nationale', responsible: adminUser!._id, dueDate: new Date(now.getTime() + 7 * 86_400_000), status: 'pending' },
      ],
    },
    {
      incidentNumber: `INC-${now.getFullYear()}-0003`,
      title: 'Infection du site opératoire',
      type: 'ei', category: 'infection', severity: 'moderee', status: 'under-analysis',
      description: 'Infection de la plaie opératoire chez M. Baldé, J+7 post-appendicectomie. Culture positive à Staphylococcus aureus. Antibiothérapie curative instaurée.',
      location: 'Chirurgie générale',
      occurredAt: daysAgo(3),
      patient: allPatients[3]?._id,
      declaredBy: doctorUsers[3]?._id ?? adminUser!._id,
      assignedTo: adminUser!._id,
      analysisNotes: '',
      isAnonymous: false,
      actions: [],
    },
    {
      incidentNumber: `INC-${now.getFullYear()}-0004`,
      title: 'Panne du moniteur de surveillance en réanimation',
      type: 'epr', category: 'materiel', severity: 'critique', status: 'declared',
      description: 'Le moniteur multiparamétrique du lit 3 en réanimation a affiché des valeurs erratiques de SpO2 pendant 45 minutes avant d\'être détecté. Le patient était sous surveillance continue mais l\'alarme ne s\'est pas déclenchée correctement.',
      location: 'Réanimation — Lit 3',
      occurredAt: daysAgo(1),
      declaredBy: staffUsers[2]?._id ?? staffUsers[0]?._id ?? adminUser!._id,
      isAnonymous: false,
      actions: [],
    },
    {
      incidentNumber: `INC-${now.getFullYear()}-0005`,
      title: 'Presqu\'accident : confusion d\'identité patient',
      type: 'near-miss', category: 'identification', severity: 'majeure', status: 'action-plan',
      description: 'Infirmière sur le point d\'administrer un traitement à Mme Cissé (chambre 108) destiné à Mme Mbaye (chambre 110). Erreur détectée lors de la vérification du bracelet patient avant l\'administration. Aucun dommage patient.',
      location: 'Médecine interne — Couloir B',
      occurredAt: daysAgo(7),
      declaredBy: staffUsers[0]?._id ?? adminUser!._id,
      assignedTo: adminUser!._id,
      analysisNotes: 'Presqu\'accident évité grâce à la procédure de double vérification. Cause : ressemblance des noms, chambres proches.',
      isAnonymous: false,
      actions: [
        { description: 'Renforcement de la procédure d\'identitovigilance : lecture à haute voix du nom + prénom + date de naissance', responsible: adminUser!._id, dueDate: new Date(now.getTime() + 2 * 86_400_000), status: 'in-progress' },
      ],
    },
    {
      incidentNumber: `INC-${now.getFullYear()}-0006`,
      title: 'Retard de transmission d\'un résultat critique',
      type: 'ei', category: 'communication', severity: 'moderee', status: 'closed',
      description: 'Résultat de kaliémie critique (6,2 mmol/L) non transmis au médecin pendant 3 heures après disponibilité au laboratoire. Découvert lors de la visite médicale de 16h.',
      location: 'Laboratoire — Médecine interne',
      occurredAt: daysAgo(20),
      declaredBy: doctorUsers[0]?._id ?? adminUser!._id,
      assignedTo: adminUser!._id,
      analysisNotes: 'Cause : appel manqué du biologiste, pas de système de rappel automatique pour les valeurs critiques.',
      closedAt: daysAgo(12), closedBy: adminUser!._id,
      closureNotes: 'Mise en place d\'un protocole de valeurs critiques avec double appel et traçabilité.',
      isAnonymous: false,
      actions: [
        { description: 'Créer une procédure de valeurs critiques labo avec traçabilité obligatoire', responsible: adminUser!._id, dueDate: daysAgo(14), completedAt: daysAgo(13), status: 'completed' },
      ],
    },
  ];

  await Incident.insertMany(incidentsData);
  console.log(`🛡️  ${incidentsData.length} incidents qualité créés`);

  // ── Morgue ───────────────────────────────────────────────────────────────────

  const year = new Date().getFullYear();
  const morgueData = [
    {
      bodyNumber: `MRG-${year}-0001`,
      lastName: 'Diallo', firstName: 'Moussa',
      gender: 'M', dateOfBirth: new Date('1948-03-12'),
      dateOfDeath: daysAgo(3),
      circumstance: 'natural', causeOfDeath: 'Insuffisance cardiaque congestive',
      slot: 'A-01', status: 'admitted',
      admittedBy: adminUser!._id, admittedAt: daysAgo(3),
      doctorDeclarant: doctorUsers[0]._id,
      deathCertificateNumber: `DC-${year}-0001`,
      notes: 'Famille prévenue. En attente des funérailles.',
    },
    {
      bodyNumber: `MRG-${year}-0002`,
      lastName: 'Ndiaye', firstName: 'Fatou',
      gender: 'F', dateOfBirth: new Date('1962-07-28'),
      dateOfDeath: daysAgo(5),
      circumstance: 'natural', causeOfDeath: 'Accident vasculaire cérébral ischémique',
      slot: 'A-02', status: 'released',
      admittedBy: staffUsers[0]._id, admittedAt: daysAgo(5),
      doctorDeclarant: doctorUsers[1]._id,
      deathCertificateNumber: `DC-${year}-0002`,
      releasedAt: daysAgo(2), releasedTo: 'Ibrahima Ndiaye (fils)',
      releasedBy: staffUsers[0]._id,
    },
    {
      bodyNumber: `MRG-${year}-0003`,
      lastName: 'Sow', firstName: 'Abdou',
      gender: 'M', dateOfBirth: new Date('1935-11-05'),
      dateOfDeath: daysAgo(1),
      circumstance: 'accidental', causeOfDeath: 'Polytraumatisme suite à accident de la voie publique',
      slot: 'B-01', status: 'admitted',
      admittedBy: staffUsers[1]._id, admittedAt: daysAgo(1),
      doctorDeclarant: doctorUsers[0]._id,
      notes: 'Dossier judiciaire ouvert. En attente accord famille.',
    },
    {
      bodyNumber: `MRG-${year}-0004`,
      lastName: 'Ba', firstName: 'Mariama',
      gender: 'F',
      dateOfDeath: daysAgo(8),
      circumstance: 'undetermined',
      slot: 'B-02', status: 'transferred',
      admittedBy: adminUser!._id, admittedAt: daysAgo(8),
      transferredTo: 'CHU de Dakar — Service médecine légale',
      releasedAt: daysAgo(6), releasedBy: adminUser!._id,
    },
  ];

  await MorgueBody.insertMany(morgueData);
  console.log(`⚰️  ${morgueData.length} corps enregistrés`);

  // ── Équipements ──────────────────────────────────────────────────────────────

  const eqYear = new Date().getFullYear();
  const equipmentData = [
    { equipmentNumber: `EQP-${eqYear}-0001`, name: 'Échographe portable', category: 'diagnostic', brand: 'GE Healthcare', modelName: 'LOGIQ e', serialNumber: 'GE-2023-00412', status: 'operational', location: 'Salle d\'échographie', purchaseDate: new Date('2023-03-15'), purchasePrice: 12500000, warrantyExpiry: new Date('2026-03-15'), lastMaintenanceAt: daysAgo(60), nextMaintenanceAt: new Date(Date.now() + 120 * 86400000), maintenanceHistory: [{ date: daysAgo(60), type: 'preventive', description: 'Maintenance préventive annuelle — vérification sondes et étalonnage', provider: 'GE Service Dakar', performedBy: adminUser!._id }] },
    { equipmentNumber: `EQP-${eqYear}-0002`, name: 'Électrocardiographe 12 dérivations', category: 'diagnostic', brand: 'Philips', modelName: 'PageWriter TC30', serialNumber: 'PH-2022-00789', status: 'operational', location: 'Cardiologie', purchaseDate: new Date('2022-06-10'), purchasePrice: 3800000, warrantyExpiry: new Date('2025-06-10'), lastMaintenanceAt: daysAgo(30), nextMaintenanceAt: new Date(Date.now() + 150 * 86400000), maintenanceHistory: [] },
    { equipmentNumber: `EQP-${eqYear}-0003`, name: 'Ventilateur de réanimation', category: 'therapeutic', brand: 'Dräger', modelName: 'Savina 300', serialNumber: 'DR-2021-00234', status: 'maintenance', location: 'Réanimation', purchaseDate: new Date('2021-01-20'), purchasePrice: 22000000, nextMaintenanceAt: new Date(Date.now() + 7 * 86400000), maintenanceHistory: [{ date: daysAgo(3), type: 'corrective', description: 'Remplacement capteur de pression O2 défectueux', cost: 450000, provider: 'BioTech Sénégal', performedBy: adminUser!._id }] },
    { equipmentNumber: `EQP-${eqYear}-0004`, name: 'Table d\'opération électrique', category: 'surgical', brand: 'Maquet', modelName: 'Alphastar', serialNumber: 'MQ-2020-00567', status: 'operational', location: 'Bloc opératoire', purchaseDate: new Date('2020-09-05'), purchasePrice: 18000000, lastMaintenanceAt: daysAgo(90), nextMaintenanceAt: new Date(Date.now() + 90 * 86400000), maintenanceHistory: [] },
    { equipmentNumber: `EQP-${eqYear}-0005`, name: 'Analyseur biochimique', category: 'laboratory', brand: 'Roche', modelName: 'Cobas c 311', serialNumber: 'RC-2022-01122', status: 'operational', location: 'Laboratoire', purchaseDate: new Date('2022-11-18'), purchasePrice: 8500000, warrantyExpiry: new Date('2025-11-18'), lastMaintenanceAt: daysAgo(14), nextMaintenanceAt: new Date(Date.now() + 76 * 86400000), maintenanceHistory: [] },
    { equipmentNumber: `EQP-${eqYear}-0006`, name: 'Défibrillateur semi-automatique', category: 'therapeutic', brand: 'Zoll', modelName: 'AED Plus', serialNumber: 'ZL-2023-00344', status: 'broken', location: 'Urgences', purchaseDate: new Date('2023-07-01'), purchasePrice: 2200000, maintenanceHistory: [{ date: daysAgo(7), type: 'corrective', description: 'Panne affichage LCD — pièce commandée', performedBy: adminUser!._id }], notes: 'Pièce de remplacement attendue sous 10 jours.' },
    { equipmentNumber: `EQP-${eqYear}-0007`, name: 'Appareil de radiologie numérique', category: 'diagnostic', brand: 'Siemens', modelName: 'MULTIX Impact', serialNumber: 'SI-2019-00891', status: 'operational', location: 'Radiologie', purchaseDate: new Date('2019-04-12'), purchasePrice: 45000000, lastMaintenanceAt: daysAgo(45), nextMaintenanceAt: new Date(Date.now() + 45 * 86400000), maintenanceHistory: [] },
    { equipmentNumber: `EQP-${eqYear}-0008`, name: 'Moniteur patient multiparamétrique', category: 'diagnostic', brand: 'Mindray', modelName: 'uMEC 10', serialNumber: 'MD-2023-00556', status: 'operational', location: 'Soins intensifs', purchaseDate: new Date('2023-02-28'), purchasePrice: 1850000, warrantyExpiry: new Date('2026-02-28'), maintenanceHistory: [] },
  ];

  await Equipment.insertMany(equipmentData);
  console.log(`🔧 ${equipmentData.length} équipements créés`);

  // ── Bloc opératoire ──────────────────────────────────────────────────────────
  const blocNow  = new Date();
  const blocYear = blocNow.getFullYear();
  const blocAgo  = (d: number) => new Date(blocNow.getTime() - d * 86400000);
  const blocFrom = (d: number) => new Date(blocNow.getTime() + d * 86400000);
  const blocH    = (base: Date, h: number, m = 0) => { const d = new Date(base); d.setHours(h, m, 0, 0); return d; };

  const orRooms = await OperatingRoom.insertMany([
    { name: 'Salle 1 — Chirurgie générale',      code: 'BO-01', specialty: 'Chirurgie générale',        floor: 'RDC',        status: 'available',    isActive: true, equipment: 'Table d\'opération électrique, bistouri électrique, scialytique LED, aspiration chirurgicale, moniteur multiparamétrique' },
    { name: 'Salle 2 — Gynécologie',             code: 'BO-02', specialty: 'Gynécologie & Obstétrique', floor: 'RDC',        status: 'available',    isActive: true, equipment: 'Table d\'obstétrique, moniteur fœtal CTG, lampe scialytique double, bistouri électrique, kit césarienne stérile' },
    { name: 'Salle 3 — Urgences chirurgicales',  code: 'BO-03', specialty: 'Urgences chirurgicales',    floor: 'RDC',        status: 'available',    isActive: true, equipment: 'Table polyvalente, kit d\'urgence, défibrillateur, scialytique mobile' },
    { name: 'Salle 4 — Chirurgie programmée',    code: 'BO-04', specialty: 'Chirurgie générale',        floor: '1er étage',  status: 'maintenance',  isActive: true, notes: 'Maintenance du système de ventilation HEPA prévue jusqu\'au 25 juin 2026. Reprise le 26 juin.' },
  ]);
  const or01 = orRooms[0]._id; // Chirurgie générale
  const or02 = orRooms[1]._id; // Gynécologie
  console.log(`🏥 ${orRooms.length} salles d'opération créées`);

  const blocData = [
    {
      interventionNumber: `BLK-${blocYear}-0001`,
      patient: allPatients[3]._id, surgeon: allDoctors[0]._id, anesthesiologist: allDoctors[1]._id,
      interventionType: 'Appendicectomie laparoscopique', room: or01,
      scheduledAt: blocH(blocAgo(2), 9, 0), estimatedDuration: 75,
      status: 'completed', priority: 'urgent', anesthesiaType: 'general',
      preOpNotes: 'Douleurs en fosse iliaque droite depuis 24h. Signe de Blumberg positif. NFS : hyperleucocytose 14 G/L.',
      postOpNotes: 'Appendicectomie laparoscopique en 3 trocarts. Appendice non perforé, aspect phlegmoneux. Réveil salle de réveil à 10h40.',
      actualStartAt: blocH(blocAgo(2), 9, 10), actualEndAt: blocH(blocAgo(2), 10, 25),
      createdBy: adminUser!._id,
    },
    {
      interventionNumber: `BLK-${blocYear}-0002`,
      patient: allPatients[5]._id, surgeon: allDoctors[3]._id, anesthesiologist: allDoctors[1]._id,
      interventionType: 'Cholécystectomie laparoscopique', room: or01,
      scheduledAt: blocH(blocAgo(1), 14, 0), estimatedDuration: 90,
      status: 'completed', priority: 'elective', anesthesiaType: 'general',
      preOpNotes: 'Lithiase vésiculaire symptomatique. Coliques hépatiques répétées. Bilan préop complet. ASA 2.',
      postOpNotes: 'Cholécystectomie laparoscopique classique. Vésicule lithiasique extraite en endobag. Drain aspiratif sous-hépatique posé. Suites immédiates satisfaisantes.',
      actualStartAt: blocH(blocAgo(1), 14, 12), actualEndAt: blocH(blocAgo(1), 15, 50),
      createdBy: adminUser!._id,
    },
    {
      interventionNumber: `BLK-${blocYear}-0003`,
      patient: allPatients[2]._id, surgeon: allDoctors[2]._id, anesthesiologist: allDoctors[1]._id,
      interventionType: 'Césarienne', room: or02,
      scheduledAt: blocH(blocNow, 8, 0), estimatedDuration: 60,
      status: 'in-progress', priority: 'emergency', anesthesiaType: 'spinal',
      preOpNotes: 'Souffrance fœtale aiguë à 38 SA. Tracé CTG anormal (décélérations tardives). Décision de césarienne en urgence. Col à 4 cm. MAP préventive réalisée.',
      actualStartAt: blocH(blocNow, 8, 15),
      createdBy: adminUser!._id,
    },
    {
      interventionNumber: `BLK-${blocYear}-0004`,
      patient: allPatients[6]._id, surgeon: allDoctors[2]._id,
      interventionType: 'Myomectomie utérine', room: or02,
      scheduledAt: blocH(blocNow, 14, 30), estimatedDuration: 120,
      status: 'scheduled', priority: 'elective', anesthesiaType: 'general',
      preOpNotes: 'Fibrome utérin sous-séreux de 6 cm. Ménorragies invalidantes. Hb préop 9.2 g/dL — 2 culots globulaires réservés en cas de transfusion.',
      createdBy: adminUser!._id,
    },
    {
      interventionNumber: `BLK-${blocYear}-0005`,
      patient: allPatients[1]._id, surgeon: allDoctors[0]._id, anesthesiologist: allDoctors[1]._id,
      interventionType: 'Hernie inguinale droite (cure de Lichtenstein)', room: or01,
      scheduledAt: blocH(blocFrom(1), 8, 0), estimatedDuration: 60,
      status: 'scheduled', priority: 'elective', anesthesiaType: 'spinal',
      preOpNotes: 'Hernie inguinale droite non compliquée, réductible. Pose de prothèse Lichtenstein prévue. Bilan préop normal. ASA 1.',
      createdBy: adminUser!._id,
    },
  ];

  await BlocIntervention.insertMany(blocData);
  console.log(`🏥 ${blocData.length} interventions chirurgicales créées`);

  // ── Maternité ─────────────────────────────────────────────────────────────────

  const matNow  = new Date();
  const matYear = matNow.getFullYear();
  const matAgo  = (d: number) => new Date(matNow.getTime() - d * 86_400_000);
  const matFrom = (d: number) => new Date(matNow.getTime() + d * 86_400_000);

  // patients[0]=Awa Sarr(F), [2]=Bineta Fall(F), [4]=Mariama Cissé(F), [6]=Rokhaya Mbaye(F)
  const matDoc = doctors[2].doctor._id; // Dr. Fatou Ndiaye — Gynécologue

  // ── Grossesse 1 : Awa Sarr — 32 SA, active, faible risque
  const matPreg1 = await Pregnancy.create({
    pregnancyNumber: `MAT-${matYear}-0001`,
    patient:         patients[0].patient._id,
    ddr:             matAgo(32 * 7),
    dpa:             matFrom((40 - 32) * 7),
    gravida:         1, para:     0,
    bloodGroup:      'O+', riskLevel: 'low',
    status:          'active',
    assignedDoctor:  matDoc,
    cpnCount:        4,
    notes:           'Grossesse bien tolérée. Échographies normales. Fer et acide folique en cours.',
    createdBy:       adminUser!._id,
  });

  // ── Grossesse 2 : Bineta Fall — 41 SA, post-terme, risque moyen
  const matPreg2 = await Pregnancy.create({
    pregnancyNumber: `MAT-${matYear}-0002`,
    patient:         patients[2].patient._id,
    ddr:             matAgo(41 * 7),
    dpa:             matAgo(7),
    gravida:         2, para:     1,
    bloodGroup:      'B+', riskLevel: 'medium',
    riskNotes:       'Post-terme (41 SA). Antécédent de césarienne G1. Monitoring renforcé.',
    status:          'active',
    assignedDoctor:  matDoc,
    cpnCount:        7,
    createdBy:       adminUser!._id,
  });

  // ── Grossesse 3 : Mariama Cissé — 28 SA, active, risque élevé
  const matPreg3 = await Pregnancy.create({
    pregnancyNumber: `MAT-${matYear}-0003`,
    patient:         patients[4].patient._id,
    ddr:             matAgo(28 * 7),
    dpa:             matFrom((40 - 28) * 7),
    gravida:         1, para:     0,
    bloodGroup:      'A-', riskLevel: 'high',
    riskNotes:       'Asthme persistant modéré. Rhésus négatif (surveillance anticorps). Menace accouchement prématuré à 24 SA (hospitalisée, tocolyse).',
    status:          'active',
    assignedDoctor:  matDoc,
    cpnCount:        5,
    notes:           'Salbutamol inhalé autorisé. Corticoïdes prénataux administrés à 26 SA. Suivi rapproché toutes les 2 semaines.',
    createdBy:       adminUser!._id,
  });

  // ── Grossesse 4 : Rokhaya Mbaye — accouchée il y a 12 jours
  const matPreg4 = await Pregnancy.create({
    pregnancyNumber: `MAT-${matYear}-0004`,
    patient:         patients[6].patient._id,
    ddr:             matAgo(40 * 7 + 12),
    dpa:             matAgo(12),
    gravida:         1, para:     0,
    bloodGroup:      'AB+', riskLevel: 'low',
    status:          'delivered',
    assignedDoctor:  matDoc,
    cpnCount:        8,
    createdBy:       adminUser!._id,
  });

  console.log(`🤰 ${4} grossesses créées`);

  // ── Accouchements ─────────────────────────────────────────────────────────────

  // ACC-0001 : Rokhaya Mbaye — voie basse, terminé il y a 12 jours
  await Delivery.create({
    deliveryNumber: `ACC-${matYear}-0001`,
    pregnancy:      matPreg4._id,
    patient:        patients[6].patient._id,
    deliveryDate:   matAgo(12),
    deliveryType:   'vaginal',
    status:         'completed',
    babyGender:     'female',
    babyWeight:     3150,
    babyHeight:     49,
    apgar1:         8,
    apgar5:         9,
    doctor:         matDoc,
    notes:          'Accouchement eutocique. Épisiotomie médio-latérale. Délivrance naturelle complète. Suites immédiates simples.',
    createdBy:      adminUser!._id,
  });

  // ACC-0002 : Bineta Fall — césarienne en cours (liée à son bloc BLK-0003)
  await Delivery.create({
    deliveryNumber: `ACC-${matYear}-0002`,
    pregnancy:      matPreg2._id,
    patient:        patients[2].patient._id,
    deliveryDate:   new Date(matNow.getFullYear(), matNow.getMonth(), matNow.getDate(), 8, 0, 0),
    deliveryType:   'cesarean',
    status:         'in-progress',
    doctor:         matDoc,
    notes:          'Césarienne programmée pour post-terme à 41 SA + 1 jour. Antécédent utérin.',
    createdBy:      adminUser!._id,
  });

  // Mettre Grossesse 3 supplémentaire à la liste pour le seed
  void matPreg3;

  console.log(`👶 2 accouchements créés (1 terminé, 1 en cours)`);

  // ── Comptabilité ─────────────────────────────────────────────────────────────
  const accNow = new Date();
  const accAgo = (d: number) => { const dt = new Date(accNow); dt.setDate(dt.getDate() - d); return dt; };

  const accTransactions = [
    // Recettes validées (ce mois)
    { transactionNumber: 'TRX-2026-0001', type: 'income',  category: 'Consultations',       description: 'Recettes consultations — semaine 24',         amount: 375000,  date: accAgo(2),  paymentMethod: 'cash',          status: 'validated' },
    { transactionNumber: 'TRX-2026-0002', type: 'income',  category: 'Laboratoire',         description: 'Analyses laboratoire — juin S1',              amount: 180000,  date: accAgo(5),  paymentMethod: 'orange_money',  status: 'validated' },
    { transactionNumber: 'TRX-2026-0003', type: 'income',  category: 'Bloc opératoire',     description: 'Recettes interventions bloc — mai-juin',       amount: 620000,  date: accAgo(7),  paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0004', type: 'income',  category: 'Pharmacie',           description: 'Ventes pharmacie — semaine 23',               amount: 145000,  date: accAgo(9),  paymentMethod: 'wave',          status: 'validated' },
    { transactionNumber: 'TRX-2026-0005', type: 'income',  category: 'Maternité',           description: 'Accouchements et CPN — juin',                 amount: 410000,  date: accAgo(3),  paymentMethod: 'cash',          status: 'validated' },
    { transactionNumber: 'TRX-2026-0006', type: 'income',  category: 'Urgences',            description: 'Recettes urgences — semaine 24',              amount: 230000,  date: accAgo(1),  paymentMethod: 'card',          status: 'validated' },
    // Dépenses validées (ce mois)
    { transactionNumber: 'TRX-2026-0007', type: 'expense', category: 'Salaires & charges',  description: 'Salaires personnel médical — juin 2026',       amount: 850000,  date: accAgo(4),  paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0008', type: 'expense', category: 'Médicaments & consommables', description: 'Commande médicaments — fournisseur Pharma Plus', amount: 340000, date: accAgo(6), paymentMethod: 'check', status: 'validated' },
    { transactionNumber: 'TRX-2026-0009', type: 'expense', category: 'Eau & électricité',   description: 'Facture SENELEC — mai 2026',                  amount: 87000,   date: accAgo(10), paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0010', type: 'expense', category: 'Maintenance',         description: 'Entretien appareil ECG — salle 2',            amount: 65000,   date: accAgo(8),  paymentMethod: 'cash',          status: 'validated' },
    // En attente
    { transactionNumber: 'TRX-2026-0011', type: 'income',  category: 'Imagerie',            description: 'IPM Sonatel — remboursements imagerie juin',   amount: 295000,  date: accAgo(0),  paymentMethod: 'bank_transfer', status: 'pending'   },
    { transactionNumber: 'TRX-2026-0012', type: 'expense', category: 'Équipements & matériel', description: 'Défibrillateur AED — salle urgences',       amount: 450000,  date: accAgo(1),  paymentMethod: 'bank_transfer', status: 'pending'   },
    // Mois précédents (pour graphe 6 mois)
    { transactionNumber: 'TRX-2026-0013', type: 'income',  category: 'Consultations',       description: 'Recettes consultations — mai 2026',           amount: 820000,  date: accAgo(32), paymentMethod: 'cash',          status: 'validated' },
    { transactionNumber: 'TRX-2026-0014', type: 'expense', category: 'Salaires & charges',  description: 'Salaires personnel — mai 2026',                amount: 850000,  date: accAgo(35), paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0015', type: 'income',  category: 'Consultations',       description: 'Recettes consultations — avril 2026',         amount: 750000,  date: accAgo(62), paymentMethod: 'cash',          status: 'validated' },
    { transactionNumber: 'TRX-2026-0016', type: 'expense', category: 'Salaires & charges',  description: 'Salaires personnel — avril 2026',              amount: 850000,  date: accAgo(65), paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0017', type: 'income',  category: 'Bloc opératoire',     description: 'Recettes bloc — mars 2026',                   amount: 540000,  date: accAgo(92), paymentMethod: 'bank_transfer', status: 'validated' },
    { transactionNumber: 'TRX-2026-0018', type: 'expense', category: 'Médicaments & consommables', description: 'Commande médicaments — mars 2026', amount: 310000, date: accAgo(95), paymentMethod: 'check', status: 'validated' },
  ];

  for (const trx of accTransactions) {
    await AccountingTransaction.create({ ...trx, createdBy: adminUser!._id });
  }
  console.log(`💰 ${accTransactions.length} transactions comptables créées`);

  // ── Transport : Véhicules ─────────────────────────────────────────────────
  const trpVehicles = await Vehicle.insertMany([
    { vehicleNumber: 'VEH-001', name: 'Ambulance 1',            type: 'ambulance', licensePlate: 'DK-2021-AB', brand: 'Toyota',   vehicleModel: 'Land Cruiser', year: 2021, capacity: 2, status: 'available',    lastMaintenance: daysAgo(30),  nextMaintenance: daysFromNow(60),  createdBy: admin._id },
    { vehicleNumber: 'VEH-002', name: 'Ambulance 2',            type: 'ambulance', licensePlate: 'DK-2023-CD', brand: 'Mercedes', vehicleModel: 'Sprinter',     year: 2023, capacity: 2, status: 'available',    lastMaintenance: daysAgo(15),  nextMaintenance: daysFromNow(75),  createdBy: admin._id },
    { vehicleNumber: 'VEH-003', name: 'Véhicule de transfert',  type: 'transfer',  licensePlate: 'DK-2020-EF', brand: 'Hyundai',  vehicleModel: 'H350',         year: 2020, capacity: 4, status: 'in_use',       lastMaintenance: daysAgo(45),  nextMaintenance: daysFromNow(15),  createdBy: admin._id },
    { vehicleNumber: 'VEH-004', name: 'Utilitaire',             type: 'utility',   licensePlate: 'DK-2022-GH', brand: 'Renault',  vehicleModel: 'Master',       year: 2022, capacity: 3, status: 'maintenance',  lastMaintenance: new Date(),   nextMaintenance: daysFromNow(180), notes: 'Révision des 50 000 km en cours', createdBy: admin._id },
  ]);
  console.log(`🚗 ${trpVehicles.length} véhicules créés`);

  // ── Transport : Demandes ──────────────────────────────────────────────────
  const trpDriverMboup  = staffMembers.find(s => s.email === 'o.mboup@medicare.sn')!;
  const trpDriverDiatta = staffMembers.find(s => s.email === 'p.diatta@medicare.sn')!;

  await TransportRequest.insertMany([
    {
      requestNumber: 'TRP-2026-0001',
      patient:       patients[5].patient._id,
      requestedBy:   admin._id,
      priority:      'urgent',
      type:          'patient_transfer',
      origin:        'Urgences',
      destination:   'CHU Principal',
      scheduledDate: new Date(Date.now() + 30 * 60_000),
      driver:        trpDriverMboup._id,
      vehicle:       trpVehicles[2]._id,
      status:        'in_progress',
      departureTime: new Date(Date.now() - 10 * 60_000),
      notes:         'Transfert post-infarctus pour coronarographie',
      createdBy:     admin._id,
    },
    {
      requestNumber: 'TRP-2026-0002',
      patient:       patients[4].patient._id,
      requestedBy:   admin._id,
      priority:      'normal',
      type:          'pickup',
      origin:        'Domicile — Liberté 6',
      destination:   'Clinique Pasteur',
      scheduledDate: daysFromNow(0),
      driver:        trpDriverDiatta._id,
      vehicle:       trpVehicles[0]._id,
      status:        'assigned',
      notes:         'Patiente asthmatique — suivi post-urgence',
      createdBy:     admin._id,
    },
    {
      requestNumber: 'TRP-2026-0003',
      requestedBy:   admin._id,
      priority:      'scheduled',
      type:          'internal',
      origin:        'Bloc opératoire',
      destination:   'Salle de réveil',
      scheduledDate: new Date(Date.now() + 2 * 3600_000),
      status:        'pending',
      createdBy:     admin._id,
    },
    {
      requestNumber: 'TRP-2026-0004',
      patient:       patients[0].patient._id,
      requestedBy:   admin._id,
      priority:      'normal',
      type:          'patient_transfer',
      origin:        'Cardiologie',
      destination:   'Clinique du Cap',
      scheduledDate: daysFromNow(1),
      driver:        trpDriverMboup._id,
      vehicle:       trpVehicles[1]._id,
      status:        'assigned',
      notes:         'Transfert pour IRM cardiaque non disponible sur site',
      createdBy:     admin._id,
    },
    {
      requestNumber: 'TRP-2026-0005',
      patient:       patients[1].patient._id,
      requestedBy:   admin._id,
      priority:      'normal',
      type:          'pickup',
      origin:        'Domicile — Plateau',
      destination:   'Clinique Pasteur',
      scheduledDate: daysAgo(1),
      driver:        trpDriverDiatta._id,
      vehicle:       trpVehicles[0]._id,
      status:        'completed',
      departureTime: new Date(daysAgo(1).getTime() + 30 * 60_000),
      arrivalTime:   new Date(daysAgo(1).getTime() + 75 * 60_000),
      notes:         'Transport consultation diabétologie — effectué',
      createdBy:     admin._id,
    },
  ]);
  console.log('🚑 5 demandes de transport créées (1 en route, 2 assignées, 1 en attente, 1 terminée)');

  // ── Volume historique 90 jours — analytics, comptabilité, portail ───────────
  //
  //  Objectif : rendre les graphiques analytiques et le module comptabilité vivants
  //  pour la démo clinique privée.
  //
  //  Ajouts :
  //    • 38 consultations passées (3 mois d'historique)
  //    • 40 factures distribuées sur 3 mois (consultation, pharma, labo)
  //    • 12 demandes labo supplémentaires complètes
  //    • 60+ transactions comptables (recettes + dépenses mensuelles)
  // ─────────────────────────────────────────────────────────────────────────────

  const dateAt = (daysBack: number, hour = 10, min = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - daysBack);
    d.setHours(hour, min, 0, 0);
    return d;
  };

  // ── 38 consultations volumiques (appointment + medicalRecord + invoice) ────

  let invNo = 7;   // FAC-2026-0007 →
  let txNo  = 1;   // COMPTA-2026-0001 →
  let labNo = 6;   // REQ-2026-0006 →

  const nextInv = () => `FAC-2026-${String(invNo++).padStart(4,'0')}`;
  const nextTx  = () => `COMPTA-2026-${String(txNo++).padStart(4,'0')}`;
  const nextLab = () => `REQ-2026-${String(labNo++).padStart(4,'0')}`;

  // pi=patient index, di=doctor index, deptCode, fee, days=days ago, h=hour
  // payMethod: 'cash'|'mobile_money'|'insurance'|'wave'|'card'
  // insured: whether to apply insurance discount (60-80%)
  type VolConsult = {
    pi: number; di: number; deptCode: string; fee: number;
    days: number; h: number;
    type: 'in-person' | 'teleconsultation';
    motif: string; diag: string;
    payMethod: 'cash' | 'mobile_money' | 'insurance' | 'wave' | 'card';
    insProvider?: string; insCoverage?: number;
    extraLines?: { description: string; quantity: number; unitPrice: number; type: string }[];
  };

  const volConsults: VolConsult[] = [
    // ─── MOIS -3 (70 – 90 jours) ─────────────────────────────────────────────
    { pi:0, di:0, deptCode:'cardio',    fee:25000, days:90, h:9,  type:'in-person',      motif:'Bilan cardiologique 3 mois',       diag:'HTA — contrôle suboptimal',               payMethod:'cash' },
    { pi:1, di:3, deptCode:'general',   fee:15000, days:87, h:10, type:'in-person',      motif:'Suivi diabète',                    diag:'Diabète type 2 — HbA1c 8.8%',            payMethod:'insurance', insProvider:'NSIA',       insCoverage:70 },
    { pi:5, di:0, deptCode:'cardio',    fee:25000, days:84, h:11, type:'in-person',      motif:'Suivi post-IDM 3 mois',            diag:'Récupération cardiaque en cours',         payMethod:'insurance', insProvider:'NSIA',       insCoverage:65 },
    { pi:2, di:2, deptCode:'gyno',      fee:22000, days:81, h:14, type:'in-person',      motif:'Bilan gynécologique annuel',       diag:'Examen sans anomalie',                    payMethod:'cash' },
    { pi:4, di:1, deptCode:'pediatric', fee:20000, days:79, h:9,  type:'in-person',      motif:'Contrôle asthme',                  diag:'Asthme modéré — amélioration',            payMethod:'insurance', insProvider:'Allianz',    insCoverage:60,
      extraLines:[{ description:'Salbutamol 100 µg (flacon)', quantity:1, unitPrice:1500, type:'pharmacy' }] },
    { pi:6, di:2, deptCode:'gyno',      fee:22000, days:76, h:14, type:'in-person',      motif:'Bilan gynécologique',              diag:'Examen normal',                           payMethod:'cash' },
    { pi:3, di:3, deptCode:'general',   fee:15000, days:73, h:10, type:'in-person',      motif:'Diabète + obésité suivi',          diag:'Diabète déséquilibré',                    payMethod:'insurance', insProvider:'IPRES',      insCoverage:75 },
    { pi:7, di:3, deptCode:'general',   fee:15000, days:71, h:11, type:'in-person',      motif:'Infection respiratoire',           diag:'Bronchite aiguë',                         payMethod:'mobile_money',
      extraLines:[{ description:'Amoxicilline 500 mg × 21', quantity:21, unitPrice:150, type:'pharmacy' }] },

    // ─── MOIS -2 (40 – 69 jours) ─────────────────────────────────────────────
    { pi:0, di:0, deptCode:'cardio',    fee:25000, days:66, h:9,  type:'in-person',      motif:'Contrôle mensuel HTA',             diag:'HTA légèrement améliorée',               payMethod:'insurance', insProvider:'IPM Sonatel', insCoverage:80 },
    { pi:1, di:3, deptCode:'general',   fee:12000, days:63, h:16, type:'teleconsultation',motif:'Résultats HbA1c',                 diag:'Diabète — ajustement thérapeutique',      payMethod:'cash' },
    { pi:5, di:0, deptCode:'cardio',    fee:25000, days:59, h:11, type:'in-person',      motif:'Bilan cardiaque mensuel',          diag:'FEVG améliorée à 48%',                   payMethod:'insurance', insProvider:'NSIA',       insCoverage:65,
      extraLines:[{ description:'Analyse NFS', quantity:1, unitPrice:5000, type:'lab' }, { description:'Analyse CRP', quantity:1, unitPrice:3000, type:'lab' }] },
    { pi:3, di:0, deptCode:'cardio',    fee:25000, days:56, h:9,  type:'in-person',      motif:'Bilan cardiovasculaire',           diag:'HTA grade 2 + comorbidités',             payMethod:'insurance', insProvider:'IPRES',      insCoverage:75 },
    { pi:6, di:2, deptCode:'gyno',      fee:22000, days:54, h:14, type:'in-person',      motif:'Suivi prénatal 2ème T',           diag:'Grossesse 18SA normale',                 payMethod:'cash' },
    { pi:4, di:1, deptCode:'pediatric', fee:20000, days:51, h:9,  type:'in-person',      motif:'Suivi asthme mensuel',             diag:'Asthme bien contrôlé',                   payMethod:'insurance', insProvider:'Allianz',    insCoverage:60 },
    { pi:2, di:2, deptCode:'gyno',      fee:22000, days:48, h:14, type:'in-person',      motif:'Suivi endométriose',               diag:'Douleurs réduites sous COC',             payMethod:'card' },
    { pi:7, di:3, deptCode:'general',   fee:15000, days:46, h:10, type:'in-person',      motif:'Contrôle post-pneumonie',          diag:'Guérison complète',                      payMethod:'cash' },
    { pi:0, di:3, deptCode:'general',   fee:15000, days:43, h:9,  type:'in-person',      motif:'Céphalées — médecine générale',   diag:'Céphalées de tension',                   payMethod:'insurance', insProvider:'IPM Sonatel', insCoverage:80,
      extraLines:[{ description:'Paracétamol 1000 mg × 20', quantity:20, unitPrice:50, type:'pharmacy' }] },
    { pi:1, di:3, deptCode:'general',   fee:15000, days:40, h:10, type:'in-person',      motif:'Suivi diabète mensuel',            diag:'Diabète — objectif partiellement atteint',payMethod:'insurance', insProvider:'NSIA',       insCoverage:70 },

    // ─── MOIS -1 (15 – 39 jours) ─────────────────────────────────────────────
    { pi:5, di:0, deptCode:'cardio',    fee:25000, days:37, h:11, type:'in-person',      motif:'Bilan trimestriel post-IDM',       diag:'Excellent pronostic',                    payMethod:'insurance', insProvider:'NSIA',       insCoverage:65 },
    { pi:6, di:2, deptCode:'gyno',      fee:22000, days:34, h:14, type:'in-person',      motif:'Suivi prénatal 3ème T',           diag:'Grossesse 22SA conforme',                payMethod:'cash' },
    { pi:3, di:3, deptCode:'general',   fee:15000, days:31, h:10, type:'in-person',      motif:'Contrôle glycémique',              diag:'Diabète sous contrôle amélioré',         payMethod:'insurance', insProvider:'IPRES',      insCoverage:75 },
    { pi:4, di:1, deptCode:'pediatric', fee:20000, days:29, h:9,  type:'in-person',      motif:'Angine bactérienne',               diag:'Angine — antibiothérapie prescrite',     payMethod:'cash',
      extraLines:[{ description:'Amoxicilline 500 mg × 15', quantity:15, unitPrice:150, type:'pharmacy' }, { description:'Paracétamol 1000 mg × 15', quantity:15, unitPrice:50, type:'pharmacy' }] },
    { pi:2, di:2, deptCode:'gyno',      fee:22000, days:26, h:14, type:'in-person',      motif:'Résultats IRM pelvienne',         diag:'Endométriose confirmée — traitement',    payMethod:'wave' },
    { pi:7, di:3, deptCode:'general',   fee:15000, days:24, h:10, type:'in-person',      motif:'Bilan santé jeune adulte',         diag:'Bonne santé — vaccins mis à jour',       payMethod:'mobile_money' },
    { pi:0, di:0, deptCode:'cardio',    fee:25000, days:19, h:9,  type:'in-person',      motif:'Bilan semestriel cardiologie',    diag:'HTA mieux équilibrée',                   payMethod:'insurance', insProvider:'IPM Sonatel', insCoverage:80 },
    { pi:1, di:3, deptCode:'general',   fee:15000, days:16, h:10, type:'in-person',      motif:'Gastroentérite aiguë',            diag:'GEA virale — réhydratation orale',        payMethod:'cash' },

    // ─── SEMAINE EN COURS (2 – 14 jours) ─────────────────────────────────────
    { pi:5, di:0, deptCode:'cardio',    fee:25000, days:13, h:11, type:'in-person',      motif:'Contrôle mensuel cardio',          diag:'Stabilisation satisfaisante',            payMethod:'insurance', insProvider:'NSIA',       insCoverage:65 },
    { pi:6, di:2, deptCode:'gyno',      fee:22000, days:10, h:14, type:'in-person',      motif:'Suivi prénatal 26SA',             diag:'Grossesse conforme au terme',            payMethod:'cash' },
    { pi:3, di:3, deptCode:'general',   fee:15000, days: 8, h:10, type:'in-person',      motif:'Douleurs articulaires',           diag:'Arthralgie — AINS prescrit',             payMethod:'insurance', insProvider:'IPRES',      insCoverage:75 },
    { pi:4, di:1, deptCode:'pediatric', fee:20000, days: 6, h:9,  type:'in-person',      motif:'Contrôle asthme',                 diag:'Asthme contrôlé — traitement maintenu', payMethod:'insurance', insProvider:'Allianz',    insCoverage:60 },
    { pi:0, di:0, deptCode:'cardio',    fee:25000, days: 5, h:9,  type:'in-person',      motif:'Contrôle post-urgence HTA',       diag:'TA normalisée — traitement adapté',      payMethod:'insurance', insProvider:'IPM Sonatel', insCoverage:80 },
    { pi:7, di:3, deptCode:'general',   fee:15000, days: 4, h:10, type:'in-person',      motif:'Consultation générale',           diag:'Rhinopharyngite virale',                 payMethod:'cash' },
    { pi:2, di:2, deptCode:'gyno',      fee:22000, days: 3, h:14, type:'in-person',      motif:'Suivi gynécologique',             diag:'État stable sous traitement hormonal',  payMethod:'mobile_money' },
    { pi:1, di:3, deptCode:'general',   fee:15000, days: 2, h:10, type:'teleconsultation',motif:'Résultats labo — glycémie',      diag:'Glycémie mieux contrôlée',               payMethod:'cash' },
    { pi:5, di:0, deptCode:'cardio',    fee:25000, days: 1, h:11, type:'in-person',      motif:'Contrôle tensionnel urgence',     diag:'HTA bien contrôlée',                    payMethod:'insurance', insProvider:'NSIA',       insCoverage:65 },
  ];

  const volInvoiceTxs: object[] = [];

  for (const c of volConsults) {
    const apptDate = dateAt(c.days, c.h);
    const appt = await Appointment.create({
      patient:       patients[c.pi].patient._id,
      doctor:        doctors[c.di].doctor._id,
      department:    deptMap[c.deptCode],
      date:          apptDate,
      startTime:     `${String(c.h).padStart(2,'0')}:00`,
      endTime:       `${String(c.h).padStart(2,'0')}:30`,
      type:          c.type,
      status:        'completed',
      motif:         c.motif,
      fee:           c.fee,
      paymentStatus: 'paid',
      paymentMethod: c.payMethod === 'insurance' ? 'cash' : c.payMethod === 'mobile_money' ? 'orange-money' : c.payMethod,
    });
    await MedicalRecord.create({
      patient:        patients[c.pi].patient._id,
      doctor:         doctors[c.di].doctor._id,
      appointment:    appt._id,
      date:           apptDate,
      type:           c.type === 'teleconsultation' ? 'teleconsultation' : 'consultation',
      vitals:         { bloodPressure: '125/80', heartRate: 78, temperature: 36.7 },
      chiefComplaint: c.motif,
      diagnosis:      c.diag,
      treatment:      'Traitement adapté. Suivi programmé.',
      notes:          'Consultation sans complication.',
      prescriptions:  [],
      followUpDate:   dateAt(c.days - 30),
    });

    const extraLines = c.extraLines ?? [];
    const subtotal   = c.fee + extraLines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    const discount   = c.insProvider ? Math.round(subtotal * (c.insCoverage! / 100)) : 0;
    const total      = subtotal - discount;

    const invNum  = nextInv();
    const invDate = apptDate;
    const payMeth = c.payMethod === 'insurance' ? 'cash' : c.payMethod as any;

    await Invoice.collection.insertOne({
      invoiceNumber:     invNum,
      patient:           patients[c.pi].patient._id,
      dispensings:       [],
      labRequests:       [],
      imagingRequests:   [],
      lines:             [
        { description: `Consultation — ${c.motif}`, quantity: 1, unitPrice: c.fee, totalPrice: c.fee, type: 'consultation' },
        ...extraLines.map(l => ({ ...l, totalPrice: l.quantity * l.unitPrice })),
      ],
      subtotal,
      discount,
      totalAmount:       total,
      ...(c.insProvider && { insuranceProvider: c.insProvider, insuranceCoverage: c.insCoverage }),
      status:            'paid',
      paymentMethod:     payMeth,
      paidAt:            invDate,
      createdBy:         admin._id,
      createdAt:         invDate,
      updatedAt:         invDate,
    });

    volInvoiceTxs.push({
      transactionNumber: nextTx(),
      type:              'income',
      category:          'Consultations médicales',
      description:       `Consultation ${c.motif} — ${patients[c.pi].user.firstName} ${patients[c.pi].user.lastName}`,
      amount:            total,
      date:              invDate,
      paymentMethod:     payMeth === 'mobile_money' ? 'orange_money' : (payMeth === 'card' ? 'card' : (payMeth === 'wave' ? 'wave' : 'cash')),
      reference:         invNum,
      status:            'validated',
      patient:           patients[c.pi].patient._id,
      doctor:            doctors[c.di].doctor._id,
      department:        deptMap[c.deptCode],
      createdBy:         admin._id,
      createdAt:         invDate,
      updatedAt:         invDate,
    });
  }

  console.log(`📋 ${volConsults.length} consultations volumiques créées`);

  // ── 12 demandes labo supplémentaires (complètes) ───────────────────────────

  const volLabData = [
    { pi:0, di:0, days:88, urgency:'routine', tests:[{code:'NFS',r:'13.8 g/dL — GB 7.2 G/L — Plaq 285 G/L',abn:false},{code:'LIPID',r:'CT 5.8 mmol/L — LDL 3.9 — HDL 1.1 — TG 2.1',abn:true,flag:'H',comment:'LDL élevé, renforcer statine'}] },
    { pi:1, di:3, days:87, urgency:'routine', tests:[{code:'GLYC',r:'1.65 g/L',abn:true,flag:'H',comment:'Hyperglycémie persistante'},{code:'HBA1C',r:'8.8%',abn:true,flag:'H',comment:'Déséquilibre glycémique'}] },
    { pi:5, di:0, days:84, urgency:'routine', tests:[{code:'NFS',r:'13.1 g/dL',abn:false},{code:'TPTCA',r:'TP 72% — TCA 1.08',abn:false}] },
    { pi:0, di:0, days:66, urgency:'routine', tests:[{code:'CREAT',r:'72 µmol/L',abn:false},{code:'IONO',r:'Na 141 — K 4.2 — Cl 102',abn:false}] },
    { pi:3, di:3, days:65, urgency:'routine', tests:[{code:'GLYC',r:'1.95 g/L',abn:true,flag:'H',comment:'Hyperglycémie élevée'},{code:'HBA1C',r:'8.2%',abn:true,flag:'H',comment:'Objectif non atteint'},{code:'NFS',r:'14.2 g/dL',abn:false}] },
    { pi:1, di:3, days:63, urgency:'routine', tests:[{code:'GLYC',r:'1.42 g/L',abn:true,flag:'H',comment:'Hyperglycémie modérée — amélioration'},{code:'HBA1C',r:'7.8%',abn:true,flag:'H',comment:'Amélioration — objectif < 7%'}] },
    { pi:5, di:0, days:59, urgency:'routine', tests:[{code:'NFS',r:'13.5 g/dL',abn:false},{code:'TRANS',r:'ASAT 28 U/L — ALAT 32 U/L',abn:false}] },
    { pi:0, di:0, days:43, urgency:'routine', tests:[{code:'NFS',r:'12.9 g/dL',abn:false},{code:'CRP',r:'4.2 mg/L',abn:false}] },
    { pi:6, di:2, days:34, urgency:'routine', tests:[{code:'NFS',r:'11.8 g/dL',abn:true,flag:'L',comment:'Anémie légère de grossesse — supplémentation fer'},{code:'GRPABO',r:'AB Rh+',abn:false}] },
    { pi:4, di:1, days:29, urgency:'urgent',  tests:[{code:'NFS',r:'11.2 G/L leucocytes — GB 12.8 G/L',abn:true,flag:'H',comment:'Hyperleucocytose angine bactérienne'},{code:'CRP',r:'42 mg/L',abn:true,flag:'H',comment:'Syndrome inflammatoire marqué'}] },
    { pi:1, di:3, days:16, urgency:'routine', tests:[{code:'GLYC',r:'1.28 g/L',abn:true,flag:'H',comment:'Amélioration glycémique notable'},{code:'HBA1C',r:'7.2%',abn:true,flag:'H',comment:'Proche objectif — à poursuivre'}] },
    { pi:5, di:0, days:13, urgency:'routine', tests:[{code:'NFS',r:'14.1 g/dL — GB 7.8 G/L',abn:false},{code:'TPTCA',r:'TP 78% — TCA 1.01',abn:false},{code:'CREAT',r:'81 µmol/L',abn:false}] },
  ];

  const volLabInvTxs: object[] = [];
  for (const lr of volLabData) {
    const lrDate  = dateAt(lr.days, 8);
    const lrNum   = nextLab();
    const tests = lr.tests.map(t => ({
      test:   testMap[t.code],
      status: 'completed',
      result: {
        value:       t.r,
        isAbnormal:  t.abn ?? false,
        ...(t.flag    && { flag: t.flag }),
        ...(t.comment && { comment: t.comment }),
        enteredBy:   admin._id,
        enteredAt:   new Date(lrDate.getTime() + 2 * 3600_000),
      },
    }));
    await LabRequest.collection.insertOne({
      requestNumber:     lrNum,
      patient:           patients[lr.pi].patient._id,
      doctor:            doctors[lr.di].doctor._id,
      urgency:           lr.urgency,
      status:            'completed',
      clinicalInfo:      'Bilan de suivi.',
      tests,
      sampleCollectedAt: lrDate,
      completedAt:       new Date(lrDate.getTime() + 3 * 3600_000),
      requestedBy:       admin._id,
      createdAt:         lrDate,
      updatedAt:         lrDate,
    });

    const labTotal = lr.tests.length * 3500;
    const labInvNum = nextInv();
    await Invoice.collection.insertOne({
      invoiceNumber:  labInvNum,
      patient:        patients[lr.pi].patient._id,
      dispensings: [], imagingRequests: [],
      labRequests:    [],
      lines:          lr.tests.map(t => ({ description: `Analyse : ${t.code}`, quantity: 1, unitPrice: 3500, totalPrice: 3500, type: 'lab' })),
      subtotal:       labTotal,
      discount:       0,
      totalAmount:    labTotal,
      status:         'paid',
      paymentMethod:  'cash',
      paidAt:         lrDate,
      createdBy:      admin._id,
      createdAt:      lrDate,
      updatedAt:      lrDate,
    });

    volLabInvTxs.push({
      transactionNumber: nextTx(),
      type:              'income',
      category:          'Laboratoire',
      description:       `Analyses biologiques — ${lrNum}`,
      amount:            labTotal,
      date:              lrDate,
      paymentMethod:     'cash',
      reference:         labInvNum,
      status:            'validated',
      patient:           patients[lr.pi].patient._id,
      createdBy:         admin._id,
      createdAt:         lrDate,
      updatedAt:         lrDate,
    });
  }

  console.log(`🧫 ${volLabData.length} demandes labo volumiques créées`);

  // ── Transactions comptables de volume (recettes + dépenses / 4 mois) ───────

  const months = [
    { label:'M-3', offset:85, revConsult:195000, revPharma:78000,  revLabo:42000,  revImg:85000  },
    { label:'M-2', offset:55, revConsult:248000, revPharma:95000,  revLabo:58000,  revImg:110000 },
    { label:'M-1', offset:25, revConsult:312000, revPharma:118000, revLabo:72000,  revImg:130000 },
    { label:'M0',  offset: 5, revConsult:198000, revPharma:82000,  revLabo:48000,  revImg:95000  },
  ];

  const expenseTemplates = [
    { category:'Ressources humaines', description:'Salaires personnel médical et administratif', amount:850000, method:'bank_transfer' as const },
    { category:'Médicaments & consommables', description:'Approvisionnement pharmacie — Laborex Sénégal', amount:180000, method:'check' as const },
    { category:'Loyer & charges', description:'Loyer local clinique — bailleur Immo Sénégal SA', amount:250000, method:'bank_transfer' as const },
    { category:'Énergie & services', description:'Facture SENELEC + eau SONES', amount:45000, method:'cash' as const },
    { category:'Maintenance équipements', description:'Contrat maintenance équipements médicaux', amount:35000, method:'bank_transfer' as const },
    { category:'Fournitures médicales', description:'Consommables (seringues, gants, compresses, etc.)', amount:28000, method:'cash' as const },
    { category:'Informatique & logiciels', description:'Abonnement logiciel + maintenance matériel informatique', amount:22000, method:'bank_transfer' as const },
    { category:'Communication', description:'Téléphonie + internet fibre optique', amount:18000, method:'cash' as const },
  ];

  const allAccTxs: object[] = [...volInvoiceTxs, ...volLabInvTxs];

  for (const m of months) {
    const mDate = dateAt(m.offset, 16);

    // Recettes globales (résumés mensuels complémentaires)
    allAccTxs.push(
      { transactionNumber: nextTx(), type:'income',  category:'Pharmacie',      description:`Ventes pharmacie — ${m.label}`,                amount:m.revPharma,  date:dateAt(m.offset-2,10), paymentMethod:'cash',          reference:`PHARMA-${m.label}`, status:'validated', createdBy:admin._id, createdAt:dateAt(m.offset-2,10), updatedAt:dateAt(m.offset-2,10) },
      { transactionNumber: nextTx(), type:'income',  category:'Imagerie',       description:`Recettes imagerie médicale — ${m.label}`,       amount:m.revImg,    date:dateAt(m.offset-1,10), paymentMethod:'cash',          reference:`IMG-${m.label}`,   status:'validated', createdBy:admin._id, createdAt:dateAt(m.offset-1,10), updatedAt:dateAt(m.offset-1,10) },
      { transactionNumber: nextTx(), type:'income',  category:'Assurances',     description:`Remboursements assurances reçus — ${m.label}`,  amount:Math.round(m.revConsult*0.35), date:mDate, paymentMethod:'bank_transfer', reference:`ASS-${m.label}`,   status:'validated', createdBy:admin._id, createdAt:mDate, updatedAt:mDate },
    );

    // Dépenses mensuelles
    for (const exp of expenseTemplates) {
      const expDate = dateAt(m.offset + Math.floor(Math.random() * 5), 9);
      const variation = 1 + (Math.random() * 0.1 - 0.05); // ±5%
      allAccTxs.push({
        transactionNumber: nextTx(),
        type:              'expense',
        category:          exp.category,
        description:       `${exp.description} — ${m.label}`,
        amount:            Math.round(exp.amount * variation),
        date:              expDate,
        paymentMethod:     exp.method,
        status:            'validated',
        validatedBy:       admin._id,
        validatedAt:       expDate,
        createdBy:         admin._id,
        createdAt:         expDate,
        updatedAt:         expDate,
      });
    }
  }

  await AccountingTransaction.collection.insertMany(allAccTxs);
  console.log(`💰 ${allAccTxs.length} transactions comptables insérées (recettes + dépenses sur 4 mois)`);

  // ── Messagerie : conversations de démo ───────────────────────────────────────
  // Récupérer l'adminUser (créé en step 2)
  const adminUser2 = await User.findOne({ email: 'admin@medicare.sn' });
  const doctorUser = await User.findOne({ email: 'a.diallo@medicare.sn' });
  const nurseUser  = staffMembers.find(s => s.email === 'a.dieng@medicare.sn')!;
  const secUser    = staffMembers.find(s => s.email === 'c.faye@medicare.sn')!;

  if (adminUser2 && doctorUser) {
    // Conv directe : Admin ↔ Dr Diallo
    const conv1 = await Conversation.create({
      type: 'direct', participants: [adminUser2._id, doctorUser._id],
      createdBy: adminUser2._id, lastActivity: minsAgo(15),
    });
    await Message.insertMany([
      { conversation: conv1._id, sender: adminUser2._id, content: 'Bonjour Dr. Diallo, pouvez-vous consulter la patiente Awa Sarr en chambre 204 ?', type: 'text', readBy: [{ user: adminUser2._id, readAt: minsAgo(20) }, { user: doctorUser._id, readAt: minsAgo(15) }], createdAt: minsAgo(20) },
      { conversation: conv1._id, sender: doctorUser._id, content: "Bien sûr, j'y vais dans 10 minutes. Sa tension était à quel niveau lors du dernier contrôle ?", type: 'text', readBy: [{ user: doctorUser._id, readAt: minsAgo(15) }, { user: adminUser2._id, readAt: minsAgo(14) }], createdAt: minsAgo(15) },
      { conversation: conv1._id, sender: adminUser2._id, content: '190/120 il y a 1h, maintenant 160/100. Elle est stabilisée mais surveiller de près.', type: 'text', readBy: [{ user: adminUser2._id, readAt: minsAgo(12) }], createdAt: minsAgo(12) },
    ]);
    await Conversation.findByIdAndUpdate(conv1._id, { lastMessage: (await Message.findOne({ conversation: conv1._id }).sort({ createdAt: -1 }))!._id });

    // Conv directe : Admin ↔ Infirmière Dieng
    const conv2 = await Conversation.create({
      type: 'direct', participants: [adminUser2._id, nurseUser._id],
      createdBy: adminUser2._id, lastActivity: minsAgo(45),
    });
    await Message.insertMany([
      { conversation: conv2._id, sender: nurseUser._id, content: 'Bonjour, les constantes du patient en chambre 108 sont préoccupantes. SpO2 à 88%.', type: 'text', readBy: [{ user: nurseUser._id, readAt: minsAgo(50) }, { user: adminUser2._id, readAt: minsAgo(45) }], createdAt: minsAgo(50) },
      { conversation: conv2._id, sender: adminUser2._id, content: 'Merci pour le signalement. J\'alerte le Dr Touré immédiatement et je vous envoie du matériel.', type: 'text', readBy: [{ user: adminUser2._id, readAt: minsAgo(45) }], createdAt: minsAgo(45) },
    ]);
    await Conversation.findByIdAndUpdate(conv2._id, { lastMessage: (await Message.findOne({ conversation: conv2._id }).sort({ createdAt: -1 }))!._id });

    // Groupe : Équipe médicale
    const conv3 = await Conversation.create({
      type: 'group', name: 'Équipe médicale — Général',
      participants: [adminUser2._id, doctorUser._id, nurseUser._id, secUser._id],
      createdBy: adminUser2._id, lastActivity: minsAgo(5),
    });
    await Message.insertMany([
      { conversation: conv3._id, sender: adminUser2._id, content: 'Rappel : réunion de service ce vendredi à 14h00 en salle de conférence.', type: 'text', readBy: [{ user: adminUser2._id, readAt: minsAgo(120) }], createdAt: minsAgo(120) },
      { conversation: conv3._id, sender: doctorUser._id, content: 'Confirmé pour moi. Y a-t-il un ordre du jour particulier ?', type: 'text', readBy: [{ user: doctorUser._id, readAt: minsAgo(110) }], createdAt: minsAgo(110) },
      { conversation: conv3._id, sender: adminUser2._id, content: 'Oui : révision des protocoles urgences + présentation des nouveaux équipements de cardio.', type: 'text', readBy: [{ user: adminUser2._id, readAt: minsAgo(105) }], createdAt: minsAgo(105) },
      { conversation: conv3._id, sender: nurseUser._id,  content: "Je serai là. Peut-on aussi aborder le planning des gardes du mois prochain ?", type: 'text', readBy: [{ user: nurseUser._id, readAt: minsAgo(5) }], createdAt: minsAgo(5) },
    ]);
    await Conversation.findByIdAndUpdate(conv3._id, { lastMessage: (await Message.findOne({ conversation: conv3._id }).sort({ createdAt: -1 }))!._id });
  }
  console.log('💬 3 conversations de messagerie créées (2 directes + 1 groupe)');

  // 25. Rapports archivés ─────────────────────────────────────────────────────
  // Produits en dernier, sur les données qui précèdent : ce sont de vrais
  // instantanés, identiques à ceux qu'aurait générés le planificateur mensuel.
  const repFrom = new Date(Date.now() - 30 * 86400_000);
  const repTo   = new Date();
  for (const type of ['activite', 'recettes'] as const) {
    await generateReport(type, { from: repFrom, to: repTo, filters: {} }, { scheduled: true });
  }
  console.log('📊 2 rapports mensuels archivés (activité, recettes)');

  // ── Résumé ──────────────────────────────────────────────────────────────────
  console.log('\n════════════════════════════════════════');
  console.log('✅ Seed termine — MediCare 360');
  console.log('════════════════════════════════════════');
  console.log('🔑 Comptes disponibles :');
  console.log('   Admin   → admin@medicare.sn        / Admin@2026!');
  console.log('   Médecin → a.diallo@medicare.sn     / Doctor@2026!  (Cardiologue)');
  console.log('   Médecin → m.sow@medicare.sn        / Doctor@2026!  (Pédiatre)');
  console.log('   Médecin → f.ndiaye@medicare.sn     / Doctor@2026!  (Gynécologue)');
  console.log('   Médecin → i.toure@medicare.sn      / Doctor@2026!  (Généraliste)');
  console.log('   Patient → awa.sarr@email.sn         / Patient@2026! (Cardio+Généraliste)');
  console.log('   Patient → c.ndiaye@email.sn         / Patient@2026! (Généraliste)');
  console.log('   Patient → bineta.fall@email.sn      / Patient@2026! (Gynéco)');
  console.log('   Patient → i.balde@email.sn          / Patient@2026! (Cardio+Généraliste)');
  console.log('   Patient → m.cisse@email.sn          / Patient@2026! (Pédiatre+Généraliste)');
  console.log('   Patient → o.diop@email.sn           / Patient@2026! (Cardio+Généraliste)');
  console.log('   Patient → r.mbaye@email.sn          / Patient@2026! (Gynéco+Généraliste)');
  console.log('   Patient → b.gueye@email.sn          / Patient@2026! (Pédiatre+Généraliste)');
  console.log('   Staff   → a.dieng@medicare.sn       / Staff@2026!   (Infirmière)');
  console.log('   Staff   → m.kane@medicare.sn        / Staff@2026!   (Infirmier)');
  console.log('   Staff   → s.ba@medicare.sn          / Staff@2026!   (Infirmière)');
  console.log('   Staff   → c.faye@medicare.sn        / Staff@2026!   (Secrétaire)');
  console.log('   Staff   → o.mboup@medicare.sn       / Staff@2026!   (Chauffeur)');
  console.log('   Staff   → p.diatta@medicare.sn      / Staff@2026!   (Ambulancier — permis expiré ⚠️)');
  console.log('════════════════════════════════════════\n');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('❌ Seed échoué :', err);
  process.exit(1);
});
