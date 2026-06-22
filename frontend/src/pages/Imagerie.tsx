import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Avatar, Button, Card } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import {
  getExamTypes, getRequests, createRequest, updateRequestStatus,
  uploadExamImage, deleteExamImage, saveReport, cancelRequest,
  createExamType, updateExamType,
  type ImagingExamType, type ImagingRequest, type ImagingStatus,
  type ImagingUrgency, type ImagingCategory,
} from '../services/imaging';
import { adminGetAllPatients } from '../services/patients';
import { api } from '../services/api';
import type { Patient, Doctor }  from '../types';

// ── Constantes ────────────────────────────────────────────────────────────────

const CATEGORY_LABEL: Record<ImagingCategory, string> = {
  radiologie:     'Radiologie',
  scanner:        'Scanner (TDM)',
  irm:            'IRM',
  echographie:    'Échographie',
  mammographie:   'Mammographie',
  scintigraphie:  'Scintigraphie',
  autre:          'Autre',
};

const CATEGORY_ICON: Record<ImagingCategory, string> = {
  radiologie:     'camera',
  scanner:        'layers',
  irm:            'activity',
  echographie:    'radio',
  mammographie:   'heart',
  scintigraphie:  'zap',
  autre:          'more',
};

const CATEGORY_COLOR: Record<ImagingCategory, string> = {
  radiologie:    'primary',
  scanner:       'teal',
  irm:           'info',
  echographie:   'success',
  mammographie:  'warning',
  scintigraphie: 'neutral',
  autre:         'neutral',
};

const STATUS_LABEL: Record<ImagingStatus, string> = {
  'requested':   'Reçue',
  'scheduled':   'Planifiée',
  'in-progress': 'En cours',
  'completed':   'Terminée',
  'cancelled':   'Annulée',
};

const STATUS_TONE: Record<ImagingStatus, string> = {
  'requested':   'info',
  'scheduled':   'warning',
  'in-progress': 'primary',
  'completed':   'success',
  'cancelled':   'danger',
};

const URGENCY_LABEL: Record<ImagingUrgency, string> = {
  routine: 'Routine',
  urgent:  'Urgent',
  stat:    'STAT',
};

const URGENCY_TONE: Record<ImagingUrgency, string> = {
  routine: 'neutral',
  urgent:  'warning',
  stat:    'danger',
};

function fmtDate(d: string | Date): string {
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
function fmtDateTime(d: string | Date): string {
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color }: { label: string; value: number; icon: string; color: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '18px 22px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 16, flex: 1, minWidth: 150 }}>
      <div style={{ width: 44, height: 44, borderRadius: 12, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={20} color={color}/>
      </div>
      <div>
        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 3, fontWeight: 500 }}>{label}</div>
      </div>
    </div>
  );
}

// ── SearchableSelect ──────────────────────────────────────────────────────────

interface SelectOption { value: string; label: string; sub?: string }

