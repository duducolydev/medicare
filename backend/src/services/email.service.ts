import nodemailer from 'nodemailer';

// ── Transporter ───────────────────────────────────────────────────────────────

function createTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: Number(SMTP_PORT) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function generateTempPassword(): string {
  const upper   = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower   = 'abcdefghjkmnpqrstuvwxyz';
  const digits  = '23456789';
  const special = '!@#$';
  const all     = upper + lower + digits + special;
  const pwd = [
    upper  [Math.floor(Math.random() * upper.length)],
    lower  [Math.floor(Math.random() * lower.length)],
    digits [Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ];
  for (let i = 0; i < 6; i++) pwd.push(all[Math.floor(Math.random() * all.length)]);
  return pwd.sort(() => Math.random() - 0.5).join('');
}

// ── Template email de bienvenue ───────────────────────────────────────────────

function welcomeTemplate(params: {
  firstName: string;
  lastName:  string;
  email:     string;
  password:  string;
  clinicName: string;
  loginUrl:  string;
}): string {
  const { firstName, lastName, email, password, clinicName, loginUrl } = params;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Bienvenue sur ${clinicName}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#1E40AF 0%,#0D9488 100%);padding:40px 48px 36px;text-align:center;">
            <div style="display:inline-block;background:rgba(255,255,255,0.15);border-radius:50%;width:56px;height:56px;line-height:56px;font-size:28px;margin-bottom:16px;">+</div>
            <h1 style="margin:0;color:white;font-size:24px;font-weight:800;letter-spacing:-0.02em;">${clinicName}</h1>
            <p style="margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Portail Patient — Accès sécurisé</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:40px 48px;">
            <h2 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">Bienvenue, ${firstName} ${lastName} !</h2>
            <p style="margin:0 0 28px;color:#64748b;font-size:15px;line-height:1.6;">
              Votre dossier patient a été créé par l'équipe médicale de <strong>${clinicName}</strong>.
              Voici vos identifiants pour accéder à votre espace personnel.
            </p>

            <!-- Credentials box -->
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:28px;">
              <tr>
                <td style="padding:24px 28px;">
                  <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#94a3b8;letter-spacing:0.08em;text-transform:uppercase;">Adresse e-mail</p>
                  <p style="margin:0 0 20px;font-size:15px;color:#0f172a;font-family:monospace;">${email}</p>
                  <p style="margin:0 0 4px;font-size:11px;font-weight:700;color:#94a3b8;letter-spacing:0.08em;text-transform:uppercase;">Mot de passe temporaire</p>
                  <p style="margin:0;font-size:22px;font-weight:800;color:#1E40AF;font-family:monospace;letter-spacing:0.1em;">${password}</p>
                </td>
              </tr>
            </table>

            <!-- Security notice -->
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;margin-bottom:32px;">
              <tr>
                <td style="padding:16px 20px;">
                  <p style="margin:0;font-size:13px;color:#92400e;line-height:1.5;">
                    <strong>⚠ Sécurité :</strong> Pour votre protection, vous serez invité(e) à changer ce mot de passe temporaire lors de votre première connexion.
                  </p>
                </td>
              </tr>
            </table>

            <!-- CTA Button -->
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td align="center">
                  <a href="${loginUrl}" style="display:inline-block;background:linear-gradient(135deg,#1E40AF,#0D9488);color:white;text-decoration:none;padding:14px 40px;border-radius:10px;font-size:15px;font-weight:700;letter-spacing:-0.01em;">
                    Accéder à mon espace →
                  </a>
                </td>
              </tr>
            </table>

            <p style="margin:28px 0 0;font-size:13px;color:#94a3b8;text-align:center;line-height:1.5;">
              En cas de difficulté, contactez le secrétariat médical.<br>
              Ne partagez jamais vos identifiants avec quiconque.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;padding:20px 48px;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:12px;color:#94a3b8;text-align:center;">
              © ${new Date().getFullYear()} ${clinicName} — Document confidentiel.<br>
              Ce message est destiné uniquement à son destinataire.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Envoi ─────────────────────────────────────────────────────────────────────

export interface WelcomeEmailOptions {
  to:         string;
  firstName:  string;
  lastName:   string;
  password:   string;
  clinicName: string;
}

export async function sendWelcomeEmail(opts: WelcomeEmailOptions): Promise<void> {
  const loginUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/login`;
  const html     = welcomeTemplate({ ...opts, email: opts.to, loginUrl });

  const transporter = createTransporter();

  if (!transporter) {
    // Fallback développement : log dans la console
    console.log('\n' + '═'.repeat(60));
    console.log('📧  EMAIL (non envoyé — SMTP non configuré)');
    console.log('═'.repeat(60));
    console.log(`  À         : ${opts.to}`);
    console.log(`  Sujet     : Bienvenue sur ${opts.clinicName} — Vos identifiants`);
    console.log(`  Prénom    : ${opts.firstName} ${opts.lastName}`);
    console.log(`  Mot passe : ${opts.password}`);
    console.log(`  Lien      : ${loginUrl}`);
    console.log('═'.repeat(60) + '\n');
    return;
  }

  await transporter.sendMail({
    from:    `"${opts.clinicName}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to:      opts.to,
    subject: `Bienvenue sur ${opts.clinicName} — Vos identifiants de connexion`,
    html,
  });
}

