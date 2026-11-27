import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useDateFormatter } from '../../context/SettingsContext';
import {
  adminGetPatient, adminDeletePatient,
  adminResendWelcomeEmail, adminUploadPatientAvatar,
  getPatientRecords, deletePatientRecord,
  getPatientAppointments, getPatientDocuments,
} from '../../services/patients';
import { calcAge } from '../../services/dashboard';
import {
  getPatientEmergencies,
  type Emergency as EmergencyRecord,
} from '../../services/emergency';
import { getPatientLabHistory, type LabRequest as LabRequestRecord } from '../../services/laboratory';
import { getPatientDispensings, type Dispensing as DispensingRecord } from '../../services/pharmacy';
import { getPatientInvoices, downloadInvoicePdf, type Invoice as InvoiceRecord } from '../../services/billing';
import { getPatientImagingHistory, type ImagingRequest as ImagingRequestRecord } from '../../services/imaging';
import type { Patient, MedicalRecord, Appointment, DoctorRef, PatientDocument } from '../../types';
import { confirmDelete, confirmAction } from '../../lib/confirm';
import {
  RECORD_TYPE_LABELS, RECORD_TYPE_TONES, DOC_TYPE_OPTIONS, DOC_TYPE_TONE,
  APT_STATUS_LABEL, APT_STATUS_TONE, fmtSize,
} from './shared';
import CreatePatientModal from './modals/CreatePatientModal';
import RecordModal from './modals/RecordModal';
import PdfGeneratorModal from './modals/PdfGeneratorModal';
import { DocActions, DocUploadModal } from './modals/DocumentModals';
import UrgencesTab    from './dossier/UrgencesTab';
import AnalysesTab    from './dossier/AnalysesTab';
import TraitementsTab from './dossier/TraitementsTab';
import FacturesTab    from './dossier/FacturesTab';
import ImagerieTab    from './dossier/ImagerieTab';

