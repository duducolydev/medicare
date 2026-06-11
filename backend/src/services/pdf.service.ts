import PDFDocument from 'pdfkit';

// ── Types ────────────────────────────────────────────────────────────────────

export interface ClinicInfo {
  name: string;
  structureType?:      string;
  registrationNumber?: string;
  slogan?:             string;
  address: string;
  phones: string[];
  email: string;
  logo?: string;
}

export interface DoctorInfo {
  firstName: string;
  lastName: string;
  specialty: string;
  licenseNumber: string;
}

export interface PatientInfo {
  firstName: string;
  lastName: string;
  patientId: string;
  dateOfBirth?: Date;
  gender?: string;
}

export interface Medication {
  name: string;
  dosage: string;
  instructions: string;
  duration: string;
}

export interface OrdonnanceData {
  clinic: ClinicInfo;
  doctor: DoctorInfo;
  patient: PatientInfo;
  date: Date;
  medications: Medication[];
  notes?: string;
}

export interface AnalysesData {
  clinic: ClinicInfo;
  doctor: DoctorInfo;
  patient: PatientInfo;
  date: Date;
  tests: { name: string; code?: string }[];
  clinicalReason?: string;
  urgency: 'normal' | 'urgent' | 'stat';
  notes?: string;
}

export interface ConsultationVitals {
  bloodPressure?:    string;
  heartRate?:        number;
  temperature?:      number;
  weight?:           number;
  height?:           number;
  oxygenSaturation?: number;
}

export interface ConsultationPrescription {
  medication:    string;
  dosage:        string;
  frequency:     string;
  duration:      string;
  instructions?: string;
}

export interface ConsultationData {
  clinic:         ClinicInfo;
  doctor:         DoctorInfo;
  patient:        PatientInfo;
  date:           Date;
  type:           string;
  vitals?:        ConsultationVitals;
  chiefComplaint?: string;
  symptoms?:      string;
  examination?:   string;
  diagnosis?:     string;
  treatment?:     string;
  prescriptions:  ConsultationPrescription[];
  notes?:         string;
  followUpDate?:  Date;
}

// ── Constantes visuelles ─────────────────────────────────────────────────────

const C = {
  blue:   '#1E40AF',
  blueLt: '#EFF6FF',
  green:  '#059669',
  dark:   '#111827',
  gray:   '#6B7280',
  mid:    '#374151',
  border: '#E5E7EB',
  orange: '#D97706',
  orangeLt: '#FEF3C7',
  red:    '#DC2626',
  redLt:  '#FEE2E2',
  grayLt: '#F3F4F6',
};

// ── Utilitaires ───────────────────────────────────────────────────────────────