// ── Templates rendez-vous ─────────────────────────────────────────────────────

function apptHeader(clinicName: string, color: string, icon: string, subtitle: string): string {
  return `
    <tr>
      <td style="background:linear-gradient(135deg,${color} 0%,#0D9488 100%);padding:36px 48px;text-align:center;">
        <div style="display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.15);border-radius:50%;width:52px;height:52px;margin-bottom:14px;font-size:26px;">${icon}</div>
        <h1 style="margin:0;color:white;font-size:22px;font-weight:800;letter-spacing:-0.02em;">${clinicName}</h1>
        <p style="margin:8px 0 0;color:rgba(255,255,255,0.85);font-size:13.5px;">${subtitle}</p>
      </td>
    </tr>`;
}

function apptInfoBox(params: {
  date: string; time: string; doctor: string; motif: string; type: string; fee: string;
}): string {
  const typeLbl = params.type === 'teleconsultation' ? 'Téléconsultation' : 'Consultation présentielle';
  return `
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;margin:0 0 24px;">
      <tr><td style="padding:24px 28px;">
        <table width="100%" cellpadding="0" cellspacing="0">
          ${[
            ['📅 Date',   params.date],
            ['🕐 Heure',  params.time],
            ['👨‍⚕️ Médecin', params.doctor],
            ['📝 Motif',  params.motif],
            ['💊 Type',   typeLbl],
            ['💰 Tarif',  params.fee],
          ].map(([label, value]) => `
          <tr>
            <td style="padding:5px 0;font-size:12px;font-weight:700;color:#94a3b8;width:110px;text-transform:uppercase;letter-spacing:0.05em;">${label}</td>
            <td style="padding:5px 0;font-size:14px;font-weight:600;color:#0f172a;">${value}</td>
          </tr>`).join('')}
        </table>
      </td></tr>
    </table>`;
}

