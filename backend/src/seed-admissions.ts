/**
 * Script autonome : seed admissions + chambres
 * Lance avec : npx ts-node src/seed-admissions.ts
 * Ne supprime PAS les autres collections.
 */
import mongoose from 'mongoose';
import dotenv   from 'dotenv';
dotenv.config();

import { Patient }   from './models/patient.model';
import { Doctor }    from './models/doctor.model';
import { Department} from './models/department.model';
import { User }      from './models/user.model';
import { Admission } from './models/admission.model';
import { Room }      from './models/room.model';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/medicare';

async function seedAdmissions() {
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connecté à MongoDB');

  // ── Charger les données existantes ────────────────────────────────────────────
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) { console.error('❌ Aucun admin trouvé. Lancez d\'abord le seed principal.'); process.exit(1); }

  const patients    = await Patient.find().populate('user', 'firstName lastName').limit(10);
  const doctors     = await Doctor.find().limit(6);
  const departments = await Department.find();

  if (patients.length === 0) { console.error('❌ Aucun patient trouvé. Lancez d\'abord le seed principal.'); process.exit(1); }
  if (doctors.length  === 0) { console.error('❌ Aucun médecin trouvé.'); process.exit(1); }

  const deptByCode = Object.fromEntries(departments.map(d => [d.code, d._id]));
  const doctorIds  = doctors.map(d => d._id);

  // ── Chambres ──────────────────────────────────────────────────────────────────
  await Room.deleteMany({});

  const roomDefs = [
    // Cardiologie
    { number: '101',   department: deptByCode['cardio'],    floor: '1er étage', type: 'standard'    },
    { number: '102',   department: deptByCode['cardio'],    floor: '1er étage', type: 'private'     },
    { number: '103',   department: deptByCode['cardio'],    floor: '1er étage', type: 'standard'    },
    { number: 'CC-1',  department: deptByCode['cardio'],    floor: '1er étage', type: 'icu', notes: 'Unité de soins coronaires' },
    // Pédiatrie
    { number: '201',   department: deptByCode['pediatric'], floor: '2e étage',  type: 'standard'    },
    { number: '202',   department: deptByCode['pediatric'], floor: '2e étage',  type: 'standard'    },
    { number: '203',   department: deptByCode['pediatric'], floor: '2e étage',  type: 'private'     },
    // Gynécologie
    { number: '301',   department: deptByCode['gyno'],      floor: '3e étage',  type: 'maternity'   },
    { number: '302',   department: deptByCode['gyno'],      floor: '3e étage',  type: 'maternity'   },
    { number: '303',   department: deptByCode['gyno'],      floor: '3e étage',  type: 'private'     },
    // Médecine générale
    { number: '401',   department: deptByCode['general'],   floor: '4e étage',  type: 'standard'    },
    { number: '402',   department: deptByCode['general'],   floor: '4e étage',  type: 'standard'    },
    { number: '403',   department: deptByCode['general'],   floor: '4e étage',  type: 'private'     },
    { number: '404',   department: deptByCode['general'],   floor: '4e étage',  type: 'standard'    },
    { number: 'OBS-1', department: deptByCode['general'],   floor: '4e étage',  type: 'observation', notes: 'Salle d\'observation 24h' },
  ].filter(r => r.department); // ignore les services qui n'existent pas

  const rooms = await Room.insertMany(roomDefs);
  console.log(`🛏  ${rooms.length} chambres créées`);

  const roomByNumber = Object.fromEntries(rooms.map(r => [`${r.number}-${String(r.department)}`, r]));
  const getRoom = (num: string, deptCode: string) =>
    roomByNumber[`${num}-${String(deptByCode[deptCode])}`] ?? null;

  // ── Admissions ────────────────────────────────────────────────────────────────
  await Admission.deleteMany({});

  const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

  const admDefs: any[] = [];

  // Patient 0 — Cardiologie, En soins, chambre 101
  if (patients[0] && deptByCode['cardio'] && doctorIds[0]) {
    const room101 = getRoom('101', 'cardio');
    admDefs.push({
      patient:         patients[0]._id,
      doctor:          doctorIds[0],
      department:      deptByCode['cardio'],
      roomRef:         room101?._id,
      room:            '101',
      admissionDate:   ago(5),
      status:          'in-care',
      motif:           'Insuffisance cardiaque décompensée avec dyspnée d\'effort',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '145/90', heartRate: 98, temperature: 37.2, oxygenSaturation: 92, weight: 68 },
      notes:           'Patiente connue pour cardiopathie dilatée. Augmentation du traitement diurétique. ECG : FA à 98 bpm.',
      createdBy:       admin._id,
    });
    if (room101) await Room.findByIdAndUpdate(room101._id, { status: 'occupied' });
  }

  // Patient 1 — Médecine générale, Admis, chambre 401
  if (patients[1] && deptByCode['general'] && doctorIds[3 < doctorIds.length ? 3 : 0]) {
    const room401 = getRoom('401', 'general');
    admDefs.push({
      patient:         patients[1]._id,
      doctor:          doctorIds[Math.min(3, doctorIds.length - 1)],
      department:      deptByCode['general'],
      roomRef:         room401?._id,
      room:            '401',
      admissionDate:   ago(2),
      status:          'admitted',
      motif:           'Pneumonie communautaire avec fièvre à 39,8°C',
      admissionSource: 'consultation',
      vitals: { bloodPressure: '118/72', heartRate: 105, temperature: 39.8, oxygenSaturation: 94 },
      notes:           'Antibiothérapie IV initiée (Amoxicilline 3g/j). Bilan biologique en cours. Rx thorax : infiltrat lobe inférieur droit.',
      createdBy:       admin._id,
    });
    if (room401) await Room.findByIdAndUpdate(room401._id, { status: 'occupied' });
  }

  // Patient 2 — Gynécologie, Admis, chambre 301
  if (patients[2] && deptByCode['gyno'] && doctorIds[2 < doctorIds.length ? 2 : 0]) {
    const room301 = getRoom('301', 'gyno');
    admDefs.push({
      patient:         patients[2]._id,
      doctor:          doctorIds[Math.min(2, doctorIds.length - 1)],
      department:      deptByCode['gyno'],
      roomRef:         room301?._id,
      room:            '301',
      admissionDate:   ago(1),
      status:          'admitted',
      motif:           'Grossesse 36 SA — Pré-éclampsie sévère (TA 168/110)',
      admissionSource: 'consultation',
      vitals: { bloodPressure: '168/110', heartRate: 92, temperature: 37.0, oxygenSaturation: 98, weight: 78 },
      notes:           'Monitoring fœtal en continu. Traitement antihypertenseur IV. Surveillance TA toutes les heures. Sulfate de magnésium en cours.',
      createdBy:       admin._id,
    });
    if (room301) await Room.findByIdAndUpdate(room301._id, { status: 'occupied' });
  }

  // Patient 3 — Cardiologie, Sorti, chambre 102
  if (patients[3] && deptByCode['cardio'] && doctorIds[0]) {
    admDefs.push({
      patient:         patients[3]._id,
      doctor:          doctorIds[0],
      department:      deptByCode['cardio'],
      room:            '102',
      admissionDate:   ago(8),
      dischargeDate:   ago(1),
      status:          'discharged',
      motif:           'Syndrome coronarien aigu — NSTEMI',
      diagnosis:       'NSTEMI — Angioplastie coronaire réussie sur IVA',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '160/95', heartRate: 88, temperature: 36.9, oxygenSaturation: 96 },
      notes:           'Prise en charge cardiologique complète. Coronarographie J2 : sténose 90% IVA proximale. Angioplastie + stent actif.',
      dischargeNotes:  'Sortie à J7. Double antiagrégation : Aspirine 100mg + Ticagrélor 90mg x2/j pendant 12 mois. Statine haute dose. Suivi cardio à J30.',
      createdBy:       admin._id,
    });
    // room102 stays available (patient discharged)
  }

  // Patient 4 — Pédiatrie, En soins, chambre 201
  if (patients[4] && deptByCode['pediatric'] && doctorIds[1 < doctorIds.length ? 1 : 0]) {
    const room201 = getRoom('201', 'pediatric');
    admDefs.push({
      patient:         patients[4]._id,
      doctor:          doctorIds[Math.min(1, doctorIds.length - 1)],
      department:      deptByCode['pediatric'],
      roomRef:         room201?._id,
      room:            '201',
      admissionDate:   ago(3),
      status:          'in-care',
      motif:           'Paludisme grave avec anémie sévère (Hb 5,2 g/dL)',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '100/60', heartRate: 128, temperature: 40.1, oxygenSaturation: 93, weight: 24 },
      notes:           'Artésunate IV débuté J1. Transfusion CG J2 (2 poches). Bonne évolution J3 : apyrétique, Hb 8,4 g/dL. Relais oral prévu J4.',
      createdBy:       admin._id,
    });
    if (room201) await Room.findByIdAndUpdate(room201._id, { status: 'occupied' });
  }

  // Patient 5 — Cardiologie USI, En soins, chambre CC-1
  if (patients[5 < patients.length ? 5 : 0] && deptByCode['cardio'] && doctorIds[0]) {
    const roomCCU = getRoom('CC-1', 'cardio');
    admDefs.push({
      patient:         patients[Math.min(5, patients.length - 1)]._id,
      doctor:          doctorIds[0],
      department:      deptByCode['cardio'],
      roomRef:         roomCCU?._id,
      room:            'CC-1',
      admissionDate:   ago(1),
      status:          'in-care',
      motif:           'Arrêt cardiorespiratoire récupéré — soins post-réanimation',
      admissionSource: 'urgences',
      vitals: { bloodPressure: '95/60', heartRate: 72, temperature: 36.5, oxygenSaturation: 99 },
      notes:           'Admis en USI coronaire après ACR récupéré. Hypothermie thérapeutique terminée. Ventilation mécanique en cours de sevrage. IRM cérébrale programmée.',
      createdBy:       admin._id,
    });
    if (roomCCU) await Room.findByIdAndUpdate(roomCCU._id, { status: 'occupied' });
  }

  // Chambre 402 en maintenance
  const room402 = getRoom('402', 'general');
  if (room402) await Room.findByIdAndUpdate(room402._id, { status: 'maintenance', notes: 'Rénovation peinture — disponible dans 3 jours' });

  const inserted = await Admission.insertMany(admDefs);
  console.log(`🏥 ${inserted.length} admissions créées`);

  // Update room currentAdmission refs
  for (const adm of inserted) {
    if ((adm as any).roomRef) {
      await Room.findByIdAndUpdate((adm as any).roomRef, { currentAdmission: adm._id });
    }
  }

  // ── Résumé ────────────────────────────────────────────────────────────────────
  const stats = await Room.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const bySt  = Object.fromEntries(stats.map(s => [s._id, s.count]));

  console.log('\n════════════════════════════════════════');
  console.log('✅ Seed admissions terminé');
  console.log(`   🛏  Chambres : ${rooms.length} total · ${bySt['available'] ?? 0} dispo · ${bySt['occupied'] ?? 0} occupées · ${bySt['maintenance'] ?? 0} maintenance`);
  console.log(`   🏥 Admissions : ${inserted.length} créées (${inserted.filter(a => (a as any).status !== 'discharged').length} actives)`);
  console.log('════════════════════════════════════════\n');

  await mongoose.disconnect();
}

seedAdmissions().catch(err => {
  console.error('❌ Erreur :', err.message);
  process.exit(1);
});