export default function PatientDossier({ patientId, onBack }: { patientId: string; onBack: () => void }) {
  const { user: authUser } = useAuth();
  const navigateTo = useNavigate();
  const { fmtDate, fmtTime, fmtDateTime } = useDateFormatter();
  const [patient,       setPatient]       = useState<Patient | null>(null);
  const [records,        setRecords]        = useState<MedicalRecord[]>([]);
  const [appointments,   setAppointments]   = useState<Appointment[]>([]);
  const [patEmergencies, setPatEmergencies] = useState<EmergencyRecord[]>([]);
  const [patLabRequests,    setPatLabRequests]    = useState<LabRequestRecord[]>([]);
  const [patDispensings,    setPatDispensings]    = useState<DispensingRecord[]>([]);
  const [patInvoices,       setPatInvoices]       = useState<InvoiceRecord[]>([]);
  const [patImagingRequests,setPatImagingRequests]= useState<ImagingRequestRecord[]>([]);
  const [tab,               setTab]               = useState<'identity' | 'medical' | 'records' | 'appointments' | 'documents' | 'urgences' | 'analyses' | 'traitements' | 'factures' | 'imagerie'>('identity');
  const [loading,       setLoading]       = useState(true);
  const [editMode,      setEditMode]      = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [editRecord,    setEditRecord]    = useState<MedicalRecord | null>(null);
  const [expandedRecord, setExpandedRecord] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [uploading,     setUploading]     = useState(false);
  const [documents,     setDocuments]     = useState<PatientDocument[]>([]);
  const [showDocUpload, setShowDocUpload] = useState(false);
  const [showPdfGen,    setShowPdfGen]    = useState<'ordonnance' | 'analyse' | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, rRes, aRes, dRes, emgRes, labRes, dispRes, invRes, imgRes] = await Promise.all([
        adminGetPatient(patientId),
        getPatientRecords(patientId),
        getPatientAppointments(patientId),
        getPatientDocuments(patientId).catch(() => ({ documents: [] })),
        getPatientEmergencies(patientId).catch(() => ({ emergencies: [] })),
        getPatientLabHistory(patientId).catch(() => ({ requests: [] })),
        getPatientDispensings(patientId).catch(() => ({ dispensings: [] })),
        getPatientInvoices(patientId).catch(() => ({ invoices: [] })),
        getPatientImagingHistory(patientId).catch(() => []),
      ]);
      setPatient(pRes.patient);
      setRecords(rRes.records);
      setAppointments(aRes.appointments);
      setDocuments(dRes.documents);
      setPatEmergencies(emgRes.emergencies);
      setPatLabRequests(labRes.requests);
      setPatDispensings(dispRes.dispensings);
      setPatInvoices(invRes.invoices);
      setPatImagingRequests(Array.isArray(imgRes) ? imgRes : []);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !patient) return;
    setUploading(true);
    try {
      const r = await adminUploadPatientAvatar(patient._id, file);
      setPatient(p => p ? { ...p, user: { ...p.user, avatar: r.avatar } } : p);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!patient) return;
    if (!await confirmAction({ title: `Désactiver ${patient.user.firstName} ${patient.user.lastName} ?`, text: 'Le compte patient sera désactivé.', confirmLabel: 'Désactiver', danger: true })) return;
    await adminDeletePatient(patient._id);
    onBack();
  };

  const handleResendEmail = async () => {
    if (!patient) return;
    await adminResendWelcomeEmail(patient._id);
    alert('Email de bienvenue renvoyé avec un nouveau mot de passe temporaire.');
  };

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }}/>
    </div>
  );

  if (!patient) return null;

  const u   = patient.user;
  const age = calcAge(patient.dateOfBirth);
  const name = `${u.firstName} ${u.lastName}`;

  // Vrai si l'utilisateur connecté suit ce patient (ou est admin)
  const isTreatingDoctor = authUser?.role === 'admin' ||
    (authUser?.role === 'doctor' &&
      (patient.doctors ?? []).some(d => (d as unknown as DoctorRef).user?._id === authUser._id));
  const canEdit = isTreatingDoctor;

  const TABS = [
    { id: 'identity',     label: 'Identité',                                          icon: 'user'     },
    { id: 'medical',      label: 'Dossier médical',                                   icon: 'activity' },
    { id: 'records',      label: `Consultations (${records.length})`,                 icon: 'document' },
    { id: 'appointments', label: `Rendez-vous (${appointments.length})`,              icon: 'calendar' },
    { id: 'documents',    label: `Documents (${documents.length})`,                   icon: 'document' },
    ...(patEmergencies.length > 0 ? [{ id: 'urgences', label: `Urgences (${patEmergencies.length})`, icon: 'activity' }] : []),
    ...(patLabRequests.length > 0     ? [{ id: 'analyses',  label: `Analyses (${patLabRequests.length})`,       icon: 'flask'    }] : []),
    ...(patImagingRequests.length > 0 ? [{ id: 'imagerie',  label: `Imagerie (${patImagingRequests.length})`,     icon: 'camera'   }] : []),
    ...(patDispensings.length > 0     ? [{ id: 'traitements',label: `Traitements (${patDispensings.length})`,    icon: 'package'  }] : []),
    ...(patInvoices.length > 0        ? [{ id: 'factures',   label: `Factures (${patInvoices.length})`,          icon: 'file-text'}] : []),
  ];

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

      {/* ── Header dossier ── */}
      <div style={{ background: 'linear-gradient(135deg, #0f2460 0%, #1e40af 55%, #1d4ed8 100%)', flexShrink: 0 }}>
        <div style={{ padding: '22px 32px 0' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20 }}>

            {/* Bouton retour */}
            <button onClick={onBack} aria-label="Retour à la liste des patients" title="Retour à la liste" style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 6 }}>
              <Icon name="arrow-left" size={16} color="white"/>
            </button>

            {/* Avatar */}
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <div style={{ width: 68, height: 68, borderRadius: '50%', border: '2.5px solid rgba(255,255,255,0.6)', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.25)' }}>
                <Avatar name={name} src={u.avatar} size={68}/>
              </div>
              {canEdit && (
                <button onClick={() => avatarInputRef.current?.click()}
                  style={{ position: 'absolute', bottom: 1, right: 1, width: 22, height: 22, borderRadius: '50%', background: '#10b981', border: '2px solid white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}>
                  {uploading ? <span style={{ fontSize: 8, color: 'white' }}>…</span> : <Icon name="plus" size={11} color="white"/>}
                </button>
              )}
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} style={{ display: 'none' }}/>
            </div>

            {/* Infos patient */}
            <div style={{ flex: 1, paddingTop: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'white', letterSpacing: '-0.025em' }}>{name}</h2>
                {patient.deceased?.date && (
                  <span style={{ background: 'rgba(255,255,255,0.22)', border: '1px solid rgba(255,255,255,0.35)', color: 'white', borderRadius: 6, padding: '2px 9px', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em' }}>
                    ✝ Décédé(e) le {fmtDate(patient.deceased.date)}
                  </span>
                )}
                {patient.isVip && (
                  <span style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: 'white', borderRadius: 6, padding: '2px 9px', fontSize: 11, fontWeight: 700, letterSpacing: '0.04em' }}>⭐ VIP</span>
                )}
                {!u.isActive && (
                  <span style={{ background: 'rgba(239,68,68,0.25)', border: '1px solid rgba(239,68,68,0.4)', color: '#fca5a5', borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 700 }}>Désactivé</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-mono)', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.18)', color: 'rgba(255,255,255,0.9)', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>{patient.patientId}</span>
                <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{age > 0 ? `${age} ans` : '—'}</span>
                {patient.bloodGroup && (
                  <span style={{ background: 'rgba(239,68,68,0.25)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 700 }}>🩸 {patient.bloodGroup}</span>
                )}
                <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{u.email}</span>
                {u.phone && <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 13 }}>{u.phone}</span>}
                {(patient.allergies?.length ?? 0) > 0 && (
                  <span style={{ background: 'rgba(239,68,68,0.2)', color: '#fca5a5', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>⚠ {patient.allergies.length} allergie{patient.allergies.length > 1 ? 's' : ''}</span>
                )}
                {(patient.chronicConditions?.length ?? 0) > 0 && (
                  <span style={{ background: 'rgba(245,158,11,0.2)', color: '#fcd34d', borderRadius: 6, padding: '3px 9px', fontSize: 11.5, fontWeight: 600 }}>🔵 {patient.chronicConditions.length} condition{patient.chronicConditions.length > 1 ? 's' : ''}</span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: 8, flexShrink: 0, paddingTop: 4 }}>
              {authUser?.role === 'admin' && (
                <button onClick={handleResendEmail} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.9)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <Icon name="mail" size={13} color="white"/> Renvoyer email
                </button>
              )}
              {canEdit && (
                <button onClick={() => setEditMode(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 9, background: 'white', border: 'none', color: '#1e40af', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', whiteSpace: 'nowrap' }}>
                  <Icon name="edit" size={13}/> Modifier
                </button>
              )}
              {authUser?.role === 'admin' && (
                <button onClick={handleDelete} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'rgba(239,68,68,0.18)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                  <Icon name="trash" size={13} color="#fca5a5"/> {u.isActive ? 'Désactiver' : 'Désactivé'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabs — underline sur fond gradient */}
        <div style={{ display: 'flex', gap: 0, marginTop: 20, paddingLeft: 32, paddingRight: 32 }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id as typeof tab)} style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '11px 16px', border: 'none', cursor: 'pointer', fontSize: 13,
              background: 'transparent', whiteSpace: 'nowrap',
              color: tab === t.id ? 'white' : 'rgba(255,255,255,0.5)',
              fontWeight: tab === t.id ? 700 : 500,
              borderBottom: tab === t.id ? '2.5px solid white' : '2.5px solid transparent',
              transition: 'color 0.15s',
            }}>
              <Icon name={t.icon} size={13} color={tab === t.id ? 'white' : 'rgba(255,255,255,0.5)'}/>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Contenu onglets ── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px', background: 'var(--neutral-50)' }}>

        {/* ── Identité ── */}
        {tab === 'identity' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 960 }}>

            {/* Carte principale : infos perso + adresse côte à côte */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

              {/* Infos personnelles */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={18} color="#1d4ed8" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>INFORMATIONS PERSONNELLES</span>
                </div>
                {[
                  { l: 'Prénom',    v: u.firstName },
                  { l: 'Nom',       v: u.lastName },
                  { l: 'Email',     v: u.email },
                  { l: 'Téléphone', v: u.phone || '—' },
                  { l: 'Genre',     v: patient.gender === 'M' ? 'Homme' : patient.gender === 'F' ? 'Femme' : 'Autre' },
                  { l: 'Naissance', v: `${fmtDate(patient.dateOfBirth)} · ${age > 0 ? `${age} ans` : '—'}` },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827', textAlign: 'right', maxWidth: 200 }}>{r.v}</span>
                  </div>
                ))}
              </div>

              {/* Adresse */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="map-pin" size={18} color="#15803d" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ADRESSE</span>
                </div>
                {[
                  { l: 'Rue',     v: patient.address?.street || '—' },
                  { l: 'Ville',   v: patient.address?.city   || '—' },
                  { l: 'Région',  v: patient.address?.region || '—' },
                  { l: 'Pays',    v: patient.address?.country || 'Sénégal' },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827' }}>{r.v}</span>
                  </div>
                ))}

                {/* Séparateur visuel */}
                <div style={{ margin: '18px 0 14px', borderTop: '1px solid #f3f4f6' }}/>

                {/* Contact urgence intégré */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff7ed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="siren" size={18} color="#ea580c" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>CONTACT D'URGENCE</span>
                </div>
                {[
                  { l: 'Nom',      v: patient.emergencyContact?.name || '—' },
                  { l: 'Tél.',     v: patient.emergencyContact?.phone || '—' },
                  { l: 'Relation', v: patient.emergencyContact?.relationship || '—' },
                ].map((r, i, arr) => (
                  <div key={r.l} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                    <span style={{ fontSize: 12.5, color: '#9ca3af', fontWeight: 500 }}>{r.l}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111827' }}>{r.v}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Assurance — carte pleine largeur avec barre de couverture */}
            <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="shield" size={18} color="#15803d" strokeWidth={1.75}/></div>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ASSURANCE MALADIE</span>
              </div>

              {patient.insurance?.provider ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16 }}>
                  {[
                    { l: 'Assureur',   v: patient.insurance.provider,                iconName: 'building',  iconColor: '#6b7280' },
                    { l: 'N° membre',  v: patient.insurance.memberId || '—',          iconName: 'id-card',   iconColor: '#7c3aed' },
                    { l: 'Couverture', v: `${patient.insurance.coverage}%`,           iconName: 'chart-bar', iconColor: '#0369a1' },
                    { l: 'Expiration', v: fmtDate(patient.insurance.expiryDate),      iconName: 'calendar',  iconColor: '#b45309' },
                  ].map(r => (
                    <div key={r.l} style={{ background: '#f9fafb', borderRadius: 12, padding: '14px 16px' }}>
                      <div style={{ marginBottom: 6 }}><Icon name={r.iconName} size={18} color={r.iconColor} strokeWidth={1.75}/></div>
                      <div style={{ fontSize: 11.5, color: '#9ca3af', fontWeight: 500, marginBottom: 4 }}>{r.l}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>{r.v}</div>
                    </div>
                  ))}
                  {/* Barre de couverture */}
                  {patient.insurance.coverage > 0 && (
                    <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#9ca3af', marginBottom: 6 }}>
                        <span>Taux de prise en charge</span>
                        <span style={{ fontWeight: 700, color: patient.insurance.coverage >= 75 ? '#059669' : patient.insurance.coverage >= 50 ? '#d97706' : '#dc2626' }}>{patient.insurance.coverage}%</span>
                      </div>
                      <div style={{ height: 7, background: '#f3f4f6', borderRadius: 99 }}>
                        <div style={{ height: '100%', width: `${patient.insurance.coverage}%`, borderRadius: 99, background: patient.insurance.coverage >= 75 ? '#10b981' : patient.insurance.coverage >= 50 ? '#f59e0b' : '#ef4444', transition: 'width 0.5s' }}/>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px', background: '#f9fafb', borderRadius: 12, color: '#9ca3af', fontSize: 13 }}>
                  <Icon name="info" size={20} color="#9ca3af" strokeWidth={1.75}/>
                  <span>Aucune assurance maladie renseignée pour ce patient.</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Dossier médical ── */}
        {tab === 'medical' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 960 }}>

            {/* Rangée haute : Données essentielles + Allergies + Conditions */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

              {/* Données biologiques */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="dna" size={18} color="#dc2626" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>DONNÉES BIOLOGIQUES</span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                  {patient.bloodGroup && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', background: '#fff1f2', borderRadius: 12 }}>
                      <Icon name="activity" size={22} color="#dc2626" strokeWidth={2}/>
                      <div>
                        <div style={{ fontSize: 10, color: '#f87171', fontWeight: 600 }}>GROUPE SANGUIN</div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626', letterSpacing: '-0.01em' }}>{patient.bloodGroup}</div>
                      </div>
                    </div>
                  )}
                  {patient.isVip && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', background: '#eff6ff', borderRadius: 12 }}>
                      <Icon name="star" size={22} color="#1d4ed8" strokeWidth={2}/>
                      <div>
                        <div style={{ fontSize: 10, color: '#60a5fa', fontWeight: 600 }}>STATUT</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#1d4ed8' }}>VIP</div>
                      </div>
                    </div>
                  )}
                  {!patient.bloodGroup && !patient.isVip && (
                    <div style={{ fontSize: 13, color: '#9ca3af' }}>Aucune donnée biologique renseignée</div>
                  )}
                </div>

                {patient.notes && (
                  <>
                    <div style={{ borderTop: '1px solid #f3f4f6', margin: '14px 0 14px' }}/>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                      <div style={{ width: 34, height: 34, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="notes" size={18} color="#15803d" strokeWidth={1.75}/></div>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>NOTES CLINIQUES</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 13.5, color: '#374151', lineHeight: 1.65, borderLeft: '3px solid #10b981', paddingLeft: 14, background: '#f9fafb', borderRadius: '0 10px 10px 0', padding: '12px 14px 12px 16px' }}>{patient.notes}</p>
                  </>
                )}
              </div>

              {/* Allergies + Conditions */}
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                {/* Allergies */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fff1f2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="alert" size={18} color="#dc2626" strokeWidth={1.75}/></div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>ALLERGIES</span>
                  </div>
                  {patient.allergies?.length > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: 99 }}>{patient.allergies.length}</span>
                  )}
                </div>
                {patient.allergies?.length > 0
                  ? <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 18 }}>
                      {patient.allergies.map(a => (
                        <span key={a} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', background: '#fee2e2', color: '#b91c1c', fontSize: 12.5, fontWeight: 600, borderRadius: 99, border: '1px solid #fecaca' }}>
                          <Icon name="alert" size={11} color="#b91c1c" strokeWidth={2}/>{a}
                        </span>
                      ))}
                    </div>
                  : <div style={{ fontSize: 12.5, color: '#9ca3af', marginBottom: 18, fontStyle: 'italic' }}>Aucune allergie connue</div>
                }

                <div style={{ borderTop: '1px solid #f3f4f6', margin: '0 0 16px' }}/>

                {/* Conditions chroniques */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#fffbeb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" size={18} color="#d97706" strokeWidth={1.75}/></div>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>CONDITIONS CHRONIQUES</span>
                  </div>
                  {patient.chronicConditions?.length > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#d97706', background: '#fef3c7', padding: '2px 8px', borderRadius: 99 }}>{patient.chronicConditions.length}</span>
                  )}
                </div>
                {patient.chronicConditions?.length > 0
                  ? <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                      {patient.chronicConditions.map(c => (
                        <span key={c} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', background: '#fef3c7', color: '#92400e', fontSize: 12.5, fontWeight: 600, borderRadius: 99, border: '1px solid #fde68a' }}>
                          <Icon name="heart" size={11} color="#d97706" strokeWidth={2}/>{c}
                        </span>
                      ))}
                    </div>
                  : <div style={{ fontSize: 12.5, color: '#9ca3af', fontStyle: 'italic' }}>Aucune condition chronique</div>
                }
              </div>
            </div>

            {/* Médecins traitants — carte pleine largeur */}
            {patient.doctors && patient.doctors.length > 0 && (
              <div style={{ background: 'white', borderRadius: 16, padding: '22px 24px', boxShadow: '0 1px 12px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="stethoscope" size={18} color="#1d4ed8" strokeWidth={1.75}/></div>
                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#6b7280', letterSpacing: '0.07em' }}>MÉDECINS TRAITANTS</span>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: '#9ca3af' }}>{patient.doctors.length} médecin{patient.doctors.length > 1 ? 's' : ''}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
                  {patient.doctors.map(d => {
                    const doc = d as unknown as { _id: string; specialty: string; user: { firstName: string; lastName: string } };
                    const dName = `${doc.user?.firstName ?? ''} ${doc.user?.lastName ?? ''}`.trim() || 'Médecin';
                    return (
                      <div key={doc._id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: '#f9fafb', borderRadius: 14, border: '1px solid #f3f4f6', transition: 'box-shadow 0.15s' }}>
                        <div style={{ width: 46, height: 46, borderRadius: 14, background: 'linear-gradient(135deg, #1e40af, #3b82f6)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'white', fontWeight: 800, fontSize: 16 }}>
                          {doc.user?.firstName?.[0] ?? 'D'}{doc.user?.lastName?.[0] ?? ''}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Dr. {dName}</div>
                          {doc.specialty && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{doc.specialty}</div>}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', display: 'inline-block' }}/>
                            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>Médecin traitant</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Consultations ── */}
        {tab === 'records' && (
          <div style={{ maxWidth: 900 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Historique des consultations</h3>
              {canEdit && (
                <Button variant="primary" size="sm" icon="plus" onClick={() => { setEditRecord(null); setShowRecordModal(true); }}>
                  Nouvelle consultation
                </Button>
              )}
            </div>

            {records.length === 0
              ? <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>🩺</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Aucune consultation enregistrée</div>
                </div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {records.map(r => {
                    const isExpanded = expandedRecord === r._id;
                    const docObj = r.doctor as { _id: string; specialty: string; user: { firstName: string; lastName: string } };
                    return (
                      <Card key={r._id} padding={0} style={{ overflow: 'hidden' }}>
                        {/* Summary row */}
                        <button onClick={() => setExpandedRecord(isExpanded ? null : r._id)}
                          style={{ width: '100%', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <Icon name="document" size={20} color="var(--primary-600)"/>
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                              <Badge tone={RECORD_TYPE_TONES[r.type] as 'primary'} size="xs">{RECORD_TYPE_LABELS[r.type]}</Badge>
                              {r.isConfidential && <Badge tone="danger" size="xs">Confidentiel</Badge>}
                              {r.diagnosis && <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-900)' }}>{r.diagnosis}</span>}
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                              {fmtDate(r.date)} · Dr. {docObj?.user?.firstName} {docObj?.user?.lastName} · {docObj?.specialty}
                              {r.vitals?.heartRate && <span> · ❤ {r.vitals.heartRate} bpm</span>}
                              {r.vitals?.bloodPressure && <span> · BP {r.vitals.bloodPressure}</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {r.prescriptions.length > 0 && <Badge tone="info" size="xs">{r.prescriptions.length} Rx</Badge>}
                            <Icon name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
                          </div>
                        </button>

                        {/* Expanded detail */}
                        {isExpanded && (
                          <div style={{ padding: '0 20px 20px', borderTop: '1px solid var(--neutral-100)' }}>
                            <div style={{ paddingTop: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                              {r.chiefComplaint && (
                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 6 }}>MOTIF</div>
                                  <div style={{ fontSize: 13.5 }}>{r.chiefComplaint}</div>
                                </div>
                              )}
                              {r.treatment && (
                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 6 }}>TRAITEMENT</div>
                                  <div style={{ fontSize: 13.5 }}>{r.treatment}</div>
                                </div>
                              )}
                            </div>

                            {/* Constantes */}
                            {r.vitals && Object.values(r.vitals).some(Boolean) && (
                              <div style={{ marginTop: 14 }}>
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>CONSTANTES</div>
                                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                                  {r.vitals.bloodPressure && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>TA</strong> {r.vitals.bloodPressure}</div>}
                                  {r.vitals.heartRate     && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>FC</strong> {r.vitals.heartRate} bpm</div>}
                                  {r.vitals.temperature   && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>T°</strong> {r.vitals.temperature}°C</div>}
                                  {r.vitals.weight        && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>Poids</strong> {r.vitals.weight} kg</div>}
                                  {r.vitals.oxygenSaturation && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>SpO2</strong> {r.vitals.oxygenSaturation}%</div>}
                                  {r.vitals.bloodGlucose  && <div style={{ padding: '6px 12px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 12.5 }}><strong>Glyc.</strong> {r.vitals.bloodGlucose} g/L</div>}
                                </div>
                              </div>
                            )}

                            {/* Prescriptions */}
                            {r.prescriptions.length > 0 && (
                              <div style={{ marginTop: 14 }}>
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 8 }}>ORDONNANCE</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                  {r.prescriptions.map((px, i) => (
                                    <div key={i} style={{ display: 'flex', gap: 12, padding: '8px 12px', background: 'var(--primary-50)', borderRadius: 8, fontSize: 13 }}>
                                      <strong style={{ minWidth: 140 }}>{px.medication}</strong>
                                      <span style={{ color: 'var(--neutral-600)' }}>{px.dosage} · {px.frequency} · {px.duration}</span>
                                      {px.instructions && <span style={{ color: 'var(--neutral-500)', fontStyle: 'italic' }}>({px.instructions})</span>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {r.followUpDate && (
                              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--teal-700)' }}>
                                <Icon name="calendar" size={14} color="var(--teal-600)"/>
                                Suivi prévu le {fmtDate(r.followUpDate)}
                              </div>
                            )}

                            {r.notes && (
                              <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 8, fontSize: 13, color: 'var(--neutral-600)', fontStyle: 'italic' }}>
                                {r.notes}
                              </div>
                            )}

                            {canEdit && (
                              <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                                <Button variant="secondary" size="xs" icon="edit" onClick={() => { setEditRecord(r); setShowRecordModal(true); }}>Modifier</Button>
                                <Button variant="danger" size="xs" icon="trash" onClick={async () => {
                                  if (!await confirmDelete('Supprimer cette consultation ?')) return;
                                  await deletePatientRecord(patientId, r._id);
                                  setRecords(rs => rs.filter(x => x._id !== r._id));
                                }}>Supprimer</Button>
                              </div>
                            )}
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
            }
          </div>
        )}

        {/* ── Rendez-vous ── */}
        {tab === 'appointments' && (
          <div style={{ maxWidth: 900 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>Historique des rendez-vous</h3>
            {appointments.length === 0
              ? <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>📅</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun rendez-vous enregistré</div>
                </div>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {appointments.map(a => (
                    <Card key={a._id} padding={16}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div style={{ textAlign: 'center', minWidth: 52, background: 'var(--primary-50)', borderRadius: 10, padding: '8px 0' }}>
                          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--primary-700)', lineHeight: 1 }}>
                            {new Date(a.date).getDate()}
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--primary-500)', textTransform: 'uppercase' }}>
                            {new Date(a.date).toLocaleDateString('fr-FR', { month: 'short' })}
                          </div>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>
                              Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName}
                            </span>
                            <Badge tone={APT_STATUS_TONE[a.status] as 'success'} size="xs">{APT_STATUS_LABEL[a.status]}</Badge>
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>
                            {a.startTime} — {a.motif}
                            {a.fee > 0 && <span> · {a.fee.toLocaleString()} XOF</span>}
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
            }
          </div>
        )}

        {/* ── Urgences ── */}
        {tab === 'urgences' && <UrgencesTab emergencies={patEmergencies} fmtDate={fmtDate} fmtTime={fmtTime}/>}

        {/* ── Analyses labo ── */}
        {tab === 'analyses' && (
          <AnalysesTab
            requests={patLabRequests} canEdit={isTreatingDoctor}
            fmtDateTime={fmtDateTime}
            onPrescribe={() => navigateTo('/laboratoire', { state: { prescribeFor: { patientId: patient._id, patientName: name } } })}
          />
        )}

        {/* ── Traitements dispensés ── */}
        {tab === 'traitements' && (
          <TraitementsTab
            dispensings={patDispensings} canEdit={isTreatingDoctor}
            fmtDate={fmtDate}
            onDispense={() => navigateTo('/pharmacy', { state: { dispenseFor: { patientId: patient._id, patientName: name } } })}
          />
        )}

        {/* ── Factures ── */}
        {tab === 'factures' && <FacturesTab invoices={patInvoices} fmtDate={fmtDate} onDownload={downloadInvoicePdf}/>}

        {/* ── Imagerie ── */}
        {tab === 'imagerie' && (
          <ImagerieTab
            requests={patImagingRequests} canEdit={isTreatingDoctor}
            fmtDate={fmtDate}
            onPrescribe={() => navigateTo('/imagerie', { state: { prescribeFor: { patientId: patient._id, patientName: name } } })}
          />
        )}

        {/* ── Documents ── */}
        {tab === 'documents' && (
          <div style={{ maxWidth: 900 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Documents du dossier</h3>
              {canEdit && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button variant="secondary" size="sm" icon="plus" onClick={() => setShowDocUpload(true)}>
                    Ajouter un document
                  </Button>
                  {authUser?.role === 'doctor' && (
                    <>
                      <Button variant="primary" size="sm" icon="document" onClick={() => setShowPdfGen('ordonnance')}>
                        Ordonnance
                      </Button>
                      <Button variant="secondary" size="sm" icon="document" onClick={() => setShowPdfGen('analyse')}>
                        Demande d'analyses
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>

            {documents.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--neutral-400)' }}>
                <div style={{ fontSize: 36, marginBottom: 12 }}>📁</div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Aucun document dans ce dossier</div>
                {(authUser?.role === 'doctor' || authUser?.role === 'admin') && (
                  <div style={{ fontSize: 13, marginTop: 6 }}>Ajoutez un document ou générez une ordonnance PDF.</div>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {documents.map(doc => (
                  <Card key={doc._id} padding={16}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 20 }}>
                        {doc.mimeType === 'application/pdf' ? '📄' : doc.mimeType.startsWith('image/') ? '🖼️' : '📎'}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.title}</span>
                          <Badge tone={DOC_TYPE_TONE[doc.type] as 'primary'} size="xs">
                            {DOC_TYPE_OPTIONS.find(o => o.value === doc.type)?.label ?? doc.type}
                          </Badge>
                          {doc.isGenerated && <Badge tone="teal" size="xs">PDF généré</Badge>}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--neutral-500)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <span>{fmtDate(doc.createdAt)}</span>
                          <span>·</span>
                          <span>{doc.uploadedBy?.firstName} {doc.uploadedBy?.lastName}</span>
                          <span>·</span>
                          <span>{fmtSize(doc.size)}</span>
                          {doc.description && <><span>·</span><span style={{ fontStyle: 'italic' }}>{doc.description}</span></>}
                        </div>
                      </div>
                      <DocActions doc={doc} authUser={authUser} onDelete={() => setDocuments(ds => ds.filter(d => d._id !== doc._id))}/>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {editMode && (
        <CreatePatientModal
          editPatient={patient}
          onClose={() => setEditMode(false)}
          onSuccess={p => { setPatient(p); setEditMode(false); }}
        />
      )}
      {showRecordModal && (
        <RecordModal
          patientId={patientId}
          editRecord={editRecord}
          onClose={() => setShowRecordModal(false)}
          onSuccess={r => {
            setRecords(rs => editRecord ? rs.map(x => x._id === r._id ? r : x) : [r, ...rs]);
            setShowRecordModal(false);
          }}
        />
      )}
      {showDocUpload && (
        <DocUploadModal
          patientId={patientId}
          onClose={() => setShowDocUpload(false)}
          onSuccess={d => { setDocuments(prev => [d, ...prev]); setShowDocUpload(false); }}
        />
      )}
      {showPdfGen && (
        <PdfGeneratorModal
          patientId={patientId}
          type={showPdfGen}
          onClose={() => setShowPdfGen(null)}
          onSuccess={d => { setDocuments(prev => [d, ...prev]); setShowPdfGen(null); }}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════
// LISTE DES PATIENTS
// ════════════════════════════════════════════════════════════════════════