function apptEmailShell(clinicName: string, headerHtml: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${clinicName}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        ${headerHtml}
        <tr><td style="padding:36px 48px;">${bodyHtml}</td></tr>
        <tr><td style="background:#f8fafc;padding:18px 48px;border-top:1px solid #e2e8f0;">
          <p style="margin:0;font-size:12px;color:#94a3b8;text-align:center;">
            © ${new Date().getFullYear()} ${clinicName} — Document confidentiel.<br>Ce message est destiné uniquement à son destinataire.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

// ── Confirmation rendez-vous ───────────────────────────────────────────────────

export interface AppointmentEmailOptions {
  to:         string;
  firstName:  string;
  lastName:   string;
  clinicName: string;
  date:       Date;
  startTime:  string;
  endTime:    string;
  doctorName: string;
  motif:      string;
  type:       string;
  fee:        number;
  currency?:  string;
}

function formatApptDate(d: Date): string {
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function formatFee(fee: number, currency = 'FCFA'): string {
  return fee > 0 ? `${fee.toLocaleString('fr-FR')} ${currency}` : 'À définir';
}

export async function sendAppointmentConfirmation(opts: AppointmentEmailOptions): Promise<void> {
  const infoBox  = apptInfoBox({
    date:   formatApptDate(opts.date),
    time:   `${opts.startTime} – ${opts.endTime}`,
    doctor: opts.doctorName,
    motif:  opts.motif,
    type:   opts.type,
    fee:    formatFee(opts.fee, opts.currency),
  });
  const portalUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/portal`;
  const body = `
    <h2 style="margin:0 0 8px;font-size:21px;font-weight:800;color:#0f172a;">Rendez-vous confirmé !</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;line-height:1.6;">
      Bonjour <strong>${opts.firstName}</strong>, votre rendez-vous a bien été enregistré. Voici le récapitulatif :
    </p>
    ${infoBox}
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;margin-bottom:28px;">
      <tr><td style="padding:14px 20px;">
        <p style="margin:0;font-size:13px;color:#166534;line-height:1.5;">
          <strong>Rappel :</strong> Merci d'arriver 10 minutes avant l'heure de votre rendez-vous.
          ${opts.type === 'teleconsultation' ? ' Un lien de connexion vous sera envoyé avant la séance.' : ''}
        </p>
      </td></tr>
    </table>
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <a href="${portalUrl}" style="display:inline-block;background:linear-gradient(135deg,#1E40AF,#0D9488);color:white;text-decoration:none;padding:13px 36px;border-radius:10px;font-size:14px;font-weight:700;">
          Voir mon espace patient →
        </a>
      </td></tr>
    </table>
    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;text-align:center;">
      Pour annuler ou modifier votre rendez-vous, contactez le secrétariat.
    </p>`;

  const html = apptEmailShell(
    opts.clinicName,
    apptHeader(opts.clinicName, '#1E40AF', '✓', 'Confirmation de rendez-vous'),
    body,
  );

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`\n${'─'.repeat(58)}`);
    console.log(`📧  [DEV] CONFIRMATION RDV → ${opts.to}`);
    console.log(`  Patient : ${opts.firstName} ${opts.lastName}`);
    console.log(`  Date    : ${formatApptDate(opts.date)} ${opts.startTime}`);
    console.log(`  Médecin : ${opts.doctorName}`);
    console.log('─'.repeat(58) + '\n');
    return;
  }
  await transporter.sendMail({
    from:    process.env.SMTP_FROM || `"${opts.clinicName}" <${process.env.SMTP_USER}>`,
    to:      opts.to,
    subject: `${opts.clinicName} — Confirmation de votre RDV du ${formatApptDate(opts.date)}`,
    html,
  });
}

// ── Rappel 24h avant ──────────────────────────────────────────────────────────

export async function sendAppointmentReminder(opts: AppointmentEmailOptions): Promise<void> {
  const infoBox  = apptInfoBox({
    date:   formatApptDate(opts.date),
    time:   `${opts.startTime} – ${opts.endTime}`,
    doctor: opts.doctorName,
    motif:  opts.motif,
    type:   opts.type,
    fee:    formatFee(opts.fee, opts.currency),
  });
  const portalUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/portal`;
  const body = `
    <h2 style="margin:0 0 8px;font-size:21px;font-weight:800;color:#0f172a;">Rappel — RDV demain !</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;line-height:1.6;">
      Bonjour <strong>${opts.firstName}</strong>, nous vous rappelons votre rendez-vous prévu <strong>demain</strong> :
    </p>
    ${infoBox}
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#fef9c3;border:1px solid #fde047;border-radius:10px;margin-bottom:28px;">
      <tr><td style="padding:14px 20px;">
        <p style="margin:0;font-size:13px;color:#713f12;line-height:1.5;">
          <strong>À ne pas oublier :</strong> Apportez votre carnet de santé, carte d'assurance maladie et les résultats d'examens éventuels.
          ${opts.type === 'teleconsultation' ? '<br>Préparez une connexion internet stable et un endroit calme.' : ''}
        </p>
      </td></tr>
    </table>
    <table width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center">
        <a href="${portalUrl}" style="display:inline-block;background:linear-gradient(135deg,#1E40AF,#0D9488);color:white;text-decoration:none;padding:13px 36px;border-radius:10px;font-size:14px;font-weight:700;">
          Mon espace patient →
        </a>
      </td></tr>
    </table>`;

  const html = apptEmailShell(
    opts.clinicName,
    apptHeader(opts.clinicName, '#D97706', '🔔', 'Rappel de rendez-vous — Demain'),
    body,
  );

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`\n${'─'.repeat(58)}`);
    console.log(`📧  [DEV] RAPPEL 24H → ${opts.to}`);
    console.log(`  Patient : ${opts.firstName} ${opts.lastName}`);
    console.log(`  Date    : ${formatApptDate(opts.date)} ${opts.startTime}`);
    console.log(`  Médecin : ${opts.doctorName}`);
    console.log('─'.repeat(58) + '\n');
    return;
  }
  await transporter.sendMail({
    from:    process.env.SMTP_FROM || `"${opts.clinicName}" <${process.env.SMTP_USER}>`,
    to:      opts.to,
    subject: `Rappel — Votre RDV demain ${opts.startTime} chez ${opts.doctorName}`,
    html,
  });
}

// ── Lien de téléconsultation ──────────────────────────────────────────────────