function SearchableSelect({
  options, value, onChange, placeholder, disabled,
}: {
  options:     SelectOption[];
  value:       string;
  onChange:    (v: string) => void;
  placeholder: string;
  disabled?:   boolean;
}) {
  const [open, setOpen]     = useState(false);
  const [search, setSearch] = useState('');
  const [rect, setRect]     = useState<DOMRect | null>(null);
  const triggerRef          = useRef<HTMLButtonElement>(null);
  const dropRef             = useRef<HTMLDivElement>(null);
  const inputRef            = useRef<HTMLInputElement>(null);

  const selected = options.find(o => o.value === value);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return q
      ? options.filter(o => o.label.toLowerCase().includes(q) || (o.sub ?? '').toLowerCase().includes(q))
      : options;
  }, [options, search]);

  const handleOpen = () => {
    if (disabled) return;
    if (!open && triggerRef.current) setRect(triggerRef.current.getBoundingClientRect());
    setOpen(o => !o);
    setSearch('');
  };

  const handleSelect = (v: string) => { onChange(v); setOpen(false); setSearch(''); };

  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 10);
    const close = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (dropRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const dropTop = rect ? (rect.bottom + 4 > window.innerHeight - 220 ? rect.top - 4 - Math.min(filtered.length * 40 + 56, 260) : rect.bottom + 4) : 0;

  return (
    <div style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        disabled={disabled}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '10px 12px', borderRadius: 10, fontSize: 13.5, cursor: disabled ? 'not-allowed' : 'pointer',
          border: `1.5px solid ${open ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
          background: disabled ? 'var(--neutral-50)' : 'white',
          color: selected ? 'var(--neutral-900)' : 'var(--neutral-400)',
          boxShadow: open ? '0 0 0 3px var(--primary-100)' : 'none',
          transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? (
            <>
              <span style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{selected.label}</span>
              {selected.sub && <span style={{ color: 'var(--neutral-400)', fontWeight: 400 }}> — {selected.sub}</span>}
            </>
          ) : placeholder}
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)" style={{ flexShrink: 0, marginLeft: 6 }}/>
      </button>

      {open && rect && (
        <div
          ref={dropRef}
          style={{
            position: 'fixed', zIndex: 9999,
            top: dropTop, left: rect.left, width: rect.width,
            background: 'white', borderRadius: 12,
            border: '1.5px solid var(--primary-200)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 7 }}>
            <Icon name="search" size={13} color="var(--neutral-400)"/>
            <input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher…"
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'transparent' }}
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
                <Icon name="x" size={12} color="var(--neutral-400)"/>
              </button>
            )}
          </div>
          <div style={{ maxHeight: 220, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '12px 14px', fontSize: 13, color: 'var(--neutral-400)', textAlign: 'center' }}>Aucun résultat</div>
            ) : filtered.map(o => (
              <button
                key={o.value}
                type="button"
                onClick={() => handleSelect(o.value)}
                style={{
                  width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '9px 14px', border: 'none', background: o.value === value ? 'var(--primary-50)' : 'white',
                  textAlign: 'left', cursor: 'pointer', fontSize: 13,
                  borderBottom: '1px solid var(--neutral-50)',
                }}
                onMouseEnter={e => { if (o.value !== value) (e.currentTarget as HTMLButtonElement).style.background = 'var(--neutral-50)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = o.value === value ? 'var(--primary-50)' : 'white'; }}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span style={{ fontWeight: 600, color: 'var(--neutral-900)' }}>{o.label}</span>
                  {o.sub && <span style={{ color: 'var(--neutral-500)', fontSize: 12 }}> — {o.sub}</span>}
                </span>
                {o.value === value && <Icon name="check" size={13} color="var(--primary-600)" style={{ flexShrink: 0, marginLeft: 6 }}/>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Modale Nouvelle demande ───────────────────────────────────────────────────

function NewRequestModal({
  examTypes, patients, doctors, prefill,
  onClose, onCreated,
}: {
  examTypes: ImagingExamType[];
  patients:  Patient[];
  doctors:   Doctor[];
  prefill?:  { patientId: string; patientName: string; doctorId?: string; consultationId?: string };
  onClose:   () => void;
  onCreated: (r: ImagingRequest) => void;
}) {
  const [step, setStep]         = useState(1);
  const [patientId, setPatientId] = useState(prefill?.patientId ?? '');
  const [doctorId, setDoctorId]   = useState(prefill?.doctorId  ?? '');
  const [urgency, setUrgency]     = useState<ImagingUrgency>('routine');
  const [clinicalInfo, setClinicalInfo] = useState('');
  const [selectedIds, setSelectedIds]   = useState<string[]>([]);
  const [filterCat, setFilterCat] = useState('');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const filteredTypes = useMemo(
    () => examTypes.filter(t => t.isActive && (!filterCat || t.category === filterCat)),
    [examTypes, filterCat]
  );

  const toggleExam = (id: string) =>
    setSelectedIds(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

  const selectedTotal = useMemo(
    () => examTypes.filter(t => selectedIds.includes(t._id)).reduce((s, t) => s + t.price, 0),
    [examTypes, selectedIds]
  );

  const submit = async () => {
    setLoading(true); setError('');
    try {
      const r = await createRequest({
        patientId, doctorId, urgency, clinicalInfo: clinicalInfo || undefined,
        examTypeIds:     selectedIds,
        consultationId:  prefill?.consultationId,
      });
      onCreated(r);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 620, maxHeight: '90vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        {/* Header */}
        <div style={{ padding: '24px 28px 20px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Nouvelle demande d'imagerie</h2>
            <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={15}/>
            </button>
          </div>
          {/* Steps */}
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            {[1,2,3].map(s => (
              <div key={s} style={{ flex: 1, height: 4, borderRadius: 2, background: s <= step ? 'var(--primary-600)' : 'var(--neutral-200)', transition: 'background 0.3s' }}/>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 8 }}>
            {step === 1 ? 'Étape 1 — Patient & médecin' : step === 2 ? 'Étape 2 — Examens' : 'Étape 3 — Confirmation'}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
          {/* Étape 1 */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {prefill ? (
                <div style={{ padding: '14px 16px', background: 'var(--primary-50)', borderRadius: 10, border: '1px solid var(--primary-200)' }}>
                  <div style={{ fontSize: 12, color: 'var(--primary-600)', fontWeight: 600, marginBottom: 4 }}>Patient pré-sélectionné</div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{prefill.patientName}</div>
                </div>
              ) : (
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Patient *</label>
                  <SearchableSelect
                    value={patientId}
                    onChange={setPatientId}
                    placeholder="— Sélectionner un patient —"
                    options={patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: (p as unknown as { patientId?: string }).patientId }))}
                  />
                </div>
              )}

              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Médecin prescripteur *</label>
                <SearchableSelect
                  value={doctorId}
                  onChange={setDoctorId}
                  placeholder="— Sélectionner un médecin —"
                  options={doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }))}
                  disabled={!!prefill?.doctorId}
                />
              </div>

              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Urgence</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['routine','urgent','stat'] as ImagingUrgency[]).map(u => (
                    <button key={u} onClick={() => setUrgency(u)} style={{ flex: 1, padding: '9px 12px', borderRadius: 9, border: `1.5px solid ${urgency === u ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: urgency === u ? 'var(--primary-50)' : 'white', color: urgency === u ? 'var(--primary-700)' : 'var(--neutral-600)', fontWeight: urgency === u ? 700 : 500, fontSize: 13, cursor: 'pointer' }}>
                      {URGENCY_LABEL[u]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Renseignements cliniques</label>
                <textarea value={clinicalInfo} onChange={e => setClinicalInfo(e.target.value)} rows={3} placeholder="Motif de l'examen, orientation diagnostique…" style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13.5, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}/>
              </div>
            </div>
          )}

          {/* Étape 2 */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={() => setFilterCat('')} style={{ padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, border: `1.5px solid ${!filterCat ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: !filterCat ? 'var(--primary-50)' : 'white', color: !filterCat ? 'var(--primary-700)' : 'var(--neutral-600)', cursor: 'pointer' }}>
                  Tous
                </button>
                {(Object.keys(CATEGORY_LABEL) as ImagingCategory[]).map(c => (
                  <button key={c} onClick={() => setFilterCat(c)} style={{ padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, border: `1.5px solid ${filterCat === c ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: filterCat === c ? 'var(--primary-50)' : 'white', color: filterCat === c ? 'var(--primary-700)' : 'var(--neutral-600)', cursor: 'pointer' }}>
                    {CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>

              {filteredTypes.length === 0 && (
                <p style={{ color: 'var(--neutral-400)', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>Aucun examen disponible.</p>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {filteredTypes.map(t => {
                  const sel = selectedIds.includes(t._id);
                  return (
                    <button key={t._id} onClick={() => toggleExam(t._id)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 10, border: `1.5px solid ${sel ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: sel ? 'var(--primary-50)' : 'white', textAlign: 'left', cursor: 'pointer', transition: 'all 0.15s' }}>
                      <div style={{ width: 20, height: 20, borderRadius: 6, border: `2px solid ${sel ? 'var(--primary-500)' : 'var(--neutral-300)'}`, background: sel ? 'var(--primary-500)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        {sel && <Icon name="check" size={11} color="white"/>}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-900)' }}>{t.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 1 }}>
                          {CATEGORY_LABEL[t.category]}{t.bodyPart ? ` · ${t.bodyPart}` : ''} · {t.turnaroundHours}h
                        </div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-700)', whiteSpace: 'nowrap' }}>
                        {t.price.toLocaleString('fr-FR')} F
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedIds.length > 0 && (
                <div style={{ padding: '12px 16px', background: 'var(--primary-50)', borderRadius: 10, border: '1px solid var(--primary-200)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--primary-700)' }}>{selectedIds.length} examen{selectedIds.length > 1 ? 's' : ''} sélectionné{selectedIds.length > 1 ? 's' : ''}</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--primary-700)' }}>{selectedTotal.toLocaleString('fr-FR')} FCFA</span>
                </div>
              )}
            </div>
          )}

          {/* Étape 3 */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: '16px', background: 'var(--neutral-50)', borderRadius: 12, border: '1px solid var(--neutral-200)' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Récapitulatif</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, color: 'var(--neutral-600)' }}>Urgence</span>
                    <Badge tone={URGENCY_TONE[urgency] as never} size="sm">{URGENCY_LABEL[urgency]}</Badge>
                  </div>
                  {clinicalInfo && (
                    <div>
                      <span style={{ fontSize: 13, color: 'var(--neutral-600)' }}>Renseignements cliniques</span>
                      <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-800)' }}>{clinicalInfo}</p>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 8 }}>Examens prescrits</div>
                {examTypes.filter(t => selectedIds.includes(t._id)).map(t => (
                  <div key={t._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'white', borderRadius: 8, border: '1px solid var(--neutral-200)', marginBottom: 6 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{t.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{CATEGORY_LABEL[t.category]}{t.bodyPart ? ` · ${t.bodyPart}` : ''}</div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary-700)' }}>{t.price.toLocaleString('fr-FR')} F</div>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '10px 14px', background: 'var(--primary-50)', borderRadius: 8, border: '1px solid var(--primary-200)' }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--primary-700)' }}>Total : {selectedTotal.toLocaleString('fr-FR')} FCFA</span>
                </div>
              </div>

              {t => {
                const prep = examTypes.filter(et => selectedIds.includes(et._id) && et.preparation);
                return prep.length > 0 ? (
                  <div style={{ padding: '14px 16px', background: '#fffbeb', borderRadius: 10, border: '1px solid #fcd34d' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#b45309', marginBottom: 8 }}>⚠ PRÉPARATIONS REQUISES</div>
                    {prep.map(et => (
                      <div key={et._id} style={{ marginBottom: 6 }}>
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#92400e' }}>{et.name} : </span>
                        <span style={{ fontSize: 12, color: '#78350f' }}>{et.preparation}</span>
                      </div>
                    ))}
                  </div>
                ) : null;
              }}

              {error && <p style={{ color: 'var(--danger-600)', fontSize: 13 }}>{error}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '16px 28px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          {step > 1
            ? <Button variant="ghost" onClick={() => setStep(s => s - 1)}>Retour</Button>
            : <Button variant="ghost" onClick={onClose}>Annuler</Button>
          }
          {step < 3 ? (
            <Button variant="primary" onClick={() => setStep(s => s + 1)}
              disabled={step === 1 ? !patientId || !doctorId : selectedIds.length === 0}>
              Suivant
            </Button>
          ) : (
            <Button variant="primary" loading={loading} onClick={submit}>Créer la demande</Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modale Compte-rendu ───────────────────────────────────────────────────────

function ReportModal({
  requestId, examId, examName, existingReport,
  onClose, onSaved,
}: {
  requestId:       string;
  examId:          string;
  examName:        string;
  existingReport?: { text: string; impression?: string };
  onClose:         () => void;
  onSaved:         (r: ImagingRequest) => void;
}) {
  const [text, setText]             = useState(existingReport?.text ?? '');
  const [impression, setImpression] = useState(existingReport?.impression ?? '');
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const submit = async () => {
    setLoading(true); setError('');
    try {
      const r = await saveReport(requestId, examId, { text, impression: impression || undefined });
      onSaved(r);
      onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1001, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 580, maxHeight: '85vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '22px 26px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Compte-rendu — {examName}</h2>
            <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 32, height: 32, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={15}/>
            </button>
          </div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 26px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Résultats / Description *</label>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={6} placeholder="Description détaillée des images, résultats de l'examen…" style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13.5, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}/>
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Conclusion / Impression diagnostique</label>
            <textarea value={impression} onChange={e => setImpression(e.target.value)} rows={3} placeholder="Conclusion de l'examen, diagnostic proposé…" style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13.5, resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }}/>
          </div>
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 26px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} disabled={!text.trim()} onClick={submit}>Enregistrer</Button>
        </div>
      </div>
    </div>
  );
}

// ── Carte demande ─────────────────────────────────────────────────────────────

function RequestCard({
  request, onStatusChange, onUploadImage, onOpenReport, onCancel, role,
}: {
  request:        ImagingRequest;
  onStatusChange: (id: string, status: ImagingStatus) => void;
  onUploadImage:  (requestId: string, examId: string) => void;
  onOpenReport:   (requestId: string, examId: string, examName: string, existing?: { text: string; impression?: string }) => void;
  onCancel:       (id: string) => void;
  role:           string;
}) {
  const [expanded, setExpanded] = useState(false);
  const pat     = request.patient;
  const doc     = request.doctor;
  const patName = pat?.user ? `${pat.user.firstName} ${pat.user.lastName}` : 'Patient inconnu';
  const drName  = doc?.user ? `Dr. ${doc.user.firstName} ${doc.user.lastName}` : 'Médecin inconnu';

  const canManage = role === 'admin' || role === 'staff';

  const nextStatus: Record<ImagingStatus, ImagingStatus | null> = {
    'requested':   'scheduled',
    'scheduled':   'in-progress',
    'in-progress': 'completed',
    'completed':   null,
    'cancelled':   null,
  };

  const nextLabel: Record<ImagingStatus, string> = {
    'requested':   'Planifier',
    'scheduled':   'Démarrer',
    'in-progress': 'Terminer',
    'completed':   '',
    'cancelled':   '',
  };

  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden', marginBottom: 10 }}>
      {/* Header carte */}
      <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
        <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="camera" size={20} color="var(--primary-600)"/>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--primary-700)' }}>{request.requestNumber}</span>
            <Badge tone={STATUS_TONE[request.status] as never} size="sm">{STATUS_LABEL[request.status]}</Badge>
            <Badge tone={URGENCY_TONE[request.urgency] as never} size="sm">{URGENCY_LABEL[request.urgency]}</Badge>
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>{patName}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{drName}</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>{fmtDate(request.createdAt)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span style={{ fontSize: 12, background: 'var(--neutral-100)', color: 'var(--neutral-600)', borderRadius: 6, padding: '3px 8px', fontWeight: 600 }}>
            {request.exams.length} examen{request.exams.length > 1 ? 's' : ''}
          </span>
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="var(--neutral-400)"/>
        </div>
      </button>

      {/* Corps expandable */}
      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-100)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Info clinique */}
          {request.clinicalInfo && (
            <div style={{ padding: '10px 14px', background: 'var(--neutral-50)', borderRadius: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Renseignements cliniques</span>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--neutral-700)' }}>{request.clinicalInfo}</p>
            </div>
          )}

          {/* Examens */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {request.exams.map(exam => {
              const et = exam.examType;
              return (
                <div key={exam._id} style={{ border: '1px solid var(--neutral-200)', borderRadius: 10, overflow: 'hidden' }}>
                  {/* En-tête examen */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', background: 'var(--neutral-50)' }}>
                    <div style={{ width: 34, height: 34, borderRadius: 8, background: 'white', border: '1px solid var(--neutral-200)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name={CATEGORY_ICON[et.category]} size={16} color="var(--primary-600)"/>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>{et.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{CATEGORY_LABEL[et.category]}{et.bodyPart ? ` · ${et.bodyPart}` : ''}</div>
                    </div>
                    <Badge tone={exam.status === 'completed' ? 'success' : 'warning'} size="sm">
                      {exam.status === 'completed' ? 'Terminé' : 'En attente'}
                    </Badge>
                  </div>

                  {/* Images */}
                  {exam.images.length > 0 && (
                    <div style={{ padding: '10px 14px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {exam.images.map((img, idx) => (
                        <div key={idx} style={{ position: 'relative' }}>
                          <a href={img.url} target="_blank" rel="noopener noreferrer">
                            <div style={{ width: 80, height: 80, borderRadius: 8, background: 'var(--neutral-200)', border: '1px solid var(--neutral-300)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <img src={img.url} alt={img.filename} style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}/>
                            </div>
                          </a>
                          {canManage && request.status !== 'completed' && request.status !== 'cancelled' && (
                            <button
                              onClick={() => deleteExamImage(request._id, exam._id, idx).then(() => window.location.reload())}
                              style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: '50%', background: 'var(--danger-500)', border: '2px solid white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Icon name="x" size={9} color="white"/>
                            </button>
                          )}
                        </div>
                      ))}
                      {canManage && request.status !== 'completed' && request.status !== 'cancelled' && (
                        <button onClick={() => onUploadImage(request._id, exam._id)} style={{ width: 80, height: 80, borderRadius: 8, background: 'var(--primary-50)', border: '1.5px dashed var(--primary-300)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: 'var(--primary-600)' }}>
                          <Icon name="plus" size={16} color="var(--primary-600)"/>
                          <span style={{ fontSize: 10, fontWeight: 600 }}>Ajouter</span>
                        </button>
                      )}
                    </div>
                  )}
                  {exam.images.length === 0 && canManage && request.status !== 'cancelled' && (
                    <div style={{ padding: '8px 14px' }}>
                      <button onClick={() => onUploadImage(request._id, exam._id)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--primary-50)', border: '1.5px dashed var(--primary-300)', cursor: 'pointer', color: 'var(--primary-700)', fontSize: 12, fontWeight: 600 }}>
                        <Icon name="upload" size={13} color="var(--primary-600)"/>
                        Importer des images
                      </button>
                    </div>
                  )}

                  {/* Compte-rendu */}
                  {exam.report ? (
                    <div style={{ padding: '10px 14px', borderTop: '1px solid var(--neutral-200)' }}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--teal-700)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Icon name="file-text" size={12} color="var(--teal-600)"/> Compte-rendu
                      </div>
                      <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--neutral-700)', lineHeight: 1.6 }}>{exam.report.text}</p>
                      {exam.report.impression && (
                        <div style={{ padding: '8px 12px', background: 'var(--teal-50)', borderRadius: 8, border: '1px solid var(--teal-200)' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--teal-700)' }}>Conclusion : </span>
                          <span style={{ fontSize: 12, color: 'var(--teal-800)' }}>{exam.report.impression}</span>
                        </div>
                      )}
                      {canManage && request.status !== 'cancelled' && (
                        <button onClick={() => onOpenReport(request._id, exam._id, et.name, exam.report ? { text: exam.report.text, impression: exam.report.impression } : undefined)}
                          style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 6, background: 'var(--neutral-100)', border: 'none', cursor: 'pointer', fontSize: 11.5, fontWeight: 600, color: 'var(--neutral-600)' }}>
                          <Icon name="edit" size={11}/> Modifier
                        </button>
                      )}
                    </div>
                  ) : (
                    canManage && request.status !== 'cancelled' && (
                      <div style={{ padding: '8px 14px' }}>
                        <button onClick={() => onOpenReport(request._id, exam._id, et.name)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--teal-50)', border: '1.5px solid var(--teal-200)', cursor: 'pointer', color: 'var(--teal-700)', fontSize: 12, fontWeight: 600 }}>
                          <Icon name="file-text" size={13} color="var(--teal-600)"/>
                          Saisir compte-rendu
                        </button>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {/* Actions */}
          {canManage && request.status !== 'cancelled' && request.status !== 'completed' && (
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 4 }}>
              <button onClick={() => onCancel(request._id)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 8, background: 'var(--danger-50)', border: '1px solid var(--danger-200)', color: 'var(--danger-700)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                <Icon name="x" size={12}/> Annuler
              </button>
              {nextStatus[request.status] && (
                <button onClick={() => onStatusChange(request._id, nextStatus[request.status]!)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 8, background: 'var(--primary-600)', border: 'none', color: 'white', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                  <Icon name="arrow-right" size={12} color="white"/> {nextLabel[request.status]}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Imagerie() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Cross-module state
  const prescribeFor = (location.state as { prescribeFor?: { patientId: string; patientName: string; doctorId?: string; consultationId?: string } } | null)?.prescribeFor;
  const [showNewRequest, setShowNewRequest] = useState(!!prescribeFor);

  useEffect(() => {
    if (prescribeFor) {
      window.history.replaceState({}, '', location.pathname);
    }
  }, [prescribeFor, location.pathname]);

  const [tab, setTab]               = useState<'requests' | 'catalogue'>('requests');
  const [requests, setRequests]     = useState<ImagingRequest[]>([]);
  const [examTypes, setExamTypes]   = useState<ImagingExamType[]>([]);
  const [patients, setPatients]     = useState<Patient[]>([]);
  const [doctors, setDoctors]       = useState<Doctor[]>([]);
  const [loading, setLoading]       = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterUrgency, setFilterUrgency] = useState('');
  const [search, setSearch]         = useState('');

  // Upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<{ requestId: string; examId: string } | null>(null);

  // Report modal
  const [reportModal, setReportModal] = useState<{ requestId: string; examId: string; examName: string; existing?: { text: string; impression?: string } } | null>(null);

  const isAdmin = user?.role === 'admin';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rData, etData] = await Promise.all([getRequests(), getExamTypes({ includeInactive: true })]);
      setRequests(rData.requests);
      setExamTypes(etData);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    api.get<{ doctors: Doctor[] }>('/doctors').then(r => setDoctors(r.data.doctors ?? [])).catch(() => {});
    if (isAdmin) {
      adminGetAllPatients().then(data => setPatients(data.patients ?? [])).catch(() => {});
    }
  }, [load, isAdmin]);

  const filtered = useMemo(() => {
    let list = requests;
    if (filterStatus) list = list.filter(r => r.status === filterStatus);
    if (filterUrgency) list = list.filter(r => r.urgency === filterUrgency);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(r =>
        r.requestNumber.toLowerCase().includes(q) ||
        `${r.patient?.user?.firstName} ${r.patient?.user?.lastName}`.toLowerCase().includes(q) ||
        `${r.doctor?.user?.firstName} ${r.doctor?.user?.lastName}`.toLowerCase().includes(q)
      );
    }
    return list;
  }, [requests, filterStatus, filterUrgency, search]);

  const stats = useMemo(() => ({
    total:      requests.length,
    requested:  requests.filter(r => r.status === 'requested').length,
    inProgress: requests.filter(r => r.status === 'in-progress' || r.status === 'scheduled').length,
    completed:  requests.filter(r => r.status === 'completed').length,
  }), [requests]);

  const handleStatusChange = async (id: string, status: ImagingStatus) => {
    const updated = await updateRequestStatus(id, status);
    setRequests(prev => prev.map(r => r._id === id ? updated : r));
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Annuler cette demande ?')) return;
    await cancelRequest(id);
    setRequests(prev => prev.map(r => r._id === id ? { ...r, status: 'cancelled' } : r));
  };

  const handleOpenUpload = (requestId: string, examId: string) => {
    setUploadTarget({ requestId, examId });
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadTarget) return;
    const updated = await uploadExamImage(uploadTarget.requestId, uploadTarget.examId, file);
    setRequests(prev => prev.map(r => r._id === uploadTarget.requestId ? updated : r));
    setUploadTarget(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Topbar */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Imagerie médicale</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Radiologie, scanner, IRM, échographie</p>
        </div>
        {(isAdmin || user?.role === 'doctor' || user?.role === 'staff') && (
          <Button variant="primary" icon="plus" onClick={() => setShowNewRequest(true)}>Nouvelle demande</Button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', gap: 0, flexShrink: 0 }}>
        {(['requests', 'catalogue'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: '13px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
            fontSize: 14, fontWeight: tab === t ? 700 : 500,
            color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)',
            borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent',
            transition: 'all 0.15s',
          }}>
            {t === 'requests' ? `Demandes (${requests.length})` : `Catalogue (${examTypes.filter(e => e.isActive).length})`}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '24px 28px' }}>
        {tab === 'requests' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Stats */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <StatCard label="Total"       value={stats.total}      icon="camera"      color="var(--primary-600)"/>
              <StatCard label="À traiter"   value={stats.requested}  icon="inbox"       color="var(--info-600)"/>
              <StatCard label="En cours"    value={stats.inProgress} icon="loader"      color="var(--warning-600)"/>
              <StatCard label="Terminées"   value={stats.completed}  icon="check-circle"color="var(--success-600)"/>
            </div>

            {/* Filtres */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}/>
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Chercher par N°, patient, médecin…" style={{ width: '100%', padding: '9px 12px 9px 36px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' }}/>
              </div>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
                <option value="">Tous les statuts</option>
                {(Object.keys(STATUS_LABEL) as ImagingStatus[]).map(s => (
                  <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                ))}
              </select>
              <select value={filterUrgency} onChange={e => setFilterUrgency(e.target.value)} style={{ padding: '9px 12px', borderRadius: 10, border: '1.5px solid var(--neutral-200)', fontSize: 13, background: 'white' }}>
                <option value="">Toutes urgences</option>
                {(['routine','urgent','stat'] as ImagingUrgency[]).map(u => (
                  <option key={u} value={u}>{URGENCY_LABEL[u]}</option>
                ))}
              </select>
            </div>

            {loading ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)', fontSize: 14 }}>
                <Icon name="camera" size={36} color="var(--neutral-200)"/>
                <p style={{ margin: '12px 0 0' }}>Aucune demande trouvée</p>
              </div>
            ) : (
              <div>
                {filtered.map(r => (
                  <RequestCard
                    key={r._id} request={r} role={user?.role ?? ''}
                    onStatusChange={handleStatusChange}
                    onUploadImage={handleOpenUpload}
                    onOpenReport={(rid, eid, name, existing) => setReportModal({ requestId: rid, examId: eid, examName: name, existing })}
                    onCancel={handleCancel}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'catalogue' && (
          <CatalogueTab examTypes={examTypes} isAdmin={isAdmin} onRefresh={load}/>
        )}
      </div>

      {/* Input file caché */}
      <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} style={{ display: 'none' }}/>

      {/* Modales */}
      {showNewRequest && (
        <NewRequestModal
          examTypes={examTypes.filter(t => t.isActive)}
          patients={patients}
          doctors={doctors}
          prefill={prescribeFor}
          onClose={() => setShowNewRequest(false)}
          onCreated={r => setRequests(prev => [r, ...prev])}
        />
      )}

      {reportModal && (
        <ReportModal
          requestId={reportModal.requestId}
          examId={reportModal.examId}
          examName={reportModal.examName}
          existingReport={reportModal.existing}
          onClose={() => setReportModal(null)}
          onSaved={r => {
            setRequests(prev => prev.map(req => req._id === r._id ? r : req));
          }}
        />
      )}
    </div>
  );
}

// ── Onglet Catalogue ──────────────────────────────────────────────────────────

function CatalogueTab({
  examTypes, isAdmin, onRefresh,
}: { examTypes: ImagingExamType[]; isAdmin: boolean; onRefresh: () => void }) {
  const [editModal, setEditModal] = useState<ImagingExamType | null>(null);
  const [createModal, setCreateModal] = useState(false);

  const grouped = useMemo(() => {
    const map: Record<string, ImagingExamType[]> = {};
    examTypes.forEach(t => {
      if (!map[t.category]) map[t.category] = [];
      map[t.category].push(t);
    });
    return map;
  }, [examTypes]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {isAdmin && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" icon="plus" size="sm" onClick={() => setCreateModal(true)}>Ajouter un examen</Button>
        </div>
      )}

      {(Object.keys(CATEGORY_LABEL) as ImagingCategory[]).map(cat => {
        const list = grouped[cat] ?? [];
        if (list.length === 0) return null;
        return (
          <Card key={cat} padding={20}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--primary-50)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={CATEGORY_ICON[cat]} size={16} color="var(--primary-600)"/>
              </div>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{CATEGORY_LABEL[cat]}</h3>
              <span style={{ fontSize: 12, color: 'var(--neutral-400)', marginLeft: 'auto' }}>{list.filter(t => t.isActive).length} actif{list.filter(t => t.isActive).length > 1 ? 's' : ''}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
              {list.map(t => (
                <div key={t._id} style={{ padding: '12px 14px', background: t.isActive ? 'white' : 'var(--neutral-50)', borderRadius: 10, border: `1px solid ${t.isActive ? 'var(--neutral-200)' : 'var(--neutral-100)'}`, opacity: t.isActive ? 1 : 0.55 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>{t.name}</div>
                      <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--neutral-400)', marginBottom: 4 }}>{t.code}</div>
                      {t.bodyPart && <div style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{t.bodyPart}</div>}
                      {t.preparation && <div style={{ fontSize: 11, color: 'var(--warning-700)', marginTop: 4, background: 'var(--warning-50)', padding: '2px 6px', borderRadius: 4 }}>⚠ Préparation requise</div>}
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--primary-700)' }}>{t.price.toLocaleString('fr-FR')}</div>
                      <div style={{ fontSize: 10, color: 'var(--neutral-400)' }}>FCFA · {t.turnaroundHours}h</div>
                    </div>
                  </div>
                  {isAdmin && (
                    <button onClick={() => setEditModal(t)} style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 6, background: 'var(--neutral-100)', border: 'none', cursor: 'pointer', fontSize: 11.5, fontWeight: 600, color: 'var(--neutral-600)' }}>
                      <Icon name="edit" size={11}/> Modifier
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        );
      })}

      {(createModal || editModal) && (
        <ExamTypeModal
          examType={editModal ?? undefined}
          onClose={() => { setCreateModal(false); setEditModal(null); }}
          onSaved={() => { setCreateModal(false); setEditModal(null); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ── Modale ExamType (créer/modifier) ─────────────────────────────────────────

function ExamTypeModal({
  examType, onClose, onSaved,
}: { examType?: ImagingExamType; onClose: () => void; onSaved: () => void }) {
  const [name, setName]           = useState(examType?.name ?? '');
  const [code, setCode]           = useState(examType?.code ?? '');
  const [category, setCategory]   = useState<ImagingCategory>(examType?.category ?? 'radiologie');
  const [bodyPart, setBodyPart]   = useState(examType?.bodyPart ?? '');
  const [price, setPrice]         = useState(String(examType?.price ?? ''));
  const [hours, setHours]         = useState(String(examType?.turnaroundHours ?? 24));
  const [prep, setPrep]           = useState(examType?.preparation ?? '');
  const [desc, setDesc]           = useState(examType?.description ?? '');
  const [active, setActive]       = useState(examType?.isActive ?? true);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const submit = async () => {
    setLoading(true); setError('');
    try {
      const body = { name, code, category, bodyPart: bodyPart || undefined, price: Number(price), turnaroundHours: Number(hours), preparation: prep || undefined, description: desc || undefined, isActive: active };
      if (examType) await updateExamType(examType._id, body);
      else          await createExamType(body);
      onSaved();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  const inputStyle = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const };
  const labelStyle = { fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1002, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 520, maxHeight: '88vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{examType ? 'Modifier' : 'Nouvel'} examen d'imagerie</h3>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div><label style={labelStyle}>Nom *</label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Radiographie thoracique"/></div>
            <div><label style={labelStyle}>Code *</label><input value={code} onChange={e => setCode(e.target.value.toUpperCase())} style={inputStyle} placeholder="RX-THORAX"/></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Catégorie *</label>
              <select value={category} onChange={e => setCategory(e.target.value as ImagingCategory)} style={{ ...inputStyle, background: 'white' }}>
                {(Object.keys(CATEGORY_LABEL) as ImagingCategory[]).map(c => (
                  <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                ))}
              </select>
            </div>
            <div><label style={labelStyle}>Zone anatomique</label><input value={bodyPart} onChange={e => setBodyPart(e.target.value)} style={inputStyle} placeholder="Thorax, Abdomen…"/></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div><label style={labelStyle}>Prix (FCFA) *</label><input type="number" value={price} onChange={e => setPrice(e.target.value)} style={inputStyle} min={0}/></div>
            <div><label style={labelStyle}>Délai (heures) *</label><input type="number" value={hours} onChange={e => setHours(e.target.value)} style={inputStyle} min={1}/></div>
          </div>
          <div><label style={labelStyle}>Préparation requise</label><input value={prep} onChange={e => setPrep(e.target.value)} style={inputStyle} placeholder="À jeun 4h, allergie à signaler…"/></div>
          <div><label style={labelStyle}>Description</label><textarea value={desc} onChange={e => setDesc(e.target.value)} rows={2} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} placeholder="Description optionnelle…"/></div>
          {examType && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} style={{ width: 16, height: 16 }}/>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>Examen actif</span>
            </label>
          )}
          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13 }}>{error}</p>}
        </div>
        <div style={{ padding: '12px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} disabled={!name || !code || !price} onClick={submit}>
            {examType ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </div>
    </div>
  );
}
