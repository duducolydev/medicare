import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { usePermissions } from '../hooks/usePermissions';
import { useSettings, useDateFormatter } from '../context/SettingsContext';
import {
  getBodies, admitBody, releaseBody, transferBody, getStats, getPendingDeaths,
  type MorgueBody, type BodyStatus, type DeathCircumstance, type MorgueStats,
  type PendingDeath,
} from '../services/morgue';
import { api } from '../services/api';
import type { Doctor } from '../types';

// ── Constantes ────────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<BodyStatus, string> = {
  admitted:    'En chambre',
  released:    'Libéré',
  transferred: 'Transféré',
};
const STATUS_TONE: Record<BodyStatus, string> = {
  admitted: 'warning', released: 'success', transferred: 'info',
};

const CIRCUMSTANCE_LABEL: Record<DeathCircumstance, string> = {
  natural:       'Cause naturelle',
  accidental:    'Accident',
  undetermined:  'Indéterminée',
  judicial:      'Judiciaire / légale',
};
const CIRCUMSTANCE_COLOR: Record<DeathCircumstance, string> = {
  natural: '#16a34a', accidental: '#dc2626', undetermined: '#d97706', judicial: '#7c3aed',
};

const GENDER_LABEL: Record<string, string> = { M: 'Homme', F: 'Femme', unknown: 'Inconnu' };

