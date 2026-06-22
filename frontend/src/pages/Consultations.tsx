import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import {
  getConsultations,
  type Consultation,
  type ConsultationListParams,
} from '../services/consultations';
import { getPatientDocuments, downloadDocumentFile } from '../services/patients';
import type { PatientDocument } from '../types';
import { exportCSV, csvFilename } from '../utils/csv';

// ── Constantes d'affichage ────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = {
  consultation:    'Consultation',
  'follow-up':     'Suivi',
  exam:            'Examen',
  teleconsultation:'Téléconsultation',
  emergency:       'Urgence',
};

const TYPE_TONE: Record<string, string> = {
  consultation:    'primary',
  'follow-up':     'teal',
  exam:            'info',
  teleconsultation:'info',
  emergency:       'danger',
};

const TYPE_ICON: Record<string, string> = {
  consultation:    'stethoscope',
  'follow-up':     'refresh',
  exam:            'flask',
  teleconsultation:'video',
  emergency:       'alert',
};

const GENDER_LABEL: Record<string, string> = { M: 'Homme', F: 'Femme', other: 'Autre' };

const DOC_TYPE_ICON: Record<string, string> = {
  ordonnance: '💊', analyse: '🧪', 'compte-rendu': '📝', autre: '📎',
};

function calcAge(dob?: string): number {
  if (!dob) return 0;
  const diff = Date.now() - new Date(dob).getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
}

function fmtDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function fmtTime(d: string | Date): string {
  return new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// ── Chip constante vitale ─────────────────────────────────────────────────────

function VitalChip({ label, value, unit }: { label: string; value: string | number; unit: string }) {
  return (
    <div style={{ padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 10, minWidth: 80 }}>
      <div style={{ fontSize: 10, color: 'var(--neutral-400)', fontWeight: 600, marginBottom: 2 }}>{label.toUpperCase()}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>{value}</span>
        <span style={{ fontSize: 10, color: 'var(--neutral-400)', fontFamily: 'var(--font-mono)' }}>{unit}</span>
      </div>
    </div>
  );
}

// ── Carte consultation (liste) ────────────────────────────────────────────────

function ConsultationCard({
  consultation, selected, onSelect, patientView = false,
}: {
  consultation: Consultation;
  selected:     boolean;
  onSelect:     () => void;
  patientView?: boolean;
}) {
  const pat     = consultation.patient;
  const doc     = consultation.doctor;
  const patName = pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : 'Patient inconnu';
  const drName  = doc?.user ? `Dr. ${doc.user.firstName} ${doc.user.lastName}` : 'Médecin inconnu';
  const age     = calcAge(pat?.dateOfBirth);
  const hasPx   = consultation.prescriptions.length > 0;
  const hasFollowUp = !!consultation.followUpDate;

  return (
    <button
      onClick={onSelect}
      style={{
        display: 'flex', alignItems: 'center', gap: 16,
        padding: '16px 20px', borderRadius: 14, textAlign: 'left', width: '100%',
        background: selected ? 'var(--primary-50)' : 'white',
        border: `1.5px solid ${selected ? 'var(--primary-300)' : 'var(--neutral-100)'}`,
        cursor: 'pointer', transition: 'border-color 0.15s, background 0.15s',
        boxShadow: selected ? '0 0 0 2px var(--primary-100)' : '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      {/* Icône type */}
      <div style={{
        width: 44, height: 44, borderRadius: 12, flexShrink: 0,
        background: `var(--${TYPE_TONE[consultation.type] ?? 'primary'}-50)`,
        color: `var(--${TYPE_TONE[consultation.type] ?? 'primary'}-600)`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon name={TYPE_ICON[consultation.type] ?? 'stethoscope'} size={20}/>
      </div>

      {/* Info principale */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {patientView ? (
          // Vue patient : médecin en titre, motif/diagnostic en sous-titre
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
              <span style={{ fontSize: 14.5, fontWeight: 700 }}>{drName}</span>
              <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{doc.specialty}</span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--neutral-600)', marginBottom: 4 }}>
              {consultation.chiefComplaint ?? consultation.appointment?.motif ?? '—'}
            </div>
            {consultation.diagnosis && (
              <div style={{ fontSize: 12, color: 'var(--primary-700)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 320 }}>
                {consultation.diagnosis}
              </div>
            )}
          </>
        ) : (
          // Vue médecin/admin : patient en titre
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
              <span style={{ fontSize: 14.5, fontWeight: 700 }}>{patName}</span>
              {age > 0 && <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{age} ans</span>}
              {pat.bloodGroup && (
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 6px', borderRadius: 99, background: 'var(--danger-50)', color: 'var(--danger-600)' }}>
                  {pat.bloodGroup}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginBottom: 4 }}>
              {drName} · {doc.specialty}
            </div>
            {consultation.diagnosis && (
              <div style={{ fontSize: 12, color: 'var(--neutral-600)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 320 }}>
                {consultation.diagnosis}
              </div>
            )}
          </>
        )}
      </div>

      {/* Badges + date */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>{fmtDate(consultation.date)}</div>
        {consultation.appointment?.startTime && (
          <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--neutral-400)' }}>
            {consultation.appointment.startTime}
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Badge tone={TYPE_TONE[consultation.type] as never ?? 'neutral'} size="xs">
            {TYPE_LABEL[consultation.type] ?? consultation.type}
          </Badge>
          {hasPx && (
            <Badge tone="teal" size="xs" icon="pill">
              {consultation.prescriptions.length} médicament{consultation.prescriptions.length > 1 ? 's' : ''}
            </Badge>
          )}
          {hasFollowUp && <Badge tone="warning" size="xs" icon="calendar">Suivi</Badge>}
        </div>
      </div>

      <Icon name="chevron-right" size={15} color={selected ? 'var(--primary-500)' : 'var(--neutral-300)'}/>
    </button>
  );
}

// ── Panneau de détail ─────────────────────────────────────────────────────────

type DetailTab = 'clinique' | 'prescriptions' | 'documents';

function ConsultationDetail({
  consultation, onClose,
}: {
  consultation: Consultation;
  onClose:      () => void;
}) {
  const pat      = consultation.patient;
  const doc      = consultation.doctor;
  const age      = calcAge(pat.dateOfBirth);
  const navigate = useNavigate();
  const [tab,  setTab]  = useState<DetailTab>('clinique');
  const [docs, setDocs] = useState<PatientDocument[]>([]);
  const [dlId, setDlId] = useState<string | null>(null);

  useEffect(() => {
    if (!pat._id) return;
    getPatientDocuments(pat._id)
      .then(r => {
        const filtered = r.documents.filter(
          (d: PatientDocument & { consultationId?: string }) =>
            d.consultationId === consultation._id || (d as any).consultationId?.toString?.() === consultation._id
        );
        setDocs(filtered);
      })
      .catch(() => {});
  }, [pat._id, consultation._id]);

  const handleDownload = async (d: PatientDocument) => {
    setDlId(d._id);
    try { await downloadDocumentFile(d); }
    finally { setDlId(null); }
  };

  const v = consultation.vitals;
  const hasVitals = v && Object.values(v).some(x => x !== undefined && x !== null && x !== '');

  const TABS: { id: DetailTab; label: string; icon: string }[] = [
    { id: 'clinique',      label: 'Clinique',       icon: 'stethoscope' },
    { id: 'prescriptions', label: `Ordonnance (${consultation.prescriptions.length})`, icon: 'pill' },
    { id: 'documents',     label: `Documents (${docs.length})`, icon: 'file' },
  ];

  return (
    <div style={{
      width: 500, flexShrink: 0, background: 'white',
      borderLeft: '1px solid var(--neutral-100)',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.05em', marginBottom: 4 }}>CONSULTATION</div>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.01em' }}>
              {pat.user.firstName} {pat.user.lastName}
            </div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        {/* Patient card */}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '12px 14px', background: 'var(--neutral-50)', borderRadius: 12, marginBottom: 12 }}>
          <Avatar name={`${pat.user.firstName} ${pat.user.lastName}`} size={44}/>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 3 }}>
              <span style={{ fontWeight: 700, fontSize: 14 }}>{pat.user.firstName} {pat.user.lastName}</span>
              {pat.bloodGroup && (
                <span style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 6px', borderRadius: 99, background: 'var(--danger-50)', color: 'var(--danger-600)' }}>{pat.bloodGroup}</span>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>
              {age > 0 ? `${age} ans` : '—'}{pat.gender ? ` · ${GENDER_LABEL[pat.gender] ?? pat.gender}` : ''}
              {pat.patientId ? ` · ${pat.patientId}` : ''}
            </div>
            {pat.allergies && pat.allergies.length > 0 && (
              <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                <Icon name="alert" size={11} color="var(--danger-500)"/>
                <span style={{ fontSize: 11, color: 'var(--danger-600)', fontWeight: 600 }}>Allergie :</span>
                <span style={{ fontSize: 11, color: 'var(--danger-600)' }}>{pat.allergies.join(', ')}</span>
              </div>
            )}
          </div>
        </div>

        {/* Doctor + date row */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 10px', background: 'var(--primary-50)', borderRadius: 9, fontSize: 12.5, fontWeight: 600, color: 'var(--primary-700)' }}>
            <Icon name="stethoscope" size={13}/>
            Dr. {doc.user.firstName} {doc.user.lastName}
            {doc.specialty && <span style={{ fontWeight: 400, color: 'var(--primary-500)' }}>· {doc.specialty}</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 10px', background: 'var(--neutral-50)', borderRadius: 9, fontSize: 12.5, fontWeight: 600 }}>
            <Icon name="calendar" size={13} color="var(--neutral-500)"/>
            {fmtDate(consultation.date)}
            {consultation.appointment?.startTime && (
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--neutral-400)' }}>
                {consultation.appointment.startTime}
              </span>
            )}
          </div>
          <Badge tone={TYPE_TONE[consultation.type] as never ?? 'neutral'} size="sm">
            {TYPE_LABEL[consultation.type] ?? consultation.type}
          </Badge>
          <button
            onClick={() => navigate('/laboratoire', { state: { prescribeFor: {
              patientId:      pat._id,
              patientName:    `${pat.user.firstName} ${pat.user.lastName}`,
              doctorId:       doc._id,
              consultationId: consultation._id,
            }}})}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--teal-50)', border: '1.5px solid var(--teal-200)', color: 'var(--teal-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            <Icon name="flask" size={12} color="var(--teal-600)"/>
            Prescrire analyses
          </button>
          <button
            onClick={() => navigate('/pharmacy', { state: { dispenseFor: {
              patientId:      pat._id,
              patientName:    `${pat.user.firstName} ${pat.user.lastName}`,
              consultationId: consultation._id,
            }}})}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--success-50)', border: '1.5px solid var(--success-200)', color: 'var(--success-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            <Icon name="package" size={12} color="var(--success-600)"/>
            Dispenser médicaments
          </button>
          <button
            onClick={() => navigate('/imagerie', { state: { prescribeFor: {
              patientId:      pat._id,
              patientName:    `${pat.user.firstName} ${pat.user.lastName}`,
              doctorId:       doc._id,
              consultationId: consultation._id,
            }}})}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--info-50)', border: '1.5px solid var(--info-200)', color: 'var(--info-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            <Icon name="camera" size={12} color="var(--info-600)"/>
            Prescrire imagerie
          </button>
          <button
            onClick={() => navigate('/billing', { state: { invoiceFor: {
              patientId:      pat._id,
              patientName:    `${pat.user.firstName} ${pat.user.lastName}`,
              consultationId: consultation._id,
            }}})}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--primary-50)', border: '1.5px solid var(--primary-200)', color: 'var(--primary-700)', cursor: 'pointer', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}
          >
            <Icon name="file-text" size={12} color="var(--primary-600)"/>
            Générer facture
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--neutral-100)', padding: '0 24px' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '12px 16px',
            fontSize: 13, fontWeight: tab === t.id ? 700 : 500, background: 'none', border: 'none', cursor: 'pointer',
            color: tab === t.id ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: `2px solid ${tab === t.id ? 'var(--primary-700)' : 'transparent'}`,
            marginBottom: -1,
          }}>
            <Icon name={t.icon} size={13}/>
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>

        {/* ── Tab : Clinique ── */}
        {tab === 'clinique' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Constantes vitales */}
            {hasVitals && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 10 }}>CONSTANTES VITALES</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {v?.bloodPressure    && <VitalChip label="Tension"   value={v.bloodPressure}    unit="mmHg"/>}
                  {v?.heartRate        && <VitalChip label="Pouls"     value={v.heartRate}        unit="bpm"/>}
                  {v?.temperature      && <VitalChip label="Temp."     value={v.temperature}      unit="°C"/>}
                  {v?.oxygenSaturation && <VitalChip label="SpO₂"      value={v.oxygenSaturation} unit="%"/>}
                  {v?.weight           && <VitalChip label="Poids"     value={v.weight}           unit="kg"/>}
                  {v?.height           && <VitalChip label="Taille"    value={v.height}           unit="cm"/>}
                </div>
              </div>
            )}

            {/* Motif */}
            {(consultation.chiefComplaint || consultation.appointment?.motif) && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>MOTIF DE CONSULTATION</div>
                <div style={{ fontSize: 13.5, color: 'var(--neutral-800)', lineHeight: 1.6, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                  {consultation.chiefComplaint ?? consultation.appointment?.motif}
                </div>
              </div>
            )}

            {/* Traitement (contient symptômes + exam + traitement concaténés) */}
            {consultation.treatment && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>EXAMEN & TRAITEMENT</div>
                <div style={{ fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.7, whiteSpace: 'pre-wrap', padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                  {consultation.treatment}
                </div>
              </div>
            )}

            {/* Diagnostic */}
            {consultation.diagnosis && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>DIAGNOSTIC</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)', padding: '12px 16px', background: 'var(--primary-50)', borderRadius: 10, borderLeft: '3px solid var(--primary-500)', lineHeight: 1.5 }}>
                  {consultation.diagnosis}
                </div>
              </div>
            )}

            {/* Notes */}
            {consultation.notes && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em', marginBottom: 8 }}>OBSERVATIONS</div>
                <div style={{ fontSize: 13, color: 'var(--neutral-600)', lineHeight: 1.6, padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 10, whiteSpace: 'pre-wrap' }}>
                  {consultation.notes}
                </div>
              </div>
            )}

            {/* Suivi planifié */}
            {consultation.followUpDate && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--warning-50)', borderRadius: 10, border: '1px solid var(--warning-200)' }}>
                <Icon name="calendar" size={16} color="var(--warning-600)"/>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--warning-700)' }}>SUIVI PLANIFIÉ</div>
                  <div style={{ fontSize: 13, color: 'var(--warning-800)', fontWeight: 600 }}>{fmtDate(consultation.followUpDate)}</div>
                </div>
              </div>
            )}

            {!hasVitals && !consultation.chiefComplaint && !consultation.diagnosis && !consultation.treatment && (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)' }}>
                <Icon name="file" size={32} color="var(--neutral-200)"/>
                <div style={{ marginTop: 12, fontSize: 13 }}>Aucune donnée clinique enregistrée</div>
              </div>
            )}
          </div>
        )}

        {/* ── Tab : Prescriptions ── */}
        {tab === 'prescriptions' && (
          <div>
            {consultation.prescriptions.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)' }}>
                <Icon name="pill" size={32} color="var(--neutral-200)"/>
                <div style={{ marginTop: 12, fontSize: 13 }}>Aucune prescription</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {consultation.prescriptions.map((rx, i) => (
                  <div key={i} style={{ padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12, borderLeft: '3px solid var(--primary-400)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{rx.medication}</span>
                      <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--primary-700)', fontWeight: 600, background: 'var(--primary-50)', padding: '2px 8px', borderRadius: 6 }}>{rx.dosage}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--neutral-600)' }}>
                        <Icon name="refresh" size={11}/>
                        {rx.frequency}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--neutral-600)' }}>
                        <Icon name="clock" size={11}/>
                        {rx.duration}
                      </div>
                    </div>
                    {rx.instructions && (
                      <div style={{ marginTop: 6, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>{rx.instructions}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Tab : Documents ── */}
        {tab === 'documents' && (
          <div>
            {docs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)' }}>
                <Icon name="file" size={32} color="var(--neutral-200)"/>
                <div style={{ marginTop: 12, fontSize: 13 }}>Aucun document généré</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {docs.map(d => (
                  <div key={d._id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', background: 'var(--neutral-50)', borderRadius: 12 }}>
                    <div style={{ fontSize: 26, flexShrink: 0 }}>{DOC_TYPE_ICON[d.type] ?? '📎'}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 2 }}>
                        {fmtDate(d.createdAt)} · {(d.size / 1024).toFixed(0)} Ko
                      </div>
                    </div>
                    <button
                      onClick={() => handleDownload(d)}
                      disabled={dlId === d._id}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 9, background: 'var(--primary-600)', color: 'white', border: 'none', cursor: dlId === d._id ? 'wait' : 'pointer', fontSize: 12.5, fontWeight: 600, flexShrink: 0, opacity: dlId === d._id ? 0.6 : 1 }}
                    >
                      <Icon name={dlId === d._id ? 'loader' : 'download'} size={13} color="white"/>
                      {dlId === d._id ? '…' : 'Télécharger'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

type Period = 'today' | 'week' | 'month' | 'all';

const PERIOD_LABELS: Record<Period, string> = {
  today: "Aujourd'hui",
  week:  'Cette semaine',
  month: 'Ce mois',
  all:   'Tout',
};

const TYPES_ALL = [
  { value: '',               label: 'Tous les types' },
  { value: 'consultation',   label: 'Consultation'   },
  { value: 'follow-up',      label: 'Suivi'          },
  { value: 'exam',           label: 'Examen'         },
  { value: 'teleconsultation', label: 'Téléconsultation' },
  { value: 'emergency',      label: 'Urgence'        },
];

export default function Consultations() {
  const { user } = useAuth();
  const isPatient = user?.role === 'patient';

  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [total,         setTotal]         = useState(0);
  const [loading,       setLoading]       = useState(true);
  const [selected,      setSelected]      = useState<Consultation | null>(null);
  const [search,        setSearch]        = useState('');
  const [period,        setPeriod]        = useState<Period>('all');
  const [typeFilter,    setTypeFilter]    = useState('');

  const load = useCallback(() => {
    setLoading(true);
    const params: ConsultationListParams = { limit: 50 };
    if (typeFilter) params.type = typeFilter;

    const now = new Date();
    if (period === 'today') {
      const s = new Date(now); s.setHours(0, 0, 0, 0);
      params.dateFrom = s.toISOString().split('T')[0];
      params.dateTo   = s.toISOString().split('T')[0];
    } else if (period === 'week') {
      const mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); mon.setHours(0, 0, 0, 0);
      params.dateFrom = mon.toISOString().split('T')[0];
    } else if (period === 'month') {
      params.dateFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    }

    getConsultations(params)
      .then(r => { setConsultations(r.consultations); setTotal(r.total); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period, typeFilter, user?.role]);

  useEffect(() => { load(); }, [load]);

  // Fermer le panel si la consultation sélectionnée disparaît suite à un filtre
  useEffect(() => {
    if (selected && !consultations.find(c => c._id === selected._id)) setSelected(null);
  }, [consultations]);

  const filtered = useMemo(() => {
    if (!search.trim()) return consultations;
    const q = search.toLowerCase();
    return consultations.filter(c => {
      const patName = `${c.patient.user.firstName} ${c.patient.user.lastName}`.toLowerCase();
      const drName  = `${c.doctor.user.firstName} ${c.doctor.user.lastName}`.toLowerCase();
      const motif   = (c.chiefComplaint ?? c.appointment?.motif ?? '').toLowerCase();
      return patName.includes(q) || drName.includes(q) || c.diagnosis?.toLowerCase().includes(q) || motif.includes(q);
    });
  }, [consultations, search]);

  const stats = useMemo(() => {
    const todayStr = new Date().toDateString();
    return {
      total,
      today:         consultations.filter(c => new Date(c.date).toDateString() === todayStr).length,
      withPx:        consultations.filter(c => c.prescriptions.length > 0).length,
      withFollowUp:  consultations.filter(c => !!c.followUpDate).length,
    };
  }, [consultations, total]);

  const handleExportConsultations = () => {
    const TYPE_FR: Record<string, string> = {
      consultation: 'Consultation', 'follow-up': 'Suivi',
      exam: 'Examen', teleconsultation: 'Téléconsultation', emergency: 'Urgence',
    };
    exportCSV(csvFilename('consultations'), [
      'Date', 'Patient', 'Médecin', 'Type', 'Motif', 'Diagnostic', 'Traitement', 'Ordonnances', 'Suivi prévu',
    ], filtered.map(c => {
      const pat = c.patient?.user ? `${c.patient.user.firstName} ${c.patient.user.lastName}` : 'Inconnu';
      const dr  = c.doctor?.user  ? `Dr. ${c.doctor.user.firstName} ${c.doctor.user.lastName}` : 'Inconnu';
      return [
        new Date(c.date).toLocaleDateString('fr-FR'),
        pat, dr,
        TYPE_FR[c.type] ?? c.type,
        c.chiefComplaint ?? (c.appointment as any)?.motif ?? '',
        c.diagnosis ?? '',
        c.treatment ?? '',
        c.prescriptions?.length ?? 0,
        c.followUpDate ? new Date(c.followUpDate).toLocaleDateString('fr-FR') : '',
      ];
    }));
  };

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden', background: 'var(--neutral-50)' }}>

      {/* ── Contenu principal ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Stats bar */}
        {/* Titre page pour patient */}
        {isPatient && (
          <div style={{ padding: '24px 32px 0', flexShrink: 0 }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>Mes consultations</h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Historique de vos consultations médicales</p>
          </div>
        )}

        <div style={{ padding: isPatient ? '16px 32px 0' : '24px 32px 0', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, flexShrink: 0 }}>
          {[
            { icon: 'stethoscope', label: 'Total',             value: stats.total,        bg: 'var(--primary-50)',  color: 'var(--primary-700)'  },
            { icon: 'sun',         label: "Aujourd'hui",       value: stats.today,        bg: 'var(--teal-50)',     color: 'var(--teal-700)'     },
            { icon: 'pill',        label: 'Avec ordonnance',   value: stats.withPx,       bg: '#EDE9FE',           color: '#5B21B6'              },
            { icon: 'calendar',    label: 'Suivi planifié',    value: stats.withFollowUp, bg: 'var(--warning-50)', color: 'var(--warning-700)'  },
          ].map(s => (
            <Card key={s.label} padding={16} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: 11, background: s.bg, color: s.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name={s.icon} size={18}/>
              </div>
              <div>
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{loading ? '—' : s.value}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 1 }}>{s.label}</div>
              </div>
            </Card>
          ))}
        </div>

        {/* Filtres */}
        <div style={{ padding: '16px 32px', display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0 }}>

          {/* Période */}
          <div style={{ display: 'flex', background: 'var(--neutral-100)', borderRadius: 10, padding: 3, gap: 2 }}>
            {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                style={{ padding: '6px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', background: period === p ? 'white' : 'transparent', color: period === p ? 'var(--primary-700)' : 'var(--neutral-600)', boxShadow: period === p ? 'var(--shadow-xs)' : 'none' }}>
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>

          {/* Recherche */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', borderRadius: 10, padding: '8px 14px', border: '1px solid var(--neutral-200)', flex: 1, maxWidth: 280 }}>
            <Icon name="search" size={14} color="var(--neutral-400)"/>
            <input
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder={isPatient ? 'Médecin, motif, diagnostic…' : 'Patient, médecin, diagnostic…'}
              style={{ border: 'none', outline: 'none', fontSize: 13, background: 'transparent', flex: 1 }}
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 0 }}>
                <Icon name="x" size={12}/>
              </button>
            )}
          </div>

          {/* Type */}
          <select
            value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            style={{ padding: '8px 14px', borderRadius: 10, border: '1px solid var(--neutral-200)', background: 'white', fontSize: 13, fontWeight: 500, color: 'var(--neutral-700)', cursor: 'pointer', outline: 'none', fontFamily: 'inherit' }}
          >
            {TYPES_ALL.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>

          {/* Compteur résultats + export */}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12.5, color: 'var(--neutral-400)', fontWeight: 500 }}>
              {loading ? '' : `${filtered.length} résultat${filtered.length !== 1 ? 's' : ''}`}
            </span>
            {!isPatient && filtered.length > 0 && (
              <button
                onClick={handleExportConsultations}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12.5, fontWeight: 600, border: '1.5px solid var(--neutral-200)', background: 'white', color: 'var(--neutral-600)' }}
              >
                <Icon name="download" size={12}/>
                CSV
              </button>
            )}
          </div>
        </div>

        {/* Liste */}
        <div style={{ flex: 1, overflow: 'auto', padding: '0 32px 32px' }}>
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 82, borderRadius: 14 }}/>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0', color: 'var(--neutral-400)' }}>
              <Icon name="stethoscope" size={44} color="var(--neutral-200)"/>
              <div style={{ marginTop: 16, fontSize: 15, fontWeight: 600 }}>Aucune consultation trouvée</div>
              <div style={{ fontSize: 13, marginTop: 4 }}>Modifiez vos filtres ou vérifiez la période sélectionnée.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filtered.map(c => (
                <ConsultationCard
                  key={c._id}
                  consultation={c}
                  selected={selected?._id === c._id}
                  onSelect={() => setSelected(prev => prev?._id === c._id ? null : c)}
                  patientView={isPatient}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Panneau détail ── */}
      {selected && (
        <ConsultationDetail
          consultation={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