function bufferFromDoc(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end',  () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

function formatDateFr(d: Date): string {
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function ageStr(dob: Date): string {
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return `${age} ans`;
}

// ── Composants graphiques ─────────────────────────────────────────────────────

const STRUCTURE_TYPE_LABEL: Record<string, string> = {
  cabinet: 'Cabinet médical', clinique: 'Clinique', hopital: 'Hôpital',
  'centre-sante': 'Centre de santé', dispensaire: 'Dispensaire',
  polyclinique: 'Polyclinique', laboratoire: 'Laboratoire', pharmacie: 'Pharmacie',
};

function drawHeader(doc: PDFKit.PDFDocument, clinic: ClinicInfo) {
  doc.rect(0, 0, doc.page.width, 88).fill(C.blue);
  doc.rect(0, 88, doc.page.width, 4).fill(C.green);

  let textX = 50;
  let textW = doc.page.width - 100;

  if (clinic.logo) {
    try {
      const b64 = clinic.logo.includes(',') ? clinic.logo.split(',')[1] : clinic.logo;
      doc.image(Buffer.from(b64, 'base64'), 10, 10, { height: 68 });
      textX = 90;
      textW = doc.page.width - 140;
    } catch { /* logo invalide : on ignore */ }
  }

  doc.font('Helvetica-Bold').fontSize(20).fillColor('white')
    .text(clinic.name, textX, 10, { width: textW });

  const metaLine = [
    clinic.structureType ? STRUCTURE_TYPE_LABEL[clinic.structureType] ?? clinic.structureType : '',
    clinic.registrationNumber ? `Agr. ${clinic.registrationNumber}` : '',
  ].filter(Boolean).join('  ·  ');
  let infoY = 34;
  if (metaLine) {
    doc.font('Helvetica').fontSize(8).fillColor('rgba(255,255,255,0.75)')
      .text(metaLine, textX, infoY, { width: textW });
    infoY += 12;
  }

  const contact = [clinic.address, ...(clinic.phones.length ? [clinic.phones.join(' / ')] : []), clinic.email]
    .filter(Boolean).join('   |   ');
  if (contact) {
    doc.font('Helvetica').fontSize(8.5).fillColor('white')
      .text(contact, textX, infoY, { width: textW });
    infoY += 13;
  }

  if (clinic.slogan && infoY <= 72) {
    doc.font('Helvetica').fontSize(8).fillColor('rgba(255,255,255,0.75)')
      .text(clinic.slogan, textX, infoY, { width: textW });
  }

  doc.fillColor(C.dark);
}

function sectionTitle(doc: PDFKit.PDFDocument, title: string, y: number): number {
  doc.rect(50, y, doc.page.width - 100, 24).fill(C.blueLt);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.blue)
    .text(title, 60, y + 7);
  doc.fillColor(C.dark);
  return y + 30;
}

function field(doc: PDFKit.PDFDocument, label: string, value: string, x: number, y: number, w = 210) {
  doc.font('Helvetica').fontSize(7.5).fillColor(C.gray).text(label, x, y);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(C.dark).text(value, x, y + 11, { width: w });
}

function hline(doc: PDFKit.PDFDocument, y: number) {
  doc.moveTo(50, y).lineTo(doc.page.width - 50, y).strokeColor(C.border).lineWidth(0.8).stroke();
}

function footer(doc: PDFKit.PDFDocument, clinicName: string) {
  const fy = doc.page.height - 26;
  doc.rect(0, fy, doc.page.width, 26).fill(C.blueLt);
  doc.font('Helvetica').fontSize(7.5).fillColor(C.gray)
    .text(
      `Document genere le ${formatDateFr(new Date())}  -  ${clinicName}  -  Confidentiel`,
      50, fy + 8,
      { align: 'center', width: doc.page.width - 100 }
    );
}

function signBox(doc: PDFKit.PDFDocument, doctor: DoctorInfo) {
  const sigY = doc.page.height - 130;
  doc.rect(doc.page.width - 205, sigY, 150, 72).strokeColor(C.border).lineWidth(1).stroke();
  doc.font('Helvetica').fontSize(8.5).fillColor(C.gray)
    .text('Signature et cachet', doc.page.width - 200, sigY + 6, { width: 140, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(9).fillColor(C.dark)
    .text(`Dr. ${doctor.firstName} ${doctor.lastName}`, doc.page.width - 200, sigY + 52, { width: 140, align: 'center' });
}

// ── Ordonnance ────────────────────────────────────────────────────────────────

export async function generateOrdonnancePdf(data: OrdonnanceData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 0, bottom: 40, left: 50, right: 50 } });

  drawHeader(doc, data.clinic);
  let y = 108;

  // Titre + date
  doc.font('Helvetica-Bold').fontSize(17).fillColor(C.dark)
    .text('ORDONNANCE MEDICALE', 50, y, { align: 'center', width: doc.page.width - 100 });
  y += 28;
  doc.font('Helvetica').fontSize(9).fillColor(C.gray)
    .text(`Date : ${formatDateFr(data.date)}`, 50, y, { align: 'right', width: doc.page.width - 100 });
  y += 18;
  hline(doc, y); y += 14;

  // Medecin
  y = sectionTitle(doc, 'MEDECIN PRESCRIPTEUR', y);
  field(doc, 'Nom', `Dr. ${data.doctor.firstName} ${data.doctor.lastName}`, 60, y);
  field(doc, 'Specialite', data.doctor.specialty, 310, y);
  y += 36;
  field(doc, 'N° Ordre', data.doctor.licenseNumber, 60, y);
  y += 32;
  hline(doc, y); y += 14;

  // Patient
  y = sectionTitle(doc, 'PATIENT', y);
  const nomPatient = `${data.patient.firstName.toUpperCase()} ${data.patient.lastName.toUpperCase()}`;
  field(doc, 'Nom complet', nomPatient, 60, y);
  field(doc, 'Identifiant', data.patient.patientId, 310, y);
  y += 36;
  if (data.patient.dateOfBirth) {
    field(doc, 'Date de naissance', `${formatDateFr(data.patient.dateOfBirth)} (${ageStr(data.patient.dateOfBirth)})`, 60, y);
  }
  if (data.patient.gender) {
    const g = data.patient.gender === 'M' ? 'Masculin' : data.patient.gender === 'F' ? 'Feminin' : 'Autre';
    field(doc, 'Sexe', g, 310, y);
  }
  y += 32;
  hline(doc, y); y += 14;

  // Prescriptions
  y = sectionTitle(doc, 'PRESCRIPTIONS', y);
  doc.font('Helvetica-Bold').fontSize(16).fillColor(C.blue).text('Rp/', 60, y);
  y += 26;

  data.medications.forEach((med, i) => {
    if (y > doc.page.height - 160) { doc.addPage(); y = 50; }
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.dark)
      .text(`${i + 1}. ${med.name}`, 72, y);
    y += 16;
    doc.font('Helvetica').fontSize(9.5).fillColor(C.mid)
      .text(`Dosage : ${med.dosage}`, 92, y);
    y += 13;
    doc.text(`Duree : ${med.duration}`, 92, y);
    y += 13;
    if (med.instructions) {
      doc.font('Helvetica').fontSize(9).fillColor(C.gray)
        .text(`${med.instructions}`, 92, y, { width: doc.page.width - 145 });
      y += 13;
    }
    y += 6;
  });

  // Notes
  if (data.notes) {
    y += 8;
    hline(doc, y); y += 14;
    y = sectionTitle(doc, 'OBSERVATIONS', y);
    doc.font('Helvetica').fontSize(10).fillColor(C.dark)
      .text(data.notes, 60, y, { width: doc.page.width - 120 });
  }

  signBox(doc, data.doctor);
  footer(doc, data.clinic.name);

  return bufferFromDoc(doc);
}