function age(dob?: string): string {
  if (!dob) return '—';
  const y = new Date().getFullYear() - new Date(dob).getFullYear();
  return `${y} ans`;
}
function daysIn(admittedAt: string): number {
  return Math.floor((Date.now() - new Date(admittedAt).getTime()) / 86400000);
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: { label: string; value: number; icon: string; color: string; sub?: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '18px 22px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 140 }}>
      <div style={{ width: 42, height: 42, borderRadius: 11, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={19} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 3, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 11, color, marginTop: 1, fontWeight: 600 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── Modale Admission ──────────────────────────────────────────────────────────

function AdmitModal({
  doctors, prefill, onClose, onAdmitted,
}: {
  doctors: Doctor[];
  /** Décès déclaré aux urgences : les champs connus sont préremplis. */
  prefill?: PendingDeath | null;
  onClose: () => void;
  onAdmitted: (b: MorgueBody, fromEmergency?: string) => void;
}) {
  const parts = (prefill?.patientName ?? '').trim().split(/\s+/).filter(Boolean);
  const [lastName, setLastName]   = useState(prefill?.linkedPatient?.user.lastName  ?? parts.slice(1).join(' ') ?? '');
  const [firstName, setFirstName] = useState(prefill?.linkedPatient?.user.firstName ?? parts[0] ?? '');
  const [gender, setGender]       = useState<'M'|'F'|'unknown'>(prefill?.patientGender ?? 'unknown');
  const [dob, setDob]             = useState(prefill?.linkedPatient?.dateOfBirth?.slice(0, 10) ?? '');
  const [dod, setDod]             = useState((prefill?.dischargedAt ?? '').slice(0, 10));
  const [circumstance, setCircumstance] = useState<DeathCircumstance>('natural');
  const [causeOfDeath, setCauseOfDeath] = useState(prefill?.diagnosisRetenu ?? '');
  const [slot, setSlot]           = useState('');
  const [doctorId, setDoctorId]   = useState('');
  const [certNumber, setCertNumber] = useState('');
  const [notes, setNotes]         = useState(
    prefill ? `Décès prononcé aux urgences · Motif d'admission : ${prefill.motif}` : ''
  );
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const { fmtDateTime } = useDateFormatter();

  const submit = async () => {
    if (!lastName || !firstName || !dod || !slot) { setError('Nom, prénom, date de décès et emplacement sont requis.'); return; }
    setLoading(true); setError('');
    try {
      const b = await admitBody({
        lastName, firstName, gender,
        dateOfBirth:            dob || undefined,
        dateOfDeath:            dod,
        circumstance, causeOfDeath: causeOfDeath || undefined,
        slot,
        doctorDeclarantId:      doctorId || undefined,
        deathCertificateNumber: certNumber || undefined,
        notes: notes || undefined,
        patientId:   prefill?.linkedPatient?._id,
        emergencyId: prefill?._id,
      });
      onAdmitted(b, prefill?._id);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 580, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '22px 26px 16px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Enregistrement d'un corps</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={15}/>
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 26px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {prefill && (
            <div style={{ padding: '11px 14px', borderRadius: 9, background: 'var(--primary-50)', border: '1px solid var(--primary-100)', fontSize: 12.5, color: 'var(--primary-800)', lineHeight: 1.5 }}>
              Décès prononcé aux urgences le {fmtDateTime(prefill.dischargedAt ?? prefill.arrivalTime)}.
              {prefill.linkedPatient
                ? ` Le dossier ${prefill.linkedPatient.patientId ?? ''} sera rattaché et marqué décédé.`
                : ' Aucun dossier patient lié.'}
            </div>
          )}

          {/* Identité */}
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Identité</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Nom *</label>
              <input value={lastName} onChange={e => setLastName(e.target.value)} style={inp} placeholder="Nom de famille"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Prénom *</label>
              <input value={firstName} onChange={e => setFirstName(e.target.value)} style={inp} placeholder="Prénom(s)"/>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Sexe</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['M','F','unknown'] as const).map(g => (
                  <button key={g} onClick={() => setGender(g)} style={{ flex: 1, padding: '8px 4px', borderRadius: 8, border: `2px solid ${gender===g ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: gender===g ? 'var(--primary-50)' : 'white', color: gender===g ? 'var(--primary-700)' : 'var(--neutral-500)', fontWeight: gender===g ? 700 : 500, fontSize: 12, cursor: 'pointer' }}>
                    {GENDER_LABEL[g]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date de naissance</label>
              <input type="date" value={dob} onChange={e => setDob(e.target.value)} style={inp}/>
            </div>
          </div>

          {/* Décès */}
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 4 }}>Décès</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date de décès *</label>
              <input type="date" value={dod} onChange={e => setDod(e.target.value)} style={inp}/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Circonstances</label>
              <select value={circumstance} onChange={e => setCircumstance(e.target.value as DeathCircumstance)} style={{ ...inp, background: 'white' }}>
                {(Object.keys(CIRCUMSTANCE_LABEL) as DeathCircumstance[]).map(c => (
                  <option key={c} value={c}>{CIRCUMSTANCE_LABEL[c]}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Cause du décès</label>
            <input value={causeOfDeath} onChange={e => setCauseOfDeath(e.target.value)} style={inp} placeholder="Ex : Insuffisance cardiaque, AVC…"/>
          </div>

          {/* Administratif */}
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: 4 }}>Administratif</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Emplacement / Case *</label>
              <input value={slot} onChange={e => setSlot(e.target.value)} style={inp} placeholder="Ex : A-01, B-03"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>N° certificat de décès</label>
              <input value={certNumber} onChange={e => setCertNumber(e.target.value)} style={inp} placeholder="DC-2026-XXXX"/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Médecin déclarant</label>
            <select value={doctorId} onChange={e => setDoctorId(e.target.value)} style={{ ...inp, background: 'white' }}>
              <option value="">— Sélectionner —</option>
              {doctors.map(d => (
                <option key={d._id} value={d.user._id}>Dr. {d.user.firstName} {d.user.lastName}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inp, resize: 'vertical' }} placeholder="Observations, contact famille, informations complémentaires…"/>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>

        <div style={{ padding: '14px 26px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!lastName || !firstName || !dod || !slot}>
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale Libération / Transfert ─────────────────────────────────────────────

function ReleaseModal({
  body, mode, onClose, onDone,
}: {
  body: MorgueBody;
  mode: 'release' | 'transfer';
  onClose: () => void;
  onDone: (b: MorgueBody) => void;
}) {
  const [dest, setDest]       = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const submit = async () => {
    if (!dest.trim()) { setError('Ce champ est requis.'); return; }
    setLoading(true);
    try {
      const updated = mode === 'release'
        ? await releaseBody(body._id, dest)
        : await transferBody(body._id, dest);
      onDone(updated);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 440, boxShadow: '0 20px 50px rgba(0,0,0,0.18)' }}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
            {mode === 'release' ? 'Libération du corps' : 'Transfert du corps'}
          </h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--neutral-700)' }}>
            Corps : <strong>{body.firstName} {body.lastName}</strong> · Case <strong>{body.slot}</strong>
          </p>
          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>
              {mode === 'release' ? 'Remis à (nom du réceptionnaire) *' : 'Destination du transfert *'}
            </label>
            <input
              value={dest}
              onChange={e => setDest(e.target.value)}
              autoFocus
              style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' }}
              placeholder={mode === 'release' ? 'Ex : Amadou Diallo (fils)' : 'Ex : CHU de Dakar — Médecine légale'}
            />
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 22px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit}>{mode === 'release' ? 'Confirmer la remise' : 'Confirmer le transfert'}</Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte corps ───────────────────────────────────────────────────────────────

function printCertificate(body: MorgueBody, structureName: string, address: { street?: string; city: string; region?: string; country: string }, phones: string[], email: string, regNum?: string) {
  const win = window.open('', '_blank');
  if (!win) return;

  const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const phoneStr = phones.length ? phones.join(' / ') : '';
  const addrStr = [address.street, address.city, address.region, address.country].filter(Boolean).join(', ');
  const doctorName = body.doctorDeclarant
    ? `Dr. ${body.doctorDeclarant.firstName} ${body.doctorDeclarant.lastName}`
    : '—';

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8"/>
<title>Certificat de décès — ${body.lastName} ${body.firstName}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', serif; font-size: 11.5pt; color: #111; padding: 24px 48px; }
  .header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
  .header h1 { font-size: 14pt; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
  .header p { font-size: 9.5pt; color: #444; margin-top: 3px; }
  .cert-title { text-align: center; margin: 0 0 14px; }
  .cert-title h2 { font-size: 17pt; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; border: 2px solid #111; display: inline-block; padding: 7px 28px; }
  .cert-num { text-align: center; font-size: 10pt; color: #555; margin-bottom: 12px; }
  .section { margin-bottom: 12px; }
  .section-title { font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #555; border-bottom: 1px solid #ccc; padding-bottom: 3px; margin-bottom: 7px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 24px; }
  .field { margin-bottom: 3px; }
  .field-label { font-size: 8pt; color: #666; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
  .field-value { font-size: 11pt; font-weight: 600; border-bottom: 1px dotted #bbb; padding-bottom: 1px; min-height: 17px; }
  .declaration { margin: 14px 0; font-size: 10.5pt; line-height: 1.55; border: 1px solid #ccc; padding: 10px 14px; border-radius: 4px; background: #fafafa; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; margin-top: 22px; }
  .sig-block { text-align: center; }
  .sig-line { border-bottom: 1.5px solid #111; margin: 36px 10px 6px; }
  .sig-label { font-size: 9pt; font-weight: 700; text-transform: uppercase; }
  .sig-sub { font-size: 8.5pt; color: #666; }
  .footer { margin-top: 16px; padding-top: 7px; border-top: 1px solid #ccc; text-align: center; font-size: 8pt; color: #888; }
  @media print {
    body { padding: 0; }
    @page { size: A4 portrait; margin: 10mm 13mm; }
  }
</style>
</head>
<body>
<div class="header">
  <h1>${structureName}</h1>
  <p>${addrStr}${phoneStr ? ' · Tél : ' + phoneStr : ''}${email ? ' · ' + email : ''}</p>
  ${regNum ? `<p>N° Enregistrement : ${regNum}</p>` : ''}
</div>

<div class="cert-title"><h2>Certificat de décès</h2></div>
${body.deathCertificateNumber ? `<div class="cert-num">N° ${body.deathCertificateNumber}</div>` : ''}

<div class="section">
  <div class="section-title">Identité du défunt</div>
  <div class="grid">
    <div class="field"><div class="field-label">Nom</div><div class="field-value">${body.lastName.toUpperCase()}</div></div>
    <div class="field"><div class="field-label">Prénom(s)</div><div class="field-value">${body.firstName}</div></div>
    <div class="field"><div class="field-label">Sexe</div><div class="field-value">${body.gender === 'M' ? 'Masculin' : body.gender === 'F' ? 'Féminin' : 'Inconnu'}</div></div>
    <div class="field"><div class="field-label">Date de naissance</div><div class="field-value">${body.dateOfBirth ? new Date(body.dateOfBirth).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—'}</div></div>
  </div>
</div>

<div class="section">
  <div class="section-title">Informations sur le décès</div>
  <div class="grid">
    <div class="field"><div class="field-label">Date du décès</div><div class="field-value">${new Date(body.dateOfDeath).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</div></div>
    <div class="field"><div class="field-label">Circonstances</div><div class="field-value">${CIRCUMSTANCE_LABEL[body.circumstance]}</div></div>
    ${body.causeOfDeath ? `<div class="field" style="grid-column:1/-1"><div class="field-label">Cause du décès</div><div class="field-value">${body.causeOfDeath}</div></div>` : ''}
  </div>
</div>

<div class="section">
  <div class="section-title">Administratif</div>
  <div class="grid">
    <div class="field"><div class="field-label">N° de dossier morgue</div><div class="field-value">${body.bodyNumber}</div></div>
    <div class="field"><div class="field-label">Case / Emplacement</div><div class="field-value">${body.slot}</div></div>
    <div class="field"><div class="field-label">Médecin déclarant</div><div class="field-value">${doctorName}</div></div>
    <div class="field"><div class="field-label">Date d'admission</div><div class="field-value">${new Date(body.admittedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</div></div>
  </div>
</div>

<div class="declaration">
  Je soussigné(e), <strong>${doctorName !== '—' ? doctorName : '_________________________'}</strong>, médecin, certifie le décès de
  <strong>${body.firstName} ${body.lastName.toUpperCase()}</strong> survenu le
  <strong>${new Date(body.dateOfDeath).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}</strong>.
  Ce certificat est établi sur la base de l'examen du corps et des informations disponibles.
</div>

<div class="signatures">
  <div class="sig-block">
    <div class="sig-line"></div>
    <div class="sig-label">Médecin déclarant</div>
    <div class="sig-sub">${doctorName !== '—' ? doctorName : ''}</div>
  </div>
  <div class="sig-block">
    <div class="sig-line"></div>
    <div class="sig-label">Responsable morgue / Administration</div>
    <div class="sig-sub">Date : ${today}</div>
  </div>
</div>

<div class="footer">
  Document établi le ${today} · ${structureName} · ${addrStr}
</div>

<script>window.onload = function() { setTimeout(function() { window.print(); }, 300); }</script>
</body>
</html>`;

  win.document.write(html);
  win.document.close();
}

function BodyCard({
  body, isAdmin, onUpdate,
}: {
  body:     MorgueBody;
  isAdmin:  boolean;
  onUpdate: (b: MorgueBody) => void;
}) {
  const { fmtDate, fmtDate: fmtShort } = useDateFormatter();
  const [expanded, setExpanded]   = useState(false);
  const [releaseMode, setReleaseMode] = useState<'release' | 'transfer' | null>(null);
  const { settings } = useSettings();

  const days = daysIn(body.admittedAt);
  const longStay = body.status === 'admitted' && days >= 5;

  return (
    <div style={{ background: 'white', borderRadius: 14, border: `1.5px solid ${longStay ? '#fca5a5' : 'var(--neutral-100)'}`, overflow: 'hidden', marginBottom: 10 }}>
      <button
        onClick={() => setExpanded(e => !e)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', background: longStay ? '#fef2f2' : 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}
      >
        {/* Icône genre */}
        <div style={{ width: 40, height: 40, borderRadius: 10, background: `${CIRCUMSTANCE_COLOR[body.circumstance]}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={body.gender === 'F' ? 'user' : 'user'} size={18} color={CIRCUMSTANCE_COLOR[body.circumstance]}/>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
            <span style={{ fontSize: 13, fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--primary-700)' }}>{body.bodyNumber}</span>
            <Badge tone={STATUS_TONE[body.status] as never} size="sm">{STATUS_LABEL[body.status]}</Badge>
            <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 6, background: `${CIRCUMSTANCE_COLOR[body.circumstance]}14`, color: CIRCUMSTANCE_COLOR[body.circumstance], fontWeight: 600 }}>
              {CIRCUMSTANCE_LABEL[body.circumstance]}
            </span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{body.lastName} {body.firstName}</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Case {body.slot}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{GENDER_LABEL[body.gender]}{body.dateOfBirth ? ` · ${age(body.dateOfBirth)}` : ''}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>Décédé le {fmtShort(body.dateOfDeath)}</span>
            {body.status === 'admitted' && (
              <span style={{ fontSize: 12, color: longStay ? '#dc2626' : 'var(--neutral-400)', fontWeight: longStay ? 700 : 400 }}>
                · {days}j en chambre{longStay ? ' ⚠' : ''}
              </span>
            )}
          </div>
        </div>

        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="var(--neutral-400)"/>
      </button>

      {expanded && (
        <div style={{ borderTop: `1px solid ${longStay ? '#fecaca' : 'var(--neutral-100)'}`, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
            {[
              { label: 'Date d\'admission', value: fmtDate(body.admittedAt) },
              { label: 'Déclaré par', value: body.doctorDeclarant ? `Dr. ${body.doctorDeclarant.firstName} ${body.doctorDeclarant.lastName}` : '—' },
              { label: 'Admis par', value: `${body.admittedBy.firstName} ${body.admittedBy.lastName}` },
              { label: 'N° certificat', value: body.deathCertificateNumber || '—' },
              ...(body.causeOfDeath ? [{ label: 'Cause du décès', value: body.causeOfDeath }] : []),
              ...(body.patient ? [{ label: 'Dossier patient', value: `${body.patient.user.firstName} ${body.patient.user.lastName}` }] : []),
            ].map(f => (
              <div key={f.label} style={{ padding: '10px 12px', background: 'var(--neutral-50)', borderRadius: 9 }}>
                <div style={{ fontSize: 11, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 3 }}>{f.label}</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-800)' }}>{f.value}</div>
              </div>
            ))}
          </div>

          {body.notes && (
            <div style={{ padding: '10px 12px', background: 'var(--neutral-50)', borderRadius: 9 }}>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Notes</div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.6 }}>{body.notes}</p>
            </div>
          )}

          {/* Libération / transfert */}
          {(body.releasedAt || body.transferredTo) && (
            <div style={{ padding: '10px 12px', background: 'var(--success-50)', borderRadius: 9, border: '1px solid var(--success-200)' }}>
              <div style={{ fontSize: 11, color: 'var(--success-700)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                {body.status === 'released' ? '✓ Libéré' : '✓ Transféré'} le {fmtShort(body.releasedAt!)}
              </div>
              <div style={{ fontSize: 13, color: 'var(--neutral-700)' }}>
                {body.status === 'released' ? `Remis à : ${body.releasedTo}` : `Vers : ${body.transferredTo}`}
              </div>
            </div>
          )}

          {/* Actions */}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <Button
              variant="ghost" size="sm" icon="file"
              onClick={() => printCertificate(
                body,
                settings?.structureName ?? 'MediCare',
                settings?.address ?? { city: 'Dakar', country: 'Sénégal' },
                settings?.phones ?? [],
                settings?.email ?? '',
                settings?.registrationNumber,
              )}
            >Certificat de décès</Button>
            {isAdmin && body.status === 'admitted' && (
              <>
                <Button variant="secondary" size="sm" icon="arrow-right" onClick={() => setReleaseMode('transfer')}>Transférer</Button>
                <Button variant="primary"   size="sm" icon="check-circle" onClick={() => setReleaseMode('release')}>Libérer le corps</Button>
              </>
            )}
          </div>
        </div>
      )}

      {releaseMode && (
        <ReleaseModal
          body={body}
          mode={releaseMode}
          onClose={() => setReleaseMode(null)}
          onDone={updated => { onUpdate(updated); setReleaseMode(null); }}
        />
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Morgue() {
  const { user } = useAuth();
  const { canWrite } = usePermissions();
  // Admission, sortie et transfert d'un corps : droit d'écriture sur la Morgue
  const isAdmin  = canWrite('morgue');
  const { fmtDateTime } = useDateFormatter();

  const [bodies, setBodies]   = useState<MorgueBody[]>([]);
  const [stats, setStats]     = useState<MorgueStats | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab]         = useState<'admitted' | 'history'>('admitted');
  const [search, setSearch]   = useState('');
  const [showAdmit, setShowAdmit] = useState(false);
  const [prefill, setPrefill]     = useState<PendingDeath | null>(null);
  const [pending, setPending]     = useState<PendingDeath[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, s, pd] = await Promise.all([
        getBodies(),
        isAdmin ? getStats() : Promise.resolve(null),
        getPendingDeaths().catch(() => [] as PendingDeath[]),
      ]);
      setBodies(res.bodies);
      setPending(pd);
      if (s) setStats(s);
    } finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => {
    load();
    api.get('/doctors').then((r: { data: { doctors?: Doctor[] } }) => setDoctors(r.data.doctors ?? [])).catch(() => {});
  }, [load]);

  const handleUpdate = (updated: MorgueBody) =>
    setBodies(prev => prev.map(b => b._id === updated._id ? updated : b));

  const filtered = useMemo(() => {
    let list = bodies.filter(b => tab === 'admitted' ? b.status === 'admitted' : b.status !== 'admitted');
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(b =>
        b.lastName.toLowerCase().includes(q) ||
        b.firstName.toLowerCase().includes(q) ||
        b.bodyNumber.toLowerCase().includes(q) ||
        b.slot.toLowerCase().includes(q)
      );
    }
    return list;
  }, [bodies, tab, search]);

  const admittedCount = bodies.filter(b => b.status === 'admitted').length;

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Topbar */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Morgue</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Gestion des corps et certificats de décès</p>
        </div>
        {(isAdmin || user?.role === 'staff') && (
          <Button variant="primary" icon="plus" onClick={() => { setPrefill(null); setShowAdmit(true); }}>Enregistrer un corps</Button>
        )}
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '16px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="En chambre actuellement" value={stats.admitted}    icon="home"         color="var(--warning-600)"/>
          <StatCard label="Libérés (total)"          value={stats.released}   icon="check-circle" color="var(--success-600)"/>
          <StatCard label="Transférés (total)"       value={stats.transferred} icon="arrow-right" color="var(--info-600)"/>
          <StatCard label="Ce mois"                  value={stats.thisMonth}  icon="calendar"     color="var(--primary-600)"/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: stats ? 12 : 0, flexShrink: 0 }}>
        {([['admitted','En chambre'] , ['history','Historique']] as const).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '13px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
            fontSize: 14, fontWeight: tab === t ? 700 : 500,
            color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
          }}>
            {label} {t === 'admitted' ? `(${admittedCount})` : `(${bodies.filter(b => b.status !== 'admitted').length})`}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
        {/* Décès déclarés aux urgences et non encore enregistrés */}
        {tab === 'admitted' && pending.length > 0 && (
          <div style={{ marginBottom: 16, borderRadius: 12, border: '1px solid var(--primary-100)', background: 'var(--primary-50)', overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="alert" size={16} color="var(--primary-700)"/>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--primary-800)' }}>
                {pending.length} décès à enregistrer
              </span>
              <span style={{ fontSize: 12.5, color: 'var(--primary-700)' }}>
                — prononcés aux urgences, corps non pris en charge
              </span>
            </div>
            <div style={{ background: 'white' }}>
              {pending.map(d => (
                <div key={d._id} style={{ padding: '11px 16px', borderTop: '1px solid var(--primary-100)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--neutral-900)' }}>
                      {d.linkedPatient
                        ? `${d.linkedPatient.user.lastName} ${d.linkedPatient.user.firstName}`
                        : d.patientName}
                      {d.patientAge ? <span style={{ fontWeight: 400, color: 'var(--neutral-500)', marginLeft: 8, fontSize: 12.5 }}>{d.patientAge} ans</span> : null}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', marginTop: 2 }}>
                      {d.diagnosisRetenu ?? d.motif}
                      {d.dischargedAt ? ` · décès le ${fmtDateTime(d.dischargedAt)}` : ''}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                      {d.linkedPatient
                        ? `Dossier ${d.linkedPatient.patientId ?? '—'}`
                        : 'Aucun dossier patient lié'}
                      {d.assignedDoctor ? ` · Dr ${d.assignedDoctor.user.firstName} ${d.assignedDoctor.user.lastName}` : ''}
                    </div>
                  </div>
                  {(isAdmin || user?.role === 'staff') && (
                    <Button variant="primary" size="sm" icon="plus" onClick={() => { setPrefill(d); setShowAdmit(true); }}>
                      Enregistrer le corps
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Alerte séjour prolongé */}
        {tab === 'admitted' && bodies.filter(b => b.status === 'admitted' && daysIn(b.admittedAt) >= 5).length > 0 && (
          <div style={{ padding: '12px 16px', background: '#fef2f2', borderRadius: 10, border: '1px solid #fca5a5', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center' }}>
            <Icon name="alert" size={16} color="#dc2626"/>
            <span style={{ fontSize: 13, color: '#991b1b' }}>
              <strong>{bodies.filter(b => b.status === 'admitted' && daysIn(b.admittedAt) >= 5).length} corps</strong> en chambre depuis 5 jours ou plus — action requise.
            </span>
          </div>
        )}

        {/* Recherche */}
        <div style={{ position: 'relative', marginBottom: 16, maxWidth: 400 }}>
          <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}/>
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Nom, prénom, N°, case…"
            style={{ width: '100%', padding: '9px 12px 9px 36px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const }}
          />
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
            <Icon name="file" size={36} color="var(--neutral-200)"/>
            <p style={{ margin: '12px 0 0', fontSize: 14 }}>{tab === 'admitted' ? 'Aucun corps en chambre.' : 'Aucun historique.'}</p>
          </div>
        ) : (
          <div>
            {filtered.map(b => (
              <BodyCard key={b._id} body={b} isAdmin={isAdmin} onUpdate={handleUpdate}/>
            ))}
          </div>
        )}
      </div>

      {showAdmit && (
        <AdmitModal
          doctors={doctors}
          prefill={prefill}
          onClose={() => { setShowAdmit(false); setPrefill(null); }}
          onAdmitted={(b, fromEmergency) => {
            setBodies(prev => [b, ...prev]);
            if (fromEmergency) setPending(prev => prev.filter(d => d._id !== fromEmergency));
            setShowAdmit(false); setPrefill(null);
          }}
        />
      )}
    </div>
  );
}
