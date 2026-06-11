/**
 * Script de seed — MediCare
 * Usage : npm run seed
 *
 * Insère : 6 depts, 1 admin, 4 médecins, 8 patients, 5 RDV, 10 urgences,
 *          20 analyses labo, 5 demandes labo,
 *          20 médicaments, 25 lots de stock, 5 dispensations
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
      dpe: true, admissions: true, hospitalisation: false, urgences: true,
      agenda: true, consultations: true, teleconsultation: true, bloc: false,
      maternite: false, laboratoire: true, imagerie: false, pharmacie: true,
      soinsInfirmiers: true, facturation: true, paiements: true, assurances: true,
      comptabilite: false, approvisionnement: false, personnel: true,
      planning: false, conges: false, analytique: true, rapports: true,
      qualite: false, notifications: true, messagerie: true, portailPatient: true,
      equipements: false, transport: false, morgue: false,
    },
    isConfigured: true,
  });
  console.log('⚙️  Paramètres créés');

  // 0b. Rôles par défaut
  await Role.insertMany(DEFAULT_ROLES);
  console.log(`🔑 ${DEFAULT_ROLES.length} rôles créés`);

  // 1. Départements
  const depts = await Department.insertMany(DEPARTMENTS_DATA);
  const deptMap = Object.fromEntries(depts.map(d => [d.code, d._id]));
  console.log(`📁 ${depts.length} départements créés`);

  // 2. Admin
  const admin = await User.create({
    firstName: 'Admin', lastName: 'MediCare',
    email: 'admin@medicare.sn', password: 'Admin@2026!',
    role: 'admin', phone: '+221338221400',
  });
  console.log(`👤 Admin créé : admin@medicare.sn / Admin@2026!`);

  // 3. Médecins
  const doctors: { user: InstanceType<typeof User>; doctor: InstanceType<typeof Doctor> }[] = [];
  for (const d of DOCTORS_DATA) {
    const user = await User.create({
      firstName: d.firstName, lastName: d.lastName,
      email: d.email, password: 'Doctor@2026!', role: 'doctor',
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
  await Invoice.create({
    invoiceNumber: 'FAC-2026-0001',
    patient:    patients[1].patient._id,
    dispensings: inv_d1 ? [inv_d1._id] : [],
    lines: [
      { description: 'Metformine 850 mg',              quantity: 30, unitPrice: 100, totalPrice: 3000, type: 'pharmacy' },
      { description: 'Glibenclamide 5 mg',             quantity: 30, unitPrice: 80,  totalPrice: 2400, type: 'pharmacy' },
      { description: 'Acide acétylsalicylique 100 mg', quantity: 30, unitPrice: 60,  totalPrice: 1800, type: 'pharmacy' },
    ],
    subtotal: 7200, discount: 0, totalAmount: 7200,
    status: 'paid', paymentMethod: 'cash', paidAt: minsAgoD(115),
    notes: 'Renouvellement ordonnance mensuelle — Diabète type 2',
    createdBy: admin._id,
  });

  // FAC-2026-0002 — Awa Sarr — Traitement HTA + dyslipidémie — Envoyée
  await Invoice.create({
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
    status: 'sent', sentAt: minsAgoD(230),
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
  await Invoice.create({
    invoiceNumber: 'FAC-2026-0005',
    patient:    patients[7].patient._id,
    dispensings: inv_d3 ? [inv_d3._id] : [],
    lines: [
      { description: 'Amoxicilline 500 mg', quantity: 21, unitPrice: 150, totalPrice: 3150, type: 'pharmacy' },
      { description: 'Ibuprofène 400 mg',   quantity: 15, unitPrice: 75,  totalPrice: 1125, type: 'pharmacy' },
    ],
    subtotal: 4275, discount: 0, totalAmount: 4275,
    status: 'paid', paymentMethod: 'mobile_money', paidAt: minsAgoD(40),
    createdBy: admin._id,
  });

  // FAC-2026-0006 — Cheikh Ndiaye — Bilan trimestriel labo — Payée (assurance)
  await Invoice.create({
    invoiceNumber: 'FAC-2026-0006',
    patient:    patients[1].patient._id,
    labRequests: inv_lr3 ? [inv_lr3._id] : [],
    lines: [
      { description: 'Analyse : Glycémie à jeun (GLYC)',      quantity: 1, unitPrice: 2500, totalPrice: 2500, type: 'lab' },
      { description: 'Analyse : Hémoglobine Glyquée HbA1c',   quantity: 1, unitPrice: 8000, totalPrice: 8000, type: 'lab' },
    ],
    subtotal: 10500, discount: 7350, totalAmount: 3150,
    insuranceProvider: 'NSIA', insuranceCoverage: 70,
    status: 'paid', paymentMethod: 'insurance', paidAt: minsAgoD(100),
    createdBy: admin._id,
  });

  console.log('🧾 6 factures créées (3 payées, 1 envoyée, 2 brouillons)');

  // ── Résumé ──────────────────────────────────────────────────────────────────
  console.log('\n════════════════════════════════════════');
  console.log('✅ Seed terminé — MediCare 360');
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
  console.log('════════════════════════════════════════\n');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('❌ Seed échoué :', err);
  process.exit(1);
});
