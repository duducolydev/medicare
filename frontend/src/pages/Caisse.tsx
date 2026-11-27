import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../components/ui/Button';
import Badge  from '../components/ui/Badge';
import Icon   from '../components/ui/Icon';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getPayments, getPaymentStats, getOutstanding, createPayment, refundPayment,
  getCurrentSession, getSessions, getSession, openCashSession, addCashMovement,
  closeCashSession, downloadReceipt, downloadSessionReport,
  METHOD_LABEL, METHOD_ICON, METHOD_COLOR, COUNTER_METHODS, METHODS_WITH_REFERENCE,
  PAYMENT_STATUS_LABEL,
  type Payment, type PaymentMethod, type PaymentStats, type CashSession,
  type OutstandingReport, type OutstandingInvoice,
} from '../services/payments';
import { adminGetAllPatients } from '../services/patients';
import type { Patient } from '../types';
import { exportCSV, csvFilename } from '../utils/csv';
import { confirmAction } from '../lib/confirm';

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtInt = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0));

function fmtShort(n: number, cur: string): string {
  const v = Math.abs(Math.round(n ?? 0));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} M ${cur}`;
  if (v >= 10_000)    return `${Math.round(v / 1_000)} k ${cur}`;
  return `${fmtInt(v)} ${cur}`;
}

const STATUS_TONE: Record<string, 'neutral' | 'success' | 'danger'> = {
  completed: 'success', refunded: 'danger', cancelled: 'neutral',
};

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)',
  letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};

type TabId = 'encaissements' | 'caisse' | 'impayes' | 'sessions';

// ── Carte statistique ─────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: {
  label: string; value: string; icon: string; color: string; sub?: string;
}) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 170 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={icon} size={18} color={color}/>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--neutral-900)', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: 10.5, color, marginTop: 1, fontWeight: 700 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── Sélecteur avec recherche ──────────────────────────────────────────────────

interface Opt { value: string; label: string; sub?: string }

function PickSelect({ options, value, onChange, placeholder }: {
  options: Opt[]; value: string; onChange: (v: string) => void; placeholder?: string;
}) {
  const [open, setOpen]     = useState(false);
  const [search, setSearch] = useState('');
  const ref      = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = options.find(o => o.value === value);
  const filtered = search
    ? options.filter(o => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(search.toLowerCase()))
    : options;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    setTimeout(() => inputRef.current?.focus(), 10);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ ...inputSt, textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: selected ? 'var(--neutral-900)' : 'var(--neutral-400)' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? selected.label : (placeholder ?? '— Sélectionner —')}
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} color="var(--neutral-400)"/>
      </button>
      {open && (
        <div style={{ position: 'absolute', zIndex: 60, top: '100%', left: 0, right: 0, marginTop: 4, background: 'white', border: '1.5px solid var(--primary-200)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', maxHeight: 260, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: 8 }}>
            <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
              style={{ ...inputSt, padding: '6px 10px', fontSize: 12.5 }}/>
          </div>
          <div style={{ overflowY: 'auto' }}>
            {filtered.length === 0
              ? <div style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun résultat</div>
              : filtered.slice(0, 80).map(o => (
                <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false); }}
                  style={{ width: '100%', textAlign: 'left', padding: '9px 14px', border: 'none', background: o.value === value ? 'var(--primary-50)' : 'transparent', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: o.value === value ? 'var(--primary-700)' : 'var(--neutral-800)' }}>{o.label}</span>
                  {o.sub && <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{o.sub}</span>}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Modale d'encaissement ─────────────────────────────────────────────────────

function PaymentModal({ outstanding, patients, preselect, sessionOpen, onClose, onDone }: {
  outstanding: OutstandingInvoice[];
  patients:    Patient[];
  preselect?:  OutstandingInvoice | null;
  sessionOpen: boolean;
  onClose:     () => void;
  onDone:      (p: Payment) => void;
}) {
  const cur = useCurrencySymbol();
  const [mode,      setMode]      = useState<'invoice' | 'advance'>(preselect ? 'invoice' : 'invoice');
  const [invoiceId, setInvoiceId] = useState(preselect?._id ?? '');
  const [patientId, setPatientId] = useState('');
  const [method,    setMethod]    = useState<PaymentMethod>('cash');
  const [amount,    setAmount]    = useState<string>(preselect ? String(preselect.balance) : '');
  const [reference, setReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [notes,     setNotes]     = useState('');
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');

  const invoice = outstanding.find(o => o._id === invoiceId) ?? null;
  const balance = invoice?.balance ?? 0;
  const value   = Number(amount) || 0;

  // Changer de facture réaligne le montant sur le solde : c'est le cas courant
  useEffect(() => {
    if (invoice) setAmount(String(invoice.balance));
  }, [invoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsRef   = METHODS_WITH_REFERENCE.includes(method);
  const cashNoTill = method === 'cash' && !sessionOpen;

  const invalid =
    saving || value <= 0 || cashNoTill
    || (mode === 'invoice' ? (!invoiceId || value > balance) : !patientId);

  const submit = async () => {
    setSaving(true); setError('');
    try {
      const { payment } = await createPayment({
        invoiceId: mode === 'invoice' ? invoiceId : undefined,
        patientId: mode === 'advance' ? patientId : undefined,
        amount:    value,
        method,
        reference: reference.trim() || undefined,
        payerName: payerName.trim() || undefined,
        notes:     notes.trim() || undefined,
      });
      onDone(payment);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Encaissement impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 520, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>Nouvel encaissement</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>
          Un reçu numéroté est émis et la facture mise à jour.
        </div>

        {/* Objet du règlement */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
          {([['invoice', 'Sur facture'], ['advance', 'Avance patient']] as const).map(([m, l]) => (
            <button key={m} onClick={() => setMode(m)}
              style={{ flex: 1, padding: '8px 12px', borderRadius: 9, border: `1.5px solid ${mode === m ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: mode === m ? 'var(--primary-50)' : 'white', color: mode === m ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: mode === m ? 700 : 500, cursor: 'pointer' }}>
              {l}
            </button>
          ))}
        </div>

        {mode === 'invoice' ? (
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>FACTURE À RÉGLER</label>
            <PickSelect
              value={invoiceId}
              onChange={setInvoiceId}
              placeholder="— Choisir une facture impayée —"
              options={outstanding.map(o => ({
                value: o._id,
                label: `${o.invoiceNumber} — ${o.patientName}`,
                sub:   `Solde ${fmtInt(o.balance)} ${cur} sur ${fmtInt(o.totalAmount)} ${cur}`,
              }))}
            />
            {invoice && (
              <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Badge tone="neutral" size="sm">Total {fmtInt(invoice.totalAmount)} {cur}</Badge>
                {invoice.amountPaid > 0 && <Badge tone="success" size="sm">Déjà réglé {fmtInt(invoice.amountPaid)} {cur}</Badge>}
                <Badge tone="warning" size="sm">Reste {fmtInt(invoice.balance)} {cur}</Badge>
              </div>
            )}
          </div>
        ) : (
          <div style={{ marginBottom: 14 }}>
            <label style={labelSt}>PATIENT</label>
            <PickSelect
              value={patientId}
              onChange={setPatientId}
              placeholder="— Choisir un patient —"
              options={patients.map(p => ({
                value: (p as any)._id,
                label: `${(p as any).user?.firstName ?? ''} ${(p as any).user?.lastName ?? ''}`.trim(),
                sub:   (p as any).patientId,
              }))}
            />
            <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--neutral-500)' }}>
              L'avance sera encaissée sans facture : elle apparaîtra en recette et sur le reçu du patient.
            </div>
          </div>
        )}

        {/* Moyen de paiement */}
        <label style={labelSt}>MOYEN DE PAIEMENT</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {COUNTER_METHODS.map(m => (
            <button key={m} onClick={() => setMethod(m)}
              style={{ padding: '7px 12px', borderRadius: 20, border: `1.5px solid ${method === m ? METHOD_COLOR[m] : 'var(--neutral-200)'}`, background: method === m ? `${METHOD_COLOR[m]}14` : 'white', color: method === m ? METHOD_COLOR[m] : 'var(--neutral-600)', fontSize: 12.5, fontWeight: method === m ? 700 : 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Icon name={METHOD_ICON[m]} size={13} color="currentColor"/>
              {METHOD_LABEL[m]}
            </button>
          ))}
        </div>

        {cashNoTill && (
          <div style={{ marginBottom: 14, fontSize: 12, color: 'var(--warning-700)', background: 'var(--warning-50)', padding: '9px 12px', borderRadius: 8 }}>
            Aucune caisse ouverte : ouvrez votre caisse (onglet « Caisse du jour ») avant d'encaisser des espèces.
          </div>
        )}

        {/* Montant + référence */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>MONTANT ({cur})</label>
            <input type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} style={inputSt} placeholder="0"/>
            {mode === 'invoice' && invoice && value > 0 && value < balance && (
              <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--warning-700)', fontWeight: 600 }}>
                Règlement partiel — reste {fmtInt(balance - value)} {cur}
              </div>
            )}
            {mode === 'invoice' && invoice && value > balance && (
              <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--danger-600)', fontWeight: 600 }}>
                Dépasse le solde restant dû.
              </div>
            )}
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>RÉFÉRENCE {needsRef ? '' : '(optionnel)'}</label>
            <input value={reference} onChange={e => setReference(e.target.value)} style={inputSt}
              placeholder={method === 'check' ? 'N° de chèque' : method === 'insurance' ? 'N° de prise en charge' : 'N° de transaction'}/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>PAYEUR (SI AUTRE QUE LE PATIENT)</label>
            <input value={payerName} onChange={e => setPayerName(e.target.value)} style={inputSt} placeholder="Nom du payeur"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>NOTE (OPTIONNEL)</label>
            <input value={notes} onChange={e => setNotes(e.target.value)} style={inputSt} placeholder="Observation"/>
          </div>
        </div>

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" icon="check" loading={saving} disabled={invalid} onClick={submit}>
            Encaisser {value > 0 ? `${fmtInt(value)} ${cur}` : ''}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale de remboursement ───────────────────────────────────────────────────