// ── Demande d'analyses ────────────────────────────────────────────────────────

export async function generateAnalysesPdf(data: AnalysesData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 0, bottom: 40, left: 50, right: 50 } });

  drawHeader(doc, data.clinic);
  let y = 108;

  // Titre + date + badge urgence
  doc.font('Helvetica-Bold').fontSize(17).fillColor(C.dark)
    .text("DEMANDE D'ANALYSES MEDICALES", 50, y, { align: 'center', width: doc.page.width - 100 });
  y += 28;
  doc.font('Helvetica').fontSize(9).fillColor(C.gray)
    .text(`Date : ${formatDateFr(data.date)}`, 50, y, { align: 'right', width: doc.page.width - 100 });
  y += 18;

  const urgMap: Record<string, [string, string, string]> = {
    normal: ['NORMALE', C.gray,   C.grayLt],
    urgent: ['URGENT',  C.orange, C.orangeLt],
    stat:   ['STAT',    C.red,    C.redLt],
  };
  const [urgLabel, urgColor, urgBg] = urgMap[data.urgency];
  doc.rect(50, y, 100, 22).fill(urgBg);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(urgColor)
    .text(`Urgence : ${urgLabel}`, 54, y + 5, { width: 92 });
  doc.fillColor(C.dark);
  y += 34;

  hline(doc, y); y += 14;

  // Medecin
  y = sectionTitle(doc, 'MEDECIN PRESCRIPTEUR', y);
  field(doc, 'Nom', `Dr. ${data.doctor.firstName} ${data.doctor.lastName}`, 60, y);
  field(doc, 'Specialite', data.doctor.specialty, 310, y);
  y += 36;
  field(doc, 'N° Ordre', data.doctor.licenseNumber, 60, y);
  y += 32;
  hline(doc, y); y += 14;

  // Patient
  y = sectionTitle(doc, 'PATIENT', y);
  const nomP = `${data.patient.firstName.toUpperCase()} ${data.patient.lastName.toUpperCase()}`;
  field(doc, 'Nom complet', nomP, 60, y);
  field(doc, 'Identifiant', data.patient.patientId, 310, y);
  y += 36;
  if (data.patient.dateOfBirth) {
    field(doc, 'Date de naissance', `${formatDateFr(data.patient.dateOfBirth)} (${ageStr(data.patient.dateOfBirth)})`, 60, y);
  }
  y += 32;
  hline(doc, y); y += 14;

  // Analyses
  y = sectionTitle(doc, 'ANALYSES DEMANDEES', y);
  y += 4;

  data.tests.forEach(test => {
    if (y > doc.page.height - 140) { doc.addPage(); y = 50; }
    doc.rect(66, y + 1, 11, 11).strokeColor(C.blue).lineWidth(1.2).stroke();
    doc.font('Helvetica').fontSize(11).fillColor(C.dark)
      .text(`${test.name}${test.code ? `  (${test.code})` : ''}`, 88, y, { width: doc.page.width - 145 });
    y += 20;
  });

  // Motif clinique
  if (data.clinicalReason) {
    y += 8;
    hline(doc, y); y += 14;
    y = sectionTitle(doc, 'MOTIF CLINIQUE', y);
    doc.font('Helvetica').fontSize(10).fillColor(C.dark)
      .text(data.clinicalReason, 60, y, { width: doc.page.width - 120 });
    y += doc.heightOfString(data.clinicalReason, { width: doc.page.width - 120 }) + 8;
  }

  // Notes
  if (data.notes) {
    y += 8;
    hline(doc, y); y += 14;
    y = sectionTitle(doc, 'OBSERVATIONS', y);
    doc.font('Helvetica').fontSize(10).fillColor(C.dark)
      .text(data.notes, 60, y, { width: doc.page.width - 120 });
  }

  signBox(doc, data.doctor);
  footer(doc, data.clinic.name);

  return bufferFromDoc(doc);
}