export interface TeleconsultEmailOptions {
  to:         string;
  firstName:  string;
  lastName:   string;
  clinicName: string;
  date:       Date;
  startTime:  string;
  endTime:    string;
  doctorName: string;
  motif:      string;
  joinUrl:    string;
}

export async function sendTeleconsultLink(opts: TeleconsultEmailOptions): Promise<void> {
  const infoBox = apptInfoBox({
    date:   formatApptDate(opts.date),
    time:   `${opts.startTime} – ${opts.endTime}`,
    doctor: opts.doctorName,
    motif:  opts.motif,
    type:   'teleconsultation',
    fee:    'Inclus',
  });

  const body = `
    <p style="color:#374151;font-size:14px;line-height:1.6;">Bonjour <strong>${opts.firstName}</strong>,</p>
    <p style="color:#374151;font-size:14px;line-height:1.6;">
      Votre téléconsultation est confirmée. Rejoignez la salle virtuelle à l'heure indiquée en cliquant sur le bouton ci-dessous.
    </p>
    ${infoBox}
    <div style="text-align:center;margin:28px 0;">
      <a href="${opts.joinUrl}" style="display:inline-block;background:linear-gradient(135deg,#0D9488,#0891B2);color:white;text-decoration:none;padding:14px 40px;border-radius:12px;font-size:15px;font-weight:700;letter-spacing:0.01em;">
        📹 Rejoindre la téléconsultation
      </a>
    </div>
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:16px 20px;margin-bottom:20px;">
      <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#15803d;">Préparez votre consultation</p>
      <ul style="margin:0;padding-left:18px;color:#166534;font-size:13px;line-height:1.8;">
        <li>Utilisez un navigateur récent (Chrome ou Firefox recommandé)</li>
        <li>Autorisez l'accès à votre caméra et microphone</li>
        <li>Rejoignez quelques minutes avant l'heure du RDV</li>
        <li>Préparez vos ordonnances et résultats d'examens</li>
      </ul>
    </div>
    <p style="color:#6b7280;font-size:12.5px;">
      Lien direct : <a href="${opts.joinUrl}" style="color:#0D9488;">${opts.joinUrl}</a>
    </p>`;

  const html = apptEmailShell(
    opts.clinicName,
    apptHeader(opts.clinicName, '#0D9488', '📹', 'Lien de téléconsultation'),
    body,
  );

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`\n${'─'.repeat(58)}`);
    console.log(`📧  [DEV] TÉLÉCONSULT LINK → ${opts.to}`);
    console.log(`  Patient : ${opts.firstName} ${opts.lastName}`);
    console.log(`  Lien    : ${opts.joinUrl}`);
    console.log('─'.repeat(58) + '\n');
    return;
  }
  await transporter.sendMail({
    from:    process.env.SMTP_FROM || `"${opts.clinicName}" <${process.env.SMTP_USER}>`,
    to:      opts.to,
    subject: `Votre téléconsultation du ${formatApptDate(opts.date)} à ${opts.startTime}`,
    html,
  });
}

// ── Email facture PDF ─────────────────────────────────────────────────────────

export interface InvoiceEmailOptions {
  to:            string;
  firstName:     string;
  invoiceNumber: string;
  totalAmount:   number;
  currency?:     string;
  clinicName:    string;
  pdfBuffer:     Buffer;
}