function RefundModal({ payment, onClose, onDone }: {
  payment: Payment; onClose: () => void; onDone: (p: Payment) => void;
}) {
  const cur = useCurrencySymbol();
  const max = payment.amount - (payment.refundedAmount ?? 0);
  const [amount, setAmount] = useState(String(max));
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');
  const value = Number(amount) || 0;

  const submit = async () => {
    setSaving(true); setError('');
    try {
      const { payment: updated } = await refundPayment(payment._id, { amount: value, reason });
      onDone(updated);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Remboursement impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 420, padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>Rembourser un reçu</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>
          {payment.receiptNumber} — {fmtInt(payment.amount)} {cur} · {METHOD_LABEL[payment.method]}
        </div>

        <label style={labelSt}>MONTANT À REMBOURSER ({cur})</label>
        <input type="number" min={1} max={max} value={amount} onChange={e => setAmount(e.target.value)} style={inputSt}/>
        <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--neutral-500)' }}>
          Maximum {fmtInt(max)} {cur}. Un remboursement partiel conserve le reçu pour la part gardée.
        </div>

        <div style={{ marginTop: 14 }}>
          <label style={labelSt}>MOTIF</label>
          <input value={reason} onChange={e => setReason(e.target.value)} style={inputSt} placeholder="Erreur de saisie, acte non réalisé…"/>
        </div>

        {error && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="danger" size="md" icon="arrow-left" loading={saving}
            disabled={saving || value <= 0 || value > max || !reason.trim()} onClick={submit}>
            Rembourser
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale de clôture de caisse ───────────────────────────────────────────────

function CloseSessionModal({ session, onClose, onDone }: {
  session: CashSession; onClose: () => void; onDone: (s: CashSession) => void;
}) {
  const cur = useCurrencySymbol();
  const [counted, setCounted] = useState('');
  const [notes,   setNotes]   = useState('');
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  const value    = counted === '' ? null : Number(counted);
  const variance = value === null ? null : value - session.expectedCash;

  const submit = async () => {
    setSaving(true); setError('');
    try {
      const { session: closed } = await closeCashSession(session._id, { countedCash: value ?? 0, notes: notes.trim() || undefined });
      onDone(closed);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Clôture impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 440, padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>Clôturer la caisse</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>{session.sessionNumber}</div>

        <div style={{ background: 'var(--neutral-50)', borderRadius: 12, padding: 16, marginBottom: 16 }}>
          {[
            ['Fond de caisse',       session.openingFloat],
            ['Encaissements espèces', session.cashCollected],
            ['Appoints / sorties',    session.movementsBalance],
          ].map(([l, v]) => (
            <div key={l as string} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--neutral-600)', marginBottom: 6 }}>
              <span>{l}</span><span style={{ fontWeight: 600, color: 'var(--neutral-800)' }}>{fmtInt(v as number)} {cur}</span>
            </div>
          ))}
          <div style={{ borderTop: '1px solid var(--neutral-200)', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span style={{ fontWeight: 700 }}>Montant théorique</span>
            <span style={{ fontWeight: 800, color: 'var(--primary-700)' }}>{fmtInt(session.expectedCash)} {cur}</span>
          </div>
        </div>

        <label style={labelSt}>MONTANT COMPTÉ DANS LE TIROIR ({cur})</label>
        <input type="number" min={0} value={counted} onChange={e => setCounted(e.target.value)} style={inputSt} placeholder="0" autoFocus/>

        {variance !== null && (
          <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 9, fontSize: 12.5, fontWeight: 700,
            background: variance === 0 ? 'var(--success-50)' : variance < 0 ? 'var(--danger-50)' : 'var(--warning-50)',
            color: variance === 0 ? 'var(--success-700)' : variance < 0 ? 'var(--danger-700)' : 'var(--warning-700)' }}>
            {variance === 0
              ? 'Caisse juste — aucun écart.'
              : `${variance < 0 ? 'Manquant' : 'Excédent'} de ${fmtInt(Math.abs(variance))} ${cur}`}
          </div>
        )}

        <div style={{ marginTop: 14 }}>
          <label style={labelSt}>OBSERVATIONS (OPTIONNEL)</label>
          <input value={notes} onChange={e => setNotes(e.target.value)} style={inputSt} placeholder="Explication de l'écart, incident…"/>
        </div>

        {error && <div style={{ marginTop: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" icon="check" loading={saving} disabled={saving || value === null || value < 0} onClick={submit}>
            Clôturer
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Caisse() {
  const { canCreate, canEdit } = usePermissions();
  const cur       = useCurrencySymbol();
  const { fmtDate, fmtTime, fmtDateTime } = useDateFormatter();
  const [params, setParams] = useSearchParams();

  const [tab, setTab] = useState<TabId>('encaissements');

  const [payments,    setPayments]    = useState<Payment[]>([]);
  const [total,       setTotal]       = useState(0);
  const [page,        setPage]        = useState(1);
  const [totalPages,  setTotalPages]  = useState(1);
  const [stats,       setStats]       = useState<PaymentStats | null>(null);
  const [session,     setSession]     = useState<CashSession | null>(null);
  const [sessionPayments, setSessionPayments] = useState<Payment[]>([]);
  const [sessions,    setSessions]    = useState<CashSession[]>([]);
  const [outstanding, setOutstanding] = useState<OutstandingReport | null>(null);
  const [patients,    setPatients]    = useState<Patient[]>([]);
  const [loading,     setLoading]     = useState(true);

  // Filtres de la liste des encaissements
  const [search,       setSearch]       = useState('');
  const [filterMethod, setFilterMethod] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');

  // Modales
  const [payModal,    setPayModal]    = useState(false);
  const [preselect,   setPreselect]   = useState<OutstandingInvoice | null>(null);
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null);
  const [closeModal,  setCloseModal]  = useState(false);
  const [openingFloat, setOpeningFloat] = useState('');
  const [busy,        setBusy]        = useState(false);

  // Mouvement d'espèces
  const [movType,   setMovType]   = useState<'in' | 'out'>('in');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');

  const refreshStats = useCallback(async () => {
    try { setStats(await getPaymentStats()); } catch { /* stats non bloquantes */ }
  }, []);

  const refreshSession = useCallback(async () => {
    const { session: s } = await getCurrentSession();
    setSession(s);
    if (s) {
      const { payments: sp } = await getSession(s._id);
      setSessionPayments(sp);
    } else setSessionPayments([]);
  }, []);

  const refreshOutstanding = useCallback(async () => {
    setOutstanding(await getOutstanding());
  }, []);

  const loadPayments = useCallback(async () => {
    const res = await getPayments({
      search: search || undefined,
      method: filterMethod || undefined,
      status: filterStatus || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      page, limit: 50,
    });
    setPayments(res.payments);
    setTotal(res.total);
    setTotalPages(res.totalPages);
  }, [search, filterMethod, filterStatus, dateFrom, dateTo, page]);

  // Chargement initial
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [, , , pats] = await Promise.all([
          refreshStats(), refreshSession(), refreshOutstanding(),
          // Liste servant au choix du patient pour une avance sans facture
          adminGetAllPatients({ limit: 500 }).catch(() => ({ patients: [] as Patient[] })),
        ]);
        if (!cancelled) setPatients(pats.patients ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshStats, refreshSession, refreshOutstanding]);

  useEffect(() => { loadPayments(); }, [loadPayments]);

  useEffect(() => {
    if (tab === 'sessions') getSessions({ limit: 30 }).then(r => setSessions(r.sessions)).catch(() => {});
  }, [tab]);

  // Arrivée depuis la Facturation : ?invoice=<id> ouvre directement l'encaissement
  useEffect(() => {
    const invoiceId = params.get('invoice');
    if (!invoiceId || !outstanding) return;
    const found = outstanding.invoices.find(i => i._id === invoiceId);
    if (found) { setPreselect(found); setPayModal(true); }
    params.delete('invoice');
    setParams(params, { replace: true });
  }, [outstanding]); // eslint-disable-line react-hooks/exhaustive-deps

  const afterPayment = async () => {
    setPayModal(false); setPreselect(null);
    await Promise.all([loadPayments(), refreshStats(), refreshSession(), refreshOutstanding()]);
  };

  const afterRefund = async () => {
    setRefundTarget(null);
    await Promise.all([loadPayments(), refreshStats(), refreshSession(), refreshOutstanding()]);
  };

  const handleOpenSession = async () => {
    const value = Number(openingFloat) || 0;
    setBusy(true);
    try {
      await openCashSession(value);
      setOpeningFloat('');
      await Promise.all([refreshSession(), refreshStats()]);
    } catch (e: any) {
      await confirmAction({ title: 'Ouverture impossible', text: e?.response?.data?.message ?? 'Erreur.', confirmLabel: 'Fermer' });
    } finally { setBusy(false); }
  };

  const handleMovement = async () => {
    if (!session) return;
    const value = Number(movAmount) || 0;
    if (value <= 0 || !movReason.trim()) return;
    setBusy(true);
    try {
      await addCashMovement(session._id, { type: movType, amount: value, reason: movReason.trim() });
      setMovAmount(''); setMovReason('');
      await Promise.all([refreshSession(), refreshStats()]);
    } catch (e: any) {
      await confirmAction({ title: 'Mouvement refusé', text: e?.response?.data?.message ?? 'Erreur.', confirmLabel: 'Fermer' });
    } finally { setBusy(false); }
  };

  const exportPayments = () => {
    exportCSV(
      csvFilename('encaissements'),
      ['Reçu', 'Date', 'Patient', 'Facture', 'Moyen', 'Référence', 'Montant', 'Remboursé', 'Statut', 'Encaissé par'],
      payments.map(p => [
        p.receiptNumber,
        fmtDateTime(p.paidAt),
        `${p.patient?.user?.firstName ?? ''} ${p.patient?.user?.lastName ?? ''}`.trim(),
        p.invoice?.invoiceNumber ?? '',
        METHOD_LABEL[p.method],
        p.reference ?? '',
        p.amount,
        p.refundedAmount ?? 0,
        PAYMENT_STATUS_LABEL[p.status],
        `${p.receivedBy?.firstName ?? ''} ${p.receivedBy?.lastName ?? ''}`.trim(),
      ]),
    );
  };

  const methodTotals = useMemo(() => stats?.byMethod ?? [], [stats]);
  // Droits réels du rôle, et non son intitulé : un caissier encaisse, un
  // agent d'accueil sans droit sur Paiements ne voit pas le bouton.
  const canCollect   = canCreate('paiements');
  const canRefund    = canEdit('paiements');

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%' }}/>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Caisse</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Encaissements, reçus et clôture de journée</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {session
            ? <Badge tone="success" dot size="md">Caisse ouverte · {session.sessionNumber}</Badge>
            : <Badge tone="neutral" dot size="md">Caisse fermée</Badge>}
          {tab === 'encaissements' && payments.length > 0 && (
            <Button variant="ghost" icon="download" onClick={exportPayments}>Export CSV</Button>
          )}
          {canCollect && (
            <Button variant="primary" icon="plus" onClick={() => { setPreselect(null); setPayModal(true); }}>
              Nouvel encaissement
            </Button>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Encaissé aujourd'hui" value={fmtShort(stats.collectedToday, cur)} icon="wallet" color="#16a34a"
            sub={`${stats.countToday} reçu${stats.countToday > 1 ? 's' : ''}`}/>
          <StatCard label="Encaissé ce mois" value={fmtShort(stats.collectedMonth, cur)} icon="chart-bar" color="var(--primary-600)"/>
          <StatCard label="Impayés" value={fmtShort(stats.outstanding, cur)} icon="clock" color="var(--warning-600)"
            sub={`${stats.outstandingCount} facture${stats.outstandingCount > 1 ? 's' : ''}`}/>
          <StatCard label="Tiroir théorique" value={session ? fmtShort(session.expectedCash, cur) : '—'} icon="coins"
            color={session ? '#0D9488' : 'var(--neutral-400)'}
            sub={stats.refundedToday > 0 ? `${fmtInt(stats.refundedToday)} ${cur} remboursés` : undefined}/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {([
          ['encaissements', `Encaissements (${total})`],
          ['caisse',        'Caisse du jour'],
          ['impayes',       `Impayés (${outstanding?.count ?? 0})`],
          ['sessions',      'Historique'],
        ] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === id ? 700 : 500, color: tab === id ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Encaissements ── */}
      {tab === 'encaissements' && (
        <>
          <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '10px 28px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}/>
              <input value={search} onChange={e => { setPage(1); setSearch(e.target.value); }} placeholder="N° reçu, référence, payeur…"
                style={{ padding: '7px 12px 7px 30px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, width: 230 }}/>
            </div>
            <select value={filterMethod} onChange={e => { setPage(1); setFilterMethod(e.target.value); }}
              style={{ ...inputSt, width: 'auto', padding: '7px 10px', fontSize: 12.5 }}>
              <option value="">Tous les moyens</option>
              {COUNTER_METHODS.map(m => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 5 }}>
              {[{ v: '', l: 'Tous' }, { v: 'completed', l: 'Encaissés' }, { v: 'refunded', l: 'Remboursés' }].map(f => (
                <button key={f.v} onClick={() => { setPage(1); setFilterStatus(f.v); }}
                  style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterStatus === f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterStatus === f.v ? 'var(--primary-50)' : 'white', color: filterStatus === f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterStatus === f.v ? 700 : 500, cursor: 'pointer' }}>
                  {f.l}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
              <input type="date" value={dateFrom} onChange={e => { setPage(1); setDateFrom(e.target.value); }} style={{ ...inputSt, width: 'auto', padding: '6px 10px', fontSize: 12.5 }}/>
              <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>au</span>
              <input type="date" value={dateTo} onChange={e => { setPage(1); setDateTo(e.target.value); }} style={{ ...inputSt, width: 'auto', padding: '6px 10px', fontSize: 12.5 }}/>
            </div>
          </div>

          {/* Répartition du jour par moyen */}
          {methodTotals.length > 0 && (
            <div style={{ padding: '10px 28px 0', display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
              {methodTotals.map(m => (
                <div key={m.method} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 10, padding: '7px 12px' }}>
                  <Icon name={METHOD_ICON[m.method]} size={14} color={METHOD_COLOR[m.method]}/>
                  <span style={{ fontSize: 12, color: 'var(--neutral-600)' }}>{METHOD_LABEL[m.method]}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--neutral-900)' }}>{fmtInt(m.total)} {cur}</span>
                  <span style={{ fontSize: 11, color: 'var(--neutral-400)' }}>({m.count})</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px 28px' }}>
            {payments.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                <Icon name="wallet" size={36} color="var(--neutral-300)"/>
                <div style={{ marginTop: 10, fontSize: 14 }}>Aucun encaissement sur cette période.</div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)' }}>
                      {['Reçu', 'Date', 'Patient', 'Facture', 'Moyen', 'Montant', 'Statut', ''].map((h, i) => (
                        <th key={h + i} style={{ textAlign: i === 5 ? 'right' : 'left', padding: '10px 14px', fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map(p => {
                      const name = `${p.patient?.user?.firstName ?? ''} ${p.patient?.user?.lastName ?? ''}`.trim();
                      const net  = p.amount - (p.refundedAmount ?? 0);
                      return (
                        <tr key={p._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, fontWeight: 700, color: 'var(--neutral-800)' }}>{p.receiptNumber}</td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                            {fmtDate(p.paidAt)}<span style={{ color: 'var(--neutral-400)' }}> · {fmtTime(p.paidAt)}</span>
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-800)' }}>
                            {name || '—'}
                            {p.payerName && <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>payé par {p.payerName}</div>}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                            {p.invoice?.invoiceNumber ?? <span style={{ color: 'var(--neutral-400)' }}>Avance</span>}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: METHOD_COLOR[p.method], fontWeight: 600 }}>
                              <Icon name={METHOD_ICON[p.method]} size={13} color={METHOD_COLOR[p.method]}/>
                              {METHOD_LABEL[p.method]}
                            </span>
                            {p.reference && <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{p.reference}</div>}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: p.status === 'refunded' ? 'var(--neutral-400)' : 'var(--neutral-900)', textDecoration: p.status === 'refunded' ? 'line-through' : 'none' }}>
                            {fmtInt(p.amount)} {cur}
                            {p.status === 'completed' && (p.refundedAmount ?? 0) > 0 && (
                              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--danger-600)', textDecoration: 'none' }}>net {fmtInt(net)} {cur}</div>
                            )}
                          </td>
                          <td style={{ padding: '11px 14px' }}>
                            <Badge tone={STATUS_TONE[p.status]} size="xs">{PAYMENT_STATUS_LABEL[p.status]}</Badge>
                          </td>
                          <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <Button variant="ghost" size="xs" icon="download" onClick={() => downloadReceipt(p._id, p.receiptNumber)}>Reçu</Button>
                            {canRefund && p.status === 'completed' && (
                              <Button variant="ghost" size="xs" icon="arrow-left" onClick={() => setRefundTarget(p)}>Rembourser</Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10, marginTop: 16 }}>
                <Button variant="secondary" size="sm" icon="chevron-left" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Précédent</Button>
                <span style={{ fontSize: 12.5, color: 'var(--neutral-500)' }}>Page {page} / {totalPages}</span>
                <Button variant="secondary" size="sm" iconRight="chevron-right" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Suivant</Button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Caisse du jour ── */}
      {tab === 'caisse' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
          {!session ? (
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: 28, maxWidth: 480 }}>
              <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>Ouvrir la caisse</div>
              <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 18 }}>
                Déclarez le fond de caisse présent dans le tiroir. Tant que la caisse est fermée, aucun règlement en espèces ne peut être encaissé.
              </div>
              <label style={labelSt}>FOND DE CAISSE ({cur})</label>
              <input type="number" min={0} value={openingFloat} onChange={e => setOpeningFloat(e.target.value)} style={inputSt} placeholder="0"/>
              <div style={{ marginTop: 18 }}>
                <Button variant="primary" icon="wallet" loading={busy} onClick={handleOpenSession}>Ouvrir la caisse</Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {/* Synthèse */}
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: 22, flex: '1 1 340px', minWidth: 320 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 800 }}>{session.sessionNumber}</div>
                    <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                      Ouverte le {fmtDateTime(session.openedAt)} · {session.cashier?.firstName} {session.cashier?.lastName}
                    </div>
                  </div>
                  <Badge tone="success" dot size="sm">Ouverte</Badge>
                </div>

                {[
                  ['Fond de caisse',        session.openingFloat,     'var(--neutral-800)'],
                  ['Encaissements espèces', session.cashCollected,    '#16a34a'],
                  ['Appoints / sorties',    session.movementsBalance, session.movementsBalance < 0 ? 'var(--danger-600)' : 'var(--neutral-800)'],
                ].map(([l, v, c]) => (
                  <div key={l as string} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', fontSize: 13, color: 'var(--neutral-600)', borderBottom: '1px solid var(--neutral-50)' }}>
                    <span>{l}</span>
                    <span style={{ fontWeight: 700, color: c as string }}>{fmtInt(v as number)} {cur}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0 4px', fontSize: 15 }}>
                  <span style={{ fontWeight: 800 }}>Tiroir théorique</span>
                  <span style={{ fontWeight: 800, color: 'var(--primary-700)' }}>{fmtInt(session.expectedCash)} {cur}</span>
                </div>
                {session.cashRefunded > 0 && (
                  <div style={{ fontSize: 11.5, color: 'var(--danger-600)', marginTop: 4 }}>
                    Dont {fmtInt(session.cashRefunded)} {cur} remboursés aux patients
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
                  <Button variant="primary" icon="check" onClick={() => setCloseModal(true)}>Clôturer la caisse</Button>
                  <Button variant="secondary" icon="file-text" onClick={() => downloadSessionReport(session._id, session.sessionNumber)}>Rapport</Button>
                </div>
              </div>

              {/* Mouvements d'espèces */}
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: 22, flex: '1 1 320px', minWidth: 300 }}>
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>Mouvement d'espèces</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginBottom: 14 }}>
                  Appoint de monnaie ou sortie de liquide hors facture.
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                  {([['in', 'Appoint'], ['out', 'Sortie']] as const).map(([t, l]) => (
                    <button key={t} onClick={() => setMovType(t)}
                      style={{ flex: 1, padding: '8px 12px', borderRadius: 9, border: `1.5px solid ${movType === t ? (t === 'in' ? 'var(--success-500)' : 'var(--danger-400)') : 'var(--neutral-200)'}`, background: movType === t ? (t === 'in' ? 'var(--success-50)' : 'var(--danger-50)') : 'white', color: movType === t ? (t === 'in' ? 'var(--success-700)' : 'var(--danger-700)') : 'var(--neutral-600)', fontSize: 12.5, fontWeight: movType === t ? 700 : 500, cursor: 'pointer' }}>
                      {l}
                    </button>
                  ))}
                </div>
                <input type="number" min={1} value={movAmount} onChange={e => setMovAmount(e.target.value)} style={{ ...inputSt, marginBottom: 8 }} placeholder={`Montant (${cur})`}/>
                <input value={movReason} onChange={e => setMovReason(e.target.value)} style={inputSt} placeholder="Motif"/>
                <div style={{ marginTop: 12 }}>
                  <Button variant="secondary" size="sm" icon="plus" loading={busy}
                    disabled={busy || !movAmount || !movReason.trim()} onClick={handleMovement}>
                    Enregistrer le mouvement
                  </Button>
                </div>

                {session.movements.length > 0 && (
                  <div style={{ marginTop: 18, borderTop: '1px solid var(--neutral-100)', paddingTop: 12 }}>
                    {session.movements.slice().reverse().map((m, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', fontSize: 12.5 }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ color: 'var(--neutral-800)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.reason}</div>
                          <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{fmtTime(m.at)} · {m.by?.firstName} {m.by?.lastName}</div>
                        </div>
                        <span style={{ fontWeight: 700, color: m.type === 'in' ? 'var(--success-600)' : 'var(--danger-600)', flexShrink: 0 }}>
                          {m.type === 'in' ? '+' : '−'} {fmtInt(m.amount)} {cur}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reçus de la session */}
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: 22, flex: '1 1 100%' }}>
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 12 }}>
                  Reçus de la session ({sessionPayments.length})
                </div>
                {sessionPayments.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Aucun encaissement sur cette session.</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <tbody>
                      {sessionPayments.map(p => (
                        <tr key={p._id} style={{ borderTop: '1px solid var(--neutral-50)' }}>
                          <td style={{ padding: '9px 0', fontSize: 12.5, fontWeight: 700 }}>{p.receiptNumber}</td>
                          <td style={{ padding: '9px 0', fontSize: 12.5, color: 'var(--neutral-500)' }}>{fmtTime(p.paidAt)}</td>
                          <td style={{ padding: '9px 0', fontSize: 12.5 }}>
                            {`${p.patient?.user?.firstName ?? ''} ${p.patient?.user?.lastName ?? ''}`.trim() || '—'}
                          </td>
                          <td style={{ padding: '9px 0', fontSize: 12.5, color: METHOD_COLOR[p.method], fontWeight: 600 }}>{METHOD_LABEL[p.method]}</td>
                          <td style={{ padding: '9px 0', fontSize: 13, fontWeight: 800, textAlign: 'right' }}>{fmtInt(p.amount)} {cur}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Impayés ── */}
      {tab === 'impayes' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
          {outstanding && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <StatCard label="0 – 30 jours"  value={fmtShort(outstanding.buckets.d0_30, cur)}   icon="clock" color="#16a34a"/>
              <StatCard label="31 – 60 jours" value={fmtShort(outstanding.buckets.d31_60, cur)}  icon="clock" color="var(--warning-600)"/>
              <StatCard label="61 – 90 jours" value={fmtShort(outstanding.buckets.d61_90, cur)}  icon="clock" color="#EA580C"/>
              <StatCard label="Plus de 90 jours" value={fmtShort(outstanding.buckets.d90plus, cur)} icon="alert" color="var(--danger-600)"/>
            </div>
          )}

          {!outstanding || outstanding.invoices.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
              <Icon name="check-circle" size={36} color="var(--success-400)"/>
              <div style={{ marginTop: 10, fontSize: 14 }}>Aucune facture en attente de règlement.</div>
            </div>
          ) : (
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--neutral-50)' }}>
                    {['Facture', 'Patient', 'Émise le', 'Ancienneté', 'Total', 'Réglé', 'Solde', ''].map((h, i) => (
                      <th key={h + i} style={{ textAlign: i >= 4 && i <= 6 ? 'right' : 'left', padding: '10px 14px', fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {outstanding.invoices.map(inv => (
                    <tr key={inv._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, fontWeight: 700 }}>{inv.invoiceNumber}</td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5 }}>
                        {inv.patientName || '—'}
                        {inv.patient?.patientId && <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{inv.patient.patientId}</div>}
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{fmtDate(inv.createdAt)}</td>
                      <td style={{ padding: '11px 14px' }}>
                        <Badge size="xs" tone={inv.daysOutstanding > 90 ? 'danger' : inv.daysOutstanding > 30 ? 'warning' : 'neutral'}>
                          {inv.daysOutstanding} j
                        </Badge>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', color: 'var(--neutral-600)' }}>{fmtInt(inv.totalAmount)} {cur}</td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', color: inv.amountPaid > 0 ? 'var(--success-600)' : 'var(--neutral-400)', fontWeight: inv.amountPaid > 0 ? 700 : 400 }}>
                        {fmtInt(inv.amountPaid)} {cur}
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: 'var(--warning-700)' }}>{fmtInt(inv.balance)} {cur}</td>
                      <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                        {canCollect && (
                          <Button variant="soft" size="xs" icon="wallet" onClick={() => { setPreselect(inv); setPayModal(true); }}>
                            Encaisser
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Historique des sessions ── */}
      {tab === 'sessions' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
          {sessions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
              <Icon name="coins" size={36} color="var(--neutral-300)"/>
              <div style={{ marginTop: 10, fontSize: 14 }}>Aucune session de caisse enregistrée.</div>
            </div>
          ) : (
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--neutral-50)' }}>
                    {['Session', 'Caissier', 'Ouverture', 'Clôture', 'Théorique', 'Compté', 'Écart', ''].map((h, i) => (
                      <th key={h + i} style={{ textAlign: i >= 4 && i <= 6 ? 'right' : 'left', padding: '10px 14px', fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map(s => {
                    const v = s.variance ?? 0;
                    return (
                      <tr key={s._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, fontWeight: 700 }}>
                          {s.sessionNumber}
                          <div><Badge size="xs" tone={s.status === 'open' ? 'success' : 'neutral'}>{s.status === 'open' ? 'Ouverte' : 'Clôturée'}</Badge></div>
                        </td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5 }}>{s.cashier?.firstName} {s.cashier?.lastName}</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{fmtDateTime(s.openedAt)}</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{s.closedAt ? fmtDateTime(s.closedAt) : '—'}</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{fmtInt(s.expectedCash)} {cur}</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{s.countedCash != null ? `${fmtInt(s.countedCash)} ${cur}` : '—'}</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', fontWeight: 700, color: s.status !== 'closed' ? 'var(--neutral-400)' : v === 0 ? 'var(--success-600)' : v < 0 ? 'var(--danger-600)' : 'var(--warning-700)' }}>
                          {s.status === 'closed' ? `${v > 0 ? '+' : ''}${fmtInt(v)} ${cur}` : '—'}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                          <Button variant="ghost" size="xs" icon="download" onClick={() => downloadSessionReport(s._id, s.sessionNumber)}>Rapport</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modales */}
      {payModal && (
        <PaymentModal
          outstanding={outstanding?.invoices ?? []}
          patients={patients}
          preselect={preselect}
          sessionOpen={!!session}
          onClose={() => { setPayModal(false); setPreselect(null); }}
          onDone={afterPayment}
        />
      )}
      {refundTarget && (
        <RefundModal payment={refundTarget} onClose={() => setRefundTarget(null)} onDone={afterRefund}/>
      )}
      {closeModal && session && (
        <CloseSessionModal
          session={session}
          onClose={() => setCloseModal(false)}
          onDone={async () => {
            setCloseModal(false);
            await Promise.all([refreshSession(), refreshStats()]);
            if (tab === 'sessions') getSessions({ limit: 30 }).then(r => setSessions(r.sessions)).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