// ── Compte-rendu de consultation ──────────────────────────────────────────────

export async function generateConsultationPdf(data: ConsultationData): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 0, bottom: 40, left: 50, right: 50 } });

  drawHeader(doc, data.clinic);
  let y = 108;

  const typeMap: Record<string, string> = {
    consultation: 'Consultation', 'follow-up': 'Suivi', teleconsultation: 'Téléconsultation',
    exam: 'Examen', emergency: 'Urgence',
  };
  doc.font('Helvetica-Bold').fontSize(16).fillColor(C.dark)
    .text('COMPTE-RENDU DE CONSULTATION', 50, y, { align: 'center', width: doc.page.width - 100 });
  y += 24;
  doc.font('Helvetica').fontSize(10).fillColor(C.gray)
    .text(`${typeMap[data.type] ?? data.type}   ·   ${formatDateFr(data.date)}`, 50, y, { align: 'center', width: doc.page.width - 100 });
  y += 22;
  hline(doc, y); y += 14;

  y = sectionTitle(doc, 'MÉDECIN', y);
  field(doc, 'Nom', `Dr. ${data.doctor.firstName} ${data.doctor.lastName}`, 60, y);
  field(doc, 'Spécialité', data.doctor.specialty, 310, y);
  y += 34;
  hline(doc, y); y += 14;

  y = sectionTitle(doc, 'PATIENT', y);
  field(doc, 'Nom complet', `${data.patient.firstName.toUpperCase()} ${data.patient.lastName.toUpperCase()}`, 60, y);
  field(doc, 'Identifiant', data.patient.patientId, 310, y);
  y += 34;
  if (data.patient.dateOfBirth) {
    field(doc, 'Date de naissance', `${formatDateFr(data.patient.dateOfBirth)} (${ageStr(data.patient.dateOfBirth)})`, 60, y);
    if (data.patient.gender) {
      const g = data.patient.gender === 'M' ? 'Masculin' : data.patient.gender === 'F' ? 'Féminin' : 'Autre';
      field(doc, 'Sexe', g, 310, y);
    }
    y += 28;
  }
  hline(doc, y); y += 14;

  const v = data.vitals;
  if (v && Object.values(v).some(Boolean)) {
    y = sectionTitle(doc, 'CONSTANTES VITALES', y);
    const tiles: [string, string][] = [];
    if (v.bloodPressure)    tiles.push(['Tension',      v.bloodPressure + ' mmHg']);
    if (v.heartRate)        tiles.push(['Pouls',         v.heartRate + ' bpm']);
    if (v.temperature)      tiles.push(['Température',   v.temperature + ' °C']);
    if (v.oxygenSaturation) tiles.push(['SpO2',          v.oxygenSaturation + ' %']);
    if (v.weight)           tiles.push(['Poids',          v.weight + ' kg']);
    if (v.height)           tiles.push(['Taille',         v.height + ' cm']);
    const colW = Math.floor((doc.page.width - 110) / 3);
    tiles.forEach((t, i) => {
      const tx = 60 + (i % 3) * (colW + 5);
      const ty = y + Math.floor(i / 3) * 36;
      doc.rect(tx, ty, colW, 28).fill(C.blueLt);
      doc.font('Helvetica').fontSize(7.5).fillColor(C.gray).text(t[0], tx + 6, ty + 4, { width: colW - 12 });
      doc.font('Helvetica-Bold').fontSize(11).fillColor(C.dark).text(t[1], tx + 6, ty + 13, { width: colW - 12 });
    });
    y += Math.ceil(tiles.length / 3) * 40;
    hline(doc, y); y += 14;
  }

  const addTextSection = (title: string, content: string, bold = false) => {
    if (!content) return;
    if (y > doc.page.height - 160) { doc.addPage(); y = 50; }
    y = sectionTitle(doc, title, y);
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(C.dark)
      .text(content, 60, y, { width: doc.page.width - 120 });
    y += doc.heightOfString(content, { width: doc.page.width - 120 }) + 12;
    hline(doc, y); y += 14;
  };

  if (data.chiefComplaint || data.symptoms) {
    if (y > doc.page.height - 160) { doc.addPage(); y = 50; }
    y = sectionTitle(doc, 'MOTIF ET SYMPTÔMES', y);
    if (data.chiefComplaint) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(C.gray).text('Motif', 60, y);
      y += 12;
      doc.font('Helvetica').fontSize(10).fillColor(C.dark)
        .text(data.chiefComplaint, 60, y, { width: doc.page.width - 120 });
      y += doc.heightOfString(data.chiefComplaint, { width: doc.page.width - 120 }) + 8;
    }
    if (data.symptoms) {
      doc.font('Helvetica-Bold').fontSize(9).fillColor(C.gray).text('Symptômes', 60, y);
      y += 12;
      doc.font('Helvetica').fontSize(10).fillColor(C.dark)
        .text(data.symptoms, 60, y, { width: doc.page.width - 120 });
      y += doc.heightOfString(data.symptoms, { width: doc.page.width - 120 }) + 8;
    }
    hline(doc, y); y += 14;
  }

  addTextSection('EXAMEN CLINIQUE',     data.examination ?? '');
  addTextSection('DIAGNOSTIC',          data.diagnosis   ?? '', true);
  addTextSection('TRAITEMENT PRESCRIT', data.treatment   ?? '');

  if (data.prescriptions.length > 0) {
    if (y > doc.page.height - 160) { doc.addPage(); y = 50; }
    y = sectionTitle(doc, 'MÉDICAMENTS', y);
    data.prescriptions.forEach((p, i) => {
      if (y > doc.page.height - 120) { doc.addPage(); y = 50; }
      doc.font('Helvetica-Bold').fontSize(10).fillColor(C.dark).text(`${i + 1}. ${p.medication}`, 60, y);
      y += 14;
      doc.font('Helvetica').fontSize(9).fillColor(C.mid)
        .text(`${p.dosage} — ${p.frequency} — ${p.duration}${p.instructions ? `  (${p.instructions})` : ''}`, 72, y, { width: doc.page.width - 132 });
      y += 14;
    });
    hline(doc, y); y += 14;
  }

  addTextSection('OBSERVATIONS', data.notes ?? '');

  if (data.followUpDate) {
    if (y > doc.page.height - 100) { doc.addPage(); y = 50; }
    doc.rect(50, y, doc.page.width - 100, 30).fill(C.grayLt);
    doc.font('Helvetica').fontSize(9).fillColor(C.gray).text('Prochain rendez-vous', 62, y + 4);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(C.dark).text(formatDateFr(data.followUpDate), 62, y + 15);
  }

  signBox(doc, data.doctor);
  footer(doc, data.clinic.name);

  return bufferFromDoc(doc);
}