export async function sendInvoiceEmail(opts: InvoiceEmailOptions): Promise<void> {
  const { to, firstName, invoiceNumber, totalAmount, currency = 'XOF', clinicName, pdfBuffer } = opts;
  const fmtAmount = totalAmount.toLocaleString('fr-FR') + ' ' + currency;

  const html = apptEmailShell(
    clinicName,
    apptHeader(clinicName, '#1E40AF', '📄', 'Votre facture'),
    `<h2 style="margin:0 0 8px;font-size:21px;font-weight:800;color:#0f172a;">Facture ${invoiceNumber}</h2>
    <p style="margin:0 0 24px;color:#64748b;font-size:15px;line-height:1.6;">
      Bonjour <strong>${firstName}</strong>, veuillez trouver ci-joint votre facture <strong>${invoiceNumber}</strong> d'un montant de <strong>${fmtAmount}</strong>.
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;margin-bottom:28px;">
      <tr><td style="padding:16px 20px;">
        <p style="margin:0;font-size:13px;color:#075985;line-height:1.5;">
          <strong>📎 Facture en pièce jointe</strong><br>
          Votre facture est disponible en format PDF. Conservez ce document pour vos dossiers.
        </p>
      </td></tr>
    </table>
    <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;text-align:center;">
      Pour toute question, contactez le secrétariat médical.
    </p>`,
  );

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`\n${'─'.repeat(58)}`);
    console.log(`📧  [DEV] FACTURE PDF → ${to}`);
    console.log(`  Patient : ${firstName}`);
    console.log(`  Facture : ${invoiceNumber}  |  ${fmtAmount}`);
    console.log('─'.repeat(58) + '\n');
    return;
  }

  await transporter.sendMail({
    from:    `"${clinicName}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to,
    subject: `${clinicName} — Facture ${invoiceNumber}`,
    html,
    attachments: [{
      filename:    `${invoiceNumber}.pdf`,
      content:     pdfBuffer,
      contentType: 'application/pdf',
    }],
  });
}

// ── Email de réinitialisation de mot de passe ─────────────────────────────────

export interface PasswordResetEmailOptions {
  to:         string;
  firstName:  string;
  resetUrl:   string;
  clinicName: string;
}

export async function sendPasswordResetEmail(opts: PasswordResetEmailOptions): Promise<void> {
  const { to, firstName, resetUrl, clinicName } = opts;
  const html = `<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:40px 20px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" style="background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
        <tr><td style="background:linear-gradient(135deg,#1E40AF 0%,#0D9488 100%);padding:36px 48px;text-align:center;">
          <h1 style="margin:0;color:white;font-size:22px;font-weight:800;">${clinicName}</h1>
          <p style="margin:8px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Réinitialisation de mot de passe</p>
        </td></tr>
        <tr><td style="padding:40px 48px;">
          <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">Bonjour ${firstName},</h2>
          <p style="color:#64748b;font-size:15px;line-height:1.6;margin:0 0 28px;">
            Vous avez demandé la réinitialisation de votre mot de passe. Cliquez sur le bouton ci-dessous.<br>
            Ce lien est valable <strong>30 minutes</strong>.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
            <a href="${resetUrl}" style="display:inline-block;background:linear-gradient(135deg,#1E40AF,#0D9488);color:white;text-decoration:none;padding:14px 40px;border-radius:10px;font-size:15px;font-weight:700;">
              Réinitialiser mon mot de passe →
            </a>
          </td></tr></table>
          <p style="margin:24px 0 0;font-size:13px;color:#94a3b8;text-align:center;">
            Si vous n'avez pas demandé cette réinitialisation, ignorez cet email.<br>
            Votre mot de passe ne sera pas modifié.
          </p>
        </td></tr>
        <tr><td style="background:#f8fafc;padding:18px 48px;border-top:1px solid #e2e8f0;">
          <p style="margin:0;font-size:12px;color:#94a3b8;text-align:center;">© ${new Date().getFullYear()} ${clinicName}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
  </body></html>`;

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`\n${'─'.repeat(58)}`);
    console.log(`📧  [DEV] RESET PASSWORD → ${to}`);
    console.log(`  Lien : ${resetUrl}`);
    console.log('─'.repeat(58) + '\n');
    return;
  }
  await transporter.sendMail({
    from:    `"${clinicName}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to,
    subject: `${clinicName} — Réinitialisation de votre mot de passe`,
    html,
  });
}

// ── Email de notification changement de mot de passe ─────────────────────────

export async function sendPasswordChangedEmail(to: string, firstName: string, clinicName: string): Promise<void> {
  const transporter = createTransporter();
  const html = `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#f1f5f9;padding:40px 20px;">
    <div style="max-width:480px;margin:0 auto;background:white;border-radius:12px;padding:40px;box-shadow:0 4px 16px rgba(0,0,0,0.06);">
      <h2 style="margin:0 0 16px;color:#0f172a;">Mot de passe modifié</h2>
      <p style="color:#64748b;">Bonjour ${firstName},<br><br>
      Votre mot de passe sur <strong>${clinicName}</strong> a été modifié avec succès le ${new Date().toLocaleDateString('fr-FR')}.</p>
      <p style="color:#64748b;">Si vous n'êtes pas à l'origine de cette modification, contactez immédiatement le secrétariat.</p>
      <p style="font-size:12px;color:#94a3b8;margin-top:32px;">© ${new Date().getFullYear()} ${clinicName}</p>
    </div>
  </body></html>`;

  if (!transporter) {
    console.log(`📧  [DEV] Notification changement mot de passe → ${to}`);
    return;
  }

  await transporter.sendMail({
    from:    `"${clinicName}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to,
    subject: `Sécurité — Votre mot de passe a été modifié`,
    html,
  });
}
