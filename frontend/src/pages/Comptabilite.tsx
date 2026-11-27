import React, { useState, useEffect, useMemo, useRef } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Badge, Button } from '../components/ui';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import { api } from '../services/api';
import {
  getStats, getSummary, getTransactions, createTransaction, updateTransaction, deleteTransaction,
  type Transaction, type TransactionType, type PaymentMethod, type TransactionStatus,
  type AccountingStats, type MonthlySummary,
  INCOME_CATEGORIES, EXPENSE_CATEGORIES, PAYMENT_METHOD_LABEL,
  MANUAL_PAYMENT_METHODS, SOURCE_MODULE_LABEL,
} from '../services/accounting';
import { confirmAction, confirmDelete } from '../lib/confirm';

// ── Types locaux ──────────────────────────────────────────────────────────────

type PatEntry  = { _id: string; patientId?: string; user: { firstName: string; lastName: string } };
type DocEntry  = { _id: string; specialty: string; user: { firstName: string; lastName: string } };
type DeptEntry = { _id: string; name: string; code: string };

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtAmount(n: number, cur = 'FCFA'): string {
  return new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
}
function fmtAmountShort(n: number, cur = 'FCFA'): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0','').replace('.',',')} M ${cur}`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)} k ${cur}`;
  return `${n} ${cur}`;
}

const STATUS_TONE:  Record<TransactionStatus, string> = { pending: 'warning', validated: 'success', cancelled: 'neutral' };
const STATUS_LABEL: Record<TransactionStatus, string> = { pending: 'En attente', validated: 'Validée', cancelled: 'Annulée' };
const PAYMENT_ICON: Record<PaymentMethod, string> = {
  cash: 'wallet', bank_transfer: 'building', check: 'file-text',
  orange_money: 'phone', wave: 'activity', card: 'id-card',
  mobile_money: 'phone', insurance: 'shield', other: 'wallet',
};

// ── SearchableSelect ──────────────────────────────────────────────────────────

interface SelectOption { value: string; label: string; sub?: string }
function SearchableSelect({ options, value, onChange, placeholder, disabled }: {
  options: SelectOption[]; value: string; onChange: (v: string) => void;
  placeholder?: string; disabled?: boolean;
}) {
  const [open, setOpen]     = useState(false);
  const [search, setSearch] = useState('');
  const ref      = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dropStyle, setDropStyle] = useState<React.CSSProperties>({});
  const selected  = options.find(o => o.value === value);
  const filtOpts  = search ? options.filter(o => (o.label + ' ' + (o.sub ?? '')).toLowerCase().includes(search.toLowerCase())) : options;

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  useEffect(() => {
    if (!open || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dropH = Math.min(filtOpts.length * 48 + 52, 280);
    const dropTop = window.innerHeight - rect.bottom < dropH;
    setDropStyle({ position: 'fixed', zIndex: 9999, background: 'white', border: '1.5px solid var(--primary-200)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)', width: rect.width, left: rect.left, ...(dropTop ? { bottom: window.innerHeight - rect.top } : { top: rect.bottom + 2 }), maxHeight: 280, overflow: 'hidden', display: 'flex', flexDirection: 'column' });
    setTimeout(() => inputRef.current?.focus(), 10);
  }, [open, filtOpts.length]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" disabled={disabled} onClick={() => { setOpen(o => !o); setSearch(''); }}
        style={{ width: '100%', padding: '8px 10px', borderRadius: 9, border: `1.5px solid ${open ? 'var(--primary-500)' : 'var(--neutral-200)'}`, background: 'white', textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, fontFamily: 'inherit', color: selected && selected.value ? 'var(--neutral-900)' : 'var(--neutral-400)' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {selected && selected.value ? selected.label : (placeholder ?? '— Tous —')}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
          {value && <button type="button" onClick={e => { e.stopPropagation(); onChange(''); setOpen(false); }} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: '0 2px', color: 'var(--neutral-400)', display: 'flex', alignItems: 'center' }}><Icon name="x" size={11}/></button>}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} color="var(--neutral-400)"/>
        </div>
      </button>
      {open && (
        <div style={dropStyle}>
          <div style={{ padding: '8px 8px 4px' }}>
            <input ref={inputRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
              style={{ width: '100%', padding: '6px 10px', borderRadius: 7, border: '1.5px solid var(--neutral-200)', fontSize: 12.5, boxSizing: 'border-box' as const }}/>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtOpts.length === 0
              ? <div style={{ padding: '10px 14px', fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun résultat</div>
              : filtOpts.map(o => (
                <button key={o.value} onClick={() => { onChange(o.value); setOpen(false); }}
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

// ── Stat card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon, color, sub }: { label: string; value: string; icon: string; color: string; sub?: string }) {
  return (
    <div style={{ background: 'white', borderRadius: 14, padding: '16px 20px', border: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 160 }}>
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

// ── Graphe bilan 6 mois ───────────────────────────────────────────────────────

function BilanChart({ months }: { months: MonthlySummary[] }) {
  const cur    = useCurrencySymbol();
  const maxVal = Math.max(...months.flatMap(m => [m.income, m.expense]), 1);
  const barH   = 140;

  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: '20px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--neutral-900)' }}>Bilan sur 6 mois</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>Recettes vs dépenses (transactions validées)</div>
        </div>
        <div style={{ display: 'flex', gap: 16 }}>
          {[{ color: '#16a34a', label: 'Recettes' }, { color: '#dc2626', label: 'Dépenses' }].map(l => (
            <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--neutral-600)' }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: l.color }}/>
              {l.label}
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: barH + 40 }}>
        {months.map((m, i) => {
          const incH = Math.round((m.income  / maxVal) * barH);
          const expH = Math.round((m.expense / maxVal) * barH);
          const bal  = m.income - m.expense;
          return (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{ width: '100%', display: 'flex', alignItems: 'flex-end', gap: 3, height: barH }}>
                <div title={`Recettes : ${fmtAmount(m.income, cur)}`} style={{ flex: 1, height: incH, background: '#16a34a', borderRadius: '4px 4px 0 0', minHeight: m.income > 0 ? 4 : 0, transition: 'height 0.4s ease' }}/>
                <div title={`Dépenses : ${fmtAmount(m.expense, cur)}`} style={{ flex: 1, height: expH, background: '#dc2626', borderRadius: '4px 4px 0 0', minHeight: m.expense > 0 ? 4 : 0, transition: 'height 0.4s ease' }}/>
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--neutral-500)', fontWeight: 600, textAlign: 'center' }}>{m.label}</div>
              {bal !== 0 && (
                <div style={{ fontSize: 10, fontWeight: 700, color: bal >= 0 ? '#16a34a' : '#dc2626' }}>
                  {bal >= 0 ? '+' : ''}{fmtAmountShort(Math.abs(bal), cur)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Répartition par catégorie ─────────────────────────────────────────────────

function CategoryBreakdown({ transactions, type }: { transactions: Transaction[]; type: 'income' | 'expense' }) {
  const cur = useCurrencySymbol();
  const fil = transactions.filter(t => t.type === type && t.status === 'validated');
  const totals: Record<string, number> = {};
  fil.forEach(t => { totals[t.category] = (totals[t.category] ?? 0) + t.amount; });
  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const grandTotal = sorted.reduce((s, [, v]) => s + v, 0);
  if (sorted.length === 0) return null;
  const color = type === 'income' ? '#16a34a' : '#dc2626';

  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', padding: '20px 24px' }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 14 }}>
        Répartition — {type === 'income' ? 'Recettes' : 'Dépenses'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sorted.map(([cat, val]) => {
          const pct = Math.round((val / grandTotal) * 100);
          return (
            <div key={cat}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span style={{ fontSize: 12.5, color: 'var(--neutral-700)', fontWeight: 500 }}>{cat}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color }}>{fmtAmountShort(val, cur)} <span style={{ color: 'var(--neutral-400)', fontWeight: 400 }}>({pct}%)</span></span>
              </div>
              <div style={{ height: 6, background: 'var(--neutral-100)', borderRadius: 4 }}>
                <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4, opacity: 0.7 }}/>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Modale transaction ────────────────────────────────────────────────────────

function TransactionModal({ initial, patients, doctors, departments, onClose, onSaved }: {
  initial?: Transaction;
  patients: PatEntry[]; doctors: DocEntry[]; departments: DeptEntry[];
  onClose: () => void; onSaved: (t: Transaction) => void;
}) {
  const cur = useCurrencySymbol();
  const [type, setType]           = useState<TransactionType>(initial?.type ?? 'income');
  const [category, setCategory]   = useState(initial?.category ?? '');
  const [description, setDesc]    = useState(initial?.description ?? '');
  const [amount, setAmount]       = useState(String(initial?.amount ?? ''));
  const [date, setDate]           = useState(initial ? new Date(initial.date).toISOString().slice(0,10) : new Date().toISOString().slice(0,10));
  const [method, setMethod]       = useState<PaymentMethod>(initial?.paymentMethod ?? 'cash');
  const [reference, setReference] = useState(initial?.reference ?? '');
  const [status, setStatus]       = useState<TransactionStatus>(initial?.status ?? 'pending');
  const [notes, setNotes]         = useState(initial?.notes ?? '');
  const [patientId, setPatientId] = useState(initial?.patient?._id ?? '');
  const [doctorId, setDoctorId]   = useState(initial?.doctor?._id ?? '');
  const [deptId, setDeptId]       = useState(initial?.department?._id ?? '');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const inp: React.CSSProperties = { width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const patOpts  = [{ value: '', label: '— Aucun —' }, ...patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: p.patientId }))];
  const docOpts  = [{ value: '', label: '— Aucun —' }, ...doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }))];
  const deptOpts = [{ value: '', label: '— Aucun —' }, ...departments.map(d => ({ value: d._id, label: d.name, sub: d.code }))];

  const submit = async () => {
    if (!category || !description.trim() || !amount || !date) { setError('Tous les champs obligatoires doivent être remplis.'); return; }
    if (isNaN(Number(amount)) || Number(amount) <= 0) { setError('Montant invalide.'); return; }
    setLoading(true); setError('');
    try {
      const payload = {
        type, category, description: description.trim(), amount: Number(amount),
        date, paymentMethod: method, status,
        reference: reference.trim() || undefined, notes: notes.trim() || undefined,
        patient: patientId || undefined, doctor: doctorId || undefined, department: deptId || undefined,
      };
      const saved = initial
        ? await updateTransaction(initial._id, payload)
        : await createTransaction(payload);
      onSaved(saved); onClose();
    } catch (e: unknown) {
      setError((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 580, maxHeight: '92vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{initial ? 'Modifier la transaction' : 'Nouvelle transaction'}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={14}/></button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Type *</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['income','expense'] as const).map(t => (
                <button key={t} onClick={() => { setType(t); setCategory(''); }} style={{ flex: 1, padding: '10px', borderRadius: 9, cursor: 'pointer', border: `2px solid ${type===t ? (t==='income' ? '#16a34a' : '#dc2626') : 'var(--neutral-200)'}`, background: type===t ? (t==='income' ? '#f0fdf4' : '#fef2f2') : 'white', color: type===t ? (t==='income' ? '#16a34a' : '#dc2626') : 'var(--neutral-500)', fontWeight: type===t ? 700 : 500, fontSize: 13, fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
                  <Icon name={t === 'income' ? 'arrow-up-right' : 'arrow-right'} size={14} color="currentColor"/>
                  {t === 'income' ? 'Recette' : 'Dépense'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Catégorie *</label>
            <select value={category} onChange={e => setCategory(e.target.value)} style={{ ...inp, background: 'white' }}>
              <option value="">— Sélectionner —</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Description *</label>
            <input value={description} onChange={e => setDesc(e.target.value)} style={inp} placeholder="Libellé de la transaction"/>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Montant ({cur}) *</label>
              <input type="number" value={amount} onChange={e => setAmount(e.target.value)} style={inp} min={0} placeholder="0"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Date *</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inp}/>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Mode de paiement *</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {MANUAL_PAYMENT_METHODS.map(m => (
                <button key={m} onClick={() => setMethod(m)} style={{ padding: '7px 12px', borderRadius: 8, cursor: 'pointer', border: `1.5px solid ${method===m ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: method===m ? 'var(--primary-50)' : 'white', color: method===m ? 'var(--primary-700)' : 'var(--neutral-600)', fontWeight: method===m ? 700 : 400, fontSize: 12, fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Icon name={PAYMENT_ICON[m]} size={12} color="currentColor"/>
                  {PAYMENT_METHOD_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 6 }}>Statut</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['pending','validated'] as const).map(s => (
                <button key={s} onClick={() => setStatus(s)} style={{ flex: 1, padding: '8px', borderRadius: 8, cursor: 'pointer', border: `1.5px solid ${status===s ? (s==='validated' ? '#16a34a' : '#d97706') : 'var(--neutral-200)'}`, background: status===s ? (s==='validated' ? '#f0fdf4' : '#fffbeb') : 'white', color: status===s ? (s==='validated' ? '#16a34a' : '#d97706') : 'var(--neutral-500)', fontWeight: status===s ? 700 : 400, fontSize: 12, fontFamily: 'inherit' }}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>

          {/* Liaisons optionnelles */}
          <div style={{ background: 'var(--neutral-50)', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--neutral-500)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Liens optionnels</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Patient</label>
                <SearchableSelect options={patOpts} value={patientId} onChange={setPatientId} placeholder="— Aucun —"/>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Médecin</label>
                <SearchableSelect options={docOpts} value={doctorId} onChange={setDoctorId} placeholder="— Aucun —"/>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Département</label>
                <SearchableSelect options={deptOpts} value={deptId} onChange={setDeptId} placeholder="— Aucun —"/>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Référence <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(opt.)</span></label>
              <input value={reference} onChange={e => setReference(e.target.value)} style={inp} placeholder="N° facture, bon…"/>
            </div>
            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: 5 }}>Notes <span style={{ fontWeight: 400, color: 'var(--neutral-400)' }}>(opt.)</span></label>
              <input value={notes} onChange={e => setNotes(e.target.value)} style={inp} placeholder="Observations…"/>
            </div>
          </div>

          {error && <p style={{ color: 'var(--danger-600)', fontSize: 13, margin: 0 }}>{error}</p>}
        </div>
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="primary" loading={loading} onClick={submit} disabled={!category || !description.trim() || !amount || !date}>
            {initial ? 'Enregistrer' : 'Créer'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Ligne transaction ─────────────────────────────────────────────────────────

function TransactionRow({ tx, isAdmin, patients, doctors, departments, onUpdate, onDelete }: {
  tx: Transaction; isAdmin: boolean;
  patients: PatEntry[]; doctors: DocEntry[]; departments: DeptEntry[];
  onUpdate: (t: Transaction) => void; onDelete: (id: string) => void;
}) {
  const cur = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();
  const [loading,   setLoading]   = useState(false);
  const [deleting,  setDeleting]  = useState(false);
  const [editModal, setEditModal] = useState(false);
  const isIncome = tx.type === 'income';
  const color    = isIncome ? '#16a34a' : '#dc2626';

  const handleValidate = async () => {
    const ok = await confirmAction({ title: 'Valider cette transaction ?', confirmLabel: 'Valider', danger: false });
    if (!ok) return;
    setLoading(true);
    try { onUpdate(await updateTransaction(tx._id, { status: 'validated' })); } finally { setLoading(false); }
  };
  const handleCancel = async () => {
    const ok = await confirmAction({ title: 'Annuler cette transaction ?', confirmLabel: 'Annuler la transaction', danger: true });
    if (!ok) return;
    setLoading(true);
    try { onUpdate(await updateTransaction(tx._id, { status: 'cancelled' })); } finally { setLoading(false); }
  };
  const handleDelete = async () => {
    const ok = await confirmDelete(`Supprimer la transaction ?`, `${tx.description} — ${fmtAmount(tx.amount, cur)}`);
    if (!ok) return;
    setDeleting(true);
    try { await deleteTransaction(tx._id); onDelete(tx._id); } catch { setDeleting(false); }
  };

  return (
    <div style={{ background: 'white', borderRadius: 12, border: `1.5px solid ${tx.status === 'pending' ? '#fde68a' : 'var(--neutral-100)'}`, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: `${color}14`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name={isIncome ? 'arrow-up-right' : 'arrow-right'} size={16} color={color}/>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 }}>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--neutral-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tx.description}</span>
          <Badge tone={STATUS_TONE[tx.status] as never} size="sm">{STATUS_LABEL[tx.status]}</Badge>
          {tx.sourceModule && (
            <span title={`Écriture générée automatiquement depuis ${SOURCE_MODULE_LABEL[tx.sourceModule]}`}
              style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 5, background: 'var(--primary-50)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', gap: 3 }}>
              <Icon name="refresh-cw" size={9} color="currentColor"/>
              {SOURCE_MODULE_LABEL[tx.sourceModule]}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, padding: '2px 7px', borderRadius: 5, background: 'var(--neutral-100)', color: 'var(--neutral-600)', fontWeight: 600 }}>{tx.category}</span>
          <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
          <span style={{ fontSize: 11.5, color: 'var(--neutral-500)', display: 'flex', alignItems: 'center', gap: 3 }}>
            <Icon name={PAYMENT_ICON[tx.paymentMethod]} size={11} color="var(--neutral-400)"/>
            {PAYMENT_METHOD_LABEL[tx.paymentMethod]}
          </span>
          <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
          <span style={{ fontSize: 11.5, color: 'var(--neutral-500)' }}>{fmtDate(tx.date)}</span>
          {tx.patient && (
            <><span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 11.5, color: 'var(--neutral-600)', display: 'flex', alignItems: 'center', gap: 3 }}>
              <Icon name="user" size={11} color="var(--neutral-400)"/>
              {tx.patient.user.firstName} {tx.patient.user.lastName}
            </span></>
          )}
          {tx.doctor && (
            <><span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 11.5, color: 'var(--neutral-600)', display: 'flex', alignItems: 'center', gap: 3 }}>
              <Icon name="stethoscope" size={11} color="var(--neutral-400)"/>
              Dr. {tx.doctor.user.firstName} {tx.doctor.user.lastName}
            </span></>
          )}
          {tx.department && (
            <><span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span>
            <span style={{ fontSize: 11.5, color: 'var(--neutral-600)', display: 'flex', alignItems: 'center', gap: 3 }}>
              <Icon name="building" size={11} color="var(--neutral-400)"/>
              {tx.department.name}
            </span></>
          )}
          {tx.reference && <><span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>·</span><span style={{ fontSize: 11, color: 'var(--neutral-400)', fontFamily: 'monospace' }}>{tx.reference}</span></>}
        </div>
      </div>

      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color }}>{isIncome ? '+' : '-'}{fmtAmount(tx.amount, cur)}</div>
        <div style={{ fontSize: 10.5, color: 'var(--neutral-400)', marginTop: 1 }}>{tx.transactionNumber}</div>
      </div>

      {isAdmin && (
        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          {tx.status === 'pending' && (
            <>
              <Button variant="soft"   size="sm" icon="check-circle" loading={loading} onClick={handleValidate}>Valider</Button>
              <Button variant="ghost"  size="sm" icon="edit"          onClick={() => setEditModal(true)}>Modifier</Button>
              <Button variant="danger" size="sm" icon="x"            loading={loading} onClick={handleCancel}>Annuler</Button>
              <Button variant="danger" size="sm" icon="trash"         loading={deleting} onClick={handleDelete}/>
            </>
          )}
          {tx.status === 'validated' && (
            <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditModal(true)}>Modifier</Button>
          )}
        </div>
      )}

      {editModal && (
        <TransactionModal initial={tx} patients={patients} doctors={doctors} departments={departments}
          onClose={() => setEditModal(false)} onSaved={t => { onUpdate(t); setEditModal(false); }}/>
      )}
    </div>
  );
}

// ── Page principale ───────────────────────────────────────────────────────────

export default function Comptabilite() {
  const { user } = useAuth();
  const cur      = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();
  const isAdmin  = user?.role === 'admin';

  const [transactions,  setTransactions]  = useState<Transaction[]>([]);
  const [summary,       setSummary]       = useState<MonthlySummary[]>([]);
  const [stats,         setStats]         = useState<AccountingStats | null>(null);
  const [patients,      setPatients]      = useState<PatEntry[]>([]);
  const [doctors,       setDoctors]       = useState<DocEntry[]>([]);
  const [departments,   setDepartments]   = useState<DeptEntry[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [txPage,        setTxPage]        = useState(1);
  const [txTotal,       setTxTotal]       = useState(0);
  const [txTotalPages,  setTxTotalPages]  = useState(1);

  const [tab,          setTab]          = useState<'transactions'|'bilan'>('transactions');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showModal,    setShowModal]    = useState(false);
  const [exporting,    setExporting]    = useState<'pdf'|'excel'|null>(null);

  // Filtres de base
  const [search,       setSearch]       = useState('');
  const [filterType,   setFilterType]   = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Filtres avancés
  const [dateFrom,      setDateFrom]      = useState('');
  const [dateTo,        setDateTo]        = useState('');
  const [filterPatient, setFilterPatient] = useState('');
  const [filterDoctor,  setFilterDoctor]  = useState('');
  const [filterDept,    setFilterDept]    = useState('');
  const [filterCat,     setFilterCat]     = useState('');
  const [filterPayment, setFilterPayment] = useState('');

  // Charge les données de référence une seule fois
  useEffect(() => {
    Promise.all([
      getSummary(),
      getStats(),
      api.get('/patients?limit=500'),
      api.get('/doctors?limit=200'),
      api.get('/departments'),
    ]).then(([sumRes, s, patRes, docRes, depRes]) => {
      setSummary(sumRes.months);
      setStats(s);
      setPatients(patRes.data.patients ?? []);
      setDoctors(docRes.data.doctors ?? []);
      setDepartments(depRes.data.departments ?? []);
    });
  }, []);

  // Charge les transactions avec pagination serveur + filtres serveur
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getTransactions({
      type:          filterType    || undefined,
      status:        filterStatus  || undefined,
      category:      filterCat     || undefined,
      paymentMethod: filterPayment || undefined,
      patient:       filterPatient || undefined,
      doctor:        filterDoctor  || undefined,
      department:    filterDept    || undefined,
      dateFrom:      dateFrom      || undefined,
      dateTo:        dateTo        || undefined,
      page:          txPage,
      limit:         50,
    }).then(res => {
      if (!cancelled) {
        setTransactions(res.transactions);
        setTxTotal(res.total);
        setTxTotalPages(res.totalPages);
      }
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [txPage, filterType, filterStatus, filterCat, filterPayment, filterPatient, filterDoctor, filterDept, dateFrom, dateTo]);

  const handleUpdate = (t: Transaction) => setTransactions(prev => prev.map(x => x._id === t._id ? t : x));
  const handleDelete = (id: string)      => setTransactions(prev => prev.filter(x => x._id !== id));

  const resetFilters = () => {
    setSearch(''); setFilterType(''); setFilterStatus('');
    setDateFrom(''); setDateTo(''); setFilterPatient(''); setFilterDoctor('');
    setFilterDept(''); setFilterCat(''); setFilterPayment('');
    setTxPage(1);
  };

  const activeFilterCount = [filterType, filterStatus, dateFrom, dateTo, filterPatient, filterDoctor, filterDept, filterCat, filterPayment].filter(Boolean).length;

  // Filtres serveur gèrent type/status/cat/etc. — seule la recherche texte reste côté client
  const filtered = useMemo(() => {
    if (!search) return transactions;
    const q = search.toLowerCase();
    return transactions.filter(t =>
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.transactionNumber.toLowerCase().includes(q) ||
      (t.patient && `${t.patient.user.firstName} ${t.patient.user.lastName}`.toLowerCase().includes(q)) ||
      (t.doctor  && `${t.doctor.user.firstName} ${t.doctor.user.lastName}`.toLowerCase().includes(q)) ||
      (t.department?.name ?? '').toLowerCase().includes(q)
    );
  }, [transactions, search]);

  // ── Export PDF ──────────────────────────────────────────────────────────────
  const exportPDF = async () => {
    setExporting('pdf');
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const now = fmtDate(new Date());

      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('Rapport Comptabilité', 14, 18);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(120);
      doc.text(`Généré le ${now}  ·  ${filtered.length} transaction(s)`, 14, 25);
      if (activeFilterCount > 0) doc.text(`Filtres actifs : ${activeFilterCount}`, 14, 30);
      doc.setTextColor(0);

      if (stats) {
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        const startY = activeFilterCount > 0 ? 35 : 31;
        doc.text(`Recettes (mois) : ${fmtAmount(stats.incomeMonth, cur)}   Dépenses : ${fmtAmount(stats.expenseMonth, cur)}   Solde : ${fmtAmount(stats.balance, cur)}`, 14, startY);
        doc.setFont('helvetica', 'normal');
      }

      autoTable(doc, {
        startY: activeFilterCount > 0 ? 40 : 36,
        head: [['N°', 'Date', 'Type', 'Catégorie', 'Description', 'Montant', 'Mode', 'Statut', 'Patient', 'Médecin', 'Département']],
        body: filtered.map(t => [
          t.transactionNumber,
          fmtDate(t.date),
          t.type === 'income' ? 'Recette' : 'Dépense',
          t.category,
          t.description,
          new Intl.NumberFormat('fr-FR').format(t.amount) + ' F',
          PAYMENT_METHOD_LABEL[t.paymentMethod],
          STATUS_LABEL[t.status],
          t.patient   ? `${t.patient.user.firstName} ${t.patient.user.lastName}`   : '—',
          t.doctor    ? `Dr. ${t.doctor.user.firstName} ${t.doctor.user.lastName}` : '—',
          t.department?.name ?? '—',
        ]),
        styles:            { fontSize: 7.5, cellPadding: 2.5 },
        headStyles:        { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold', fontSize: 8 },
        alternateRowStyles:{ fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 26 },
          1: { cellWidth: 22 },
          2: { cellWidth: 16 },
          5: { halign: 'right', cellWidth: 24 },
          7: { cellWidth: 18 },
        },
      });

      // Total au bas du tableau
      const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable?.finalY ?? 200;
      const incomeTotal   = filtered.filter(t => t.type === 'income'  && t.status === 'validated').reduce((s, t) => s + t.amount, 0);
      const expenseTotal  = filtered.filter(t => t.type === 'expense' && t.status === 'validated').reduce((s, t) => s + t.amount, 0);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Total recettes (validées) : ${fmtAmount(incomeTotal, cur)}   Total dépenses (validées) : ${fmtAmount(expenseTotal, cur)}   Solde : ${fmtAmount(incomeTotal - expenseTotal, cur)}`, 14, finalY + 6);

      doc.save(`comptabilite-${new Date().toISOString().slice(0,10)}.pdf`);
    } finally { setExporting(null); }
  };

  // ── Export Excel ────────────────────────────────────────────────────────────
  const exportExcel = () => {
    setExporting('excel');
    try {
      const rows = filtered.map(t => ({
        'N° Transaction':   t.transactionNumber,
        'Date':             fmtDate(t.date),
        'Type':             t.type === 'income' ? 'Recette' : 'Dépense',
        'Catégorie':        t.category,
        'Description':      t.description,
        [`Montant (${cur})`]: t.amount,
        'Mode de paiement': PAYMENT_METHOD_LABEL[t.paymentMethod],
        'Statut':           STATUS_LABEL[t.status],
        'Patient':          t.patient   ? `${t.patient.user.firstName} ${t.patient.user.lastName}`   : '',
        'Médecin':          t.doctor    ? `Dr. ${t.doctor.user.firstName} ${t.doctor.user.lastName}` : '',
        'Département':      t.department?.name ?? '',
        'Référence':        t.reference ?? '',
        'Notes':            t.notes ?? '',
        'Validé par':       t.validatedBy ? `${t.validatedBy.firstName} ${t.validatedBy.lastName}` : '',
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [
        { wch: 18 }, { wch: 14 }, { wch: 10 }, { wch: 22 }, { wch: 42 },
        { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 24 }, { wch: 24 },
        { wch: 18 }, { wch: 16 }, { wch: 30 }, { wch: 22 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Transactions');

      if (stats) {
        const incomeTotal  = filtered.filter(t => t.type === 'income'  && t.status === 'validated').reduce((s, t) => s + t.amount, 0);
        const expenseTotal = filtered.filter(t => t.type === 'expense' && t.status === 'validated').reduce((s, t) => s + t.amount, 0);
        const recap = XLSX.utils.aoa_to_sheet([
          ['Indicateur', `Valeur (${cur})`],
          ['Recettes ce mois (global)',    stats.incomeMonth],
          ['Dépenses ce mois (global)',    stats.expenseMonth],
          ['Solde net (global)',           stats.balance],
          ['Transactions en attente',      stats.pendingCount],
          ['', ''],
          ['Recettes (sélection validées)', incomeTotal],
          ['Dépenses (sélection validées)', expenseTotal],
          ['Solde (sélection)',             incomeTotal - expenseTotal],
        ]);
        recap['!cols'] = [{ wch: 36 }, { wch: 18 }];
        XLSX.utils.book_append_sheet(wb, recap, 'Récapitulatif');
      }

      XLSX.writeFile(wb, `comptabilite-${new Date().toISOString().slice(0,10)}.xlsx`);
    } finally { setExporting(null); }
  };

  const pendingTotal   = transactions.filter(t => t.status === 'pending').reduce((s, t) => s + t.amount, 0);
  const patOpts        = [{ value: '', label: '— Tous les patients —' }, ...patients.map(p => ({ value: p._id, label: `${p.user.firstName} ${p.user.lastName}`, sub: p.patientId }))];
  const docOpts        = [{ value: '', label: '— Tous les médecins —' }, ...doctors.map(d => ({ value: d._id, label: `Dr. ${d.user.firstName} ${d.user.lastName}`, sub: d.specialty }))];
  const deptOpts = [{ value: '', label: '— Tous les départements —' }, ...departments.map(d => ({ value: d._id, label: d.name, sub: d.code }))];

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Comptabilité</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Recettes, dépenses et bilan financier</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {tab === 'transactions' && (
            <>
              <Button variant="ghost" icon="file-text" loading={exporting === 'pdf'}   onClick={exportPDF}   disabled={filtered.length === 0}>Export PDF</Button>
              <Button variant="ghost" icon="download"  loading={exporting === 'excel'} onClick={exportExcel} disabled={filtered.length === 0}>Export Excel</Button>
            </>
          )}
          {isAdmin && <Button variant="primary" icon="plus" onClick={() => setShowModal(true)}>Nouvelle transaction</Button>}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Recettes ce mois"  value={fmtAmountShort(stats.incomeMonth, cur)}  icon="arrow-up-right" color="#16a34a"/>
          <StatCard label="Dépenses ce mois"  value={fmtAmountShort(stats.expenseMonth, cur)} icon="arrow-right"    color="#dc2626"/>
          <StatCard label="Solde net" value={fmtAmountShort(Math.abs(stats.balance), cur)} icon="coins"
            color={stats.balance >= 0 ? '#16a34a' : '#dc2626'} sub={stats.balance >= 0 ? 'Excédent' : 'Déficit'}/>
          <StatCard label="En attente" value={`${stats.pendingCount}`} icon="clock" color="var(--warning-600)"
            sub={stats.pendingCount > 0 ? fmtAmountShort(pendingTotal, cur) : undefined}/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {(['transactions','bilan'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === t ? 700 : 500, color: tab === t ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === t ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {t === 'transactions' ? `Transactions (${txTotal})` : 'Bilan mensuel'}
          </button>
        ))}
      </div>

      {/* Filtres */}
      {tab === 'transactions' && (
        <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '10px 28px', display: 'flex', flexDirection: 'column', gap: 8, flexShrink: 0 }}>

          {/* Ligne 1 */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}/>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…"
                style={{ padding: '7px 12px 7px 30px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, width: 200 }}/>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {[{ v: '', l: 'Tout' }, { v: 'income', l: 'Recettes' }, { v: 'expense', l: 'Dépenses' }].map(f => (
                <button key={f.v} onClick={() => { setTxPage(1); setFilterType(f.v); }} style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterType===f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterType===f.v ? 'var(--primary-50)' : 'white', color: filterType===f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterType===f.v ? 700 : 500, cursor: 'pointer' }}>
                  {f.l}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {[{ v: '', l: 'Tous statuts' }, { v: 'pending', l: 'En attente' }, { v: 'validated', l: 'Validées' }, { v: 'cancelled', l: 'Annulées' }].map(f => (
                <button key={f.v} onClick={() => { setTxPage(1); setFilterStatus(f.v); }} style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterStatus===f.v ? 'var(--neutral-400)' : 'var(--neutral-200)'}`, background: filterStatus===f.v ? 'var(--neutral-100)' : 'white', color: filterStatus===f.v ? 'var(--neutral-800)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterStatus===f.v ? 700 : 500, cursor: 'pointer' }}>
                  {f.l}
                </button>
              ))}
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
              {activeFilterCount > 0 && (
                <button onClick={resetFilters} style={{ padding: '6px 12px', borderRadius: 8, border: '1.5px solid var(--danger-300)', background: 'var(--danger-50)', color: 'var(--danger-700)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Icon name="x" size={12} color="currentColor"/>
                  Réinitialiser ({activeFilterCount})
                </button>
              )}
              <button onClick={() => setShowAdvanced(v => !v)} style={{ padding: '6px 14px', borderRadius: 9, border: `1.5px solid ${showAdvanced ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: showAdvanced ? 'var(--primary-50)' : 'white', color: showAdvanced ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="filter" size={13} color="currentColor"/>
                Filtres avancés
                <Icon name={showAdvanced ? 'chevron-up' : 'chevron-down'} size={12} color="currentColor"/>
              </button>
            </div>
          </div>

          {/* Filtres avancés (collapsible) */}
          {showAdvanced && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10, paddingTop: 4 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Date de</label>
                <input type="date" value={dateFrom} onChange={e => { setTxPage(1); setDateFrom(e.target.value); }}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: `1.5px solid ${dateFrom ? 'var(--primary-400)' : 'var(--neutral-200)'}`, fontSize: 12.5, boxSizing: 'border-box' as const }}/>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Date à</label>
                <input type="date" value={dateTo} onChange={e => { setTxPage(1); setDateTo(e.target.value); }}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: `1.5px solid ${dateTo ? 'var(--primary-400)' : 'var(--neutral-200)'}`, fontSize: 12.5, boxSizing: 'border-box' as const }}/>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Patient</label>
                <SearchableSelect options={patOpts} value={filterPatient} onChange={v => { setTxPage(1); setFilterPatient(v); }}/>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Médecin</label>
                <SearchableSelect options={docOpts} value={filterDoctor} onChange={v => { setTxPage(1); setFilterDoctor(v); }}/>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Département</label>
                <SearchableSelect options={deptOpts} value={filterDept} onChange={v => { setTxPage(1); setFilterDept(v); }}/>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Catégorie</label>
                <select value={filterCat} onChange={e => { setTxPage(1); setFilterCat(e.target.value); }}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: `1.5px solid ${filterCat ? 'var(--primary-400)' : 'var(--neutral-200)'}`, fontSize: 12.5, background: 'white', boxSizing: 'border-box' as const }}>
                  <option value="">— Toutes —</option>
                  <optgroup label="Recettes">{INCOME_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</optgroup>
                  <optgroup label="Dépenses">{EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</optgroup>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mode paiement</label>
                <select value={filterPayment} onChange={e => { setTxPage(1); setFilterPayment(e.target.value); }}
                  style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: `1.5px solid ${filterPayment ? 'var(--primary-400)' : 'var(--neutral-200)'}`, fontSize: 12.5, background: 'white', boxSizing: 'border-box' as const }}>
                  <option value="">— Tous —</option>
                  {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map(m => <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Résumé sélection */}
          {activeFilterCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--neutral-500)', paddingTop: 2 }}>
              <span>{txTotal} résultat{txTotal !== 1 ? 's' : ''}</span>
              <span style={{ color: 'var(--neutral-300)' }}>·</span>
              <span style={{ fontWeight: 700, color: '#16a34a' }}>+{fmtAmountShort(filtered.filter(t => t.type === 'income' && t.status === 'validated').reduce((s, t) => s + t.amount, 0), cur)}</span>
              <span style={{ color: 'var(--neutral-300)' }}>·</span>
              <span style={{ fontWeight: 700, color: '#dc2626' }}>−{fmtAmountShort(filtered.filter(t => t.type === 'expense' && t.status === 'validated').reduce((s, t) => s + t.amount, 0), cur)}</span>
            </div>
          )}
        </div>
      )}

      {/* Contenu */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
        ) : tab === 'transactions' ? (
          filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--neutral-400)' }}>
              <Icon name="file-text" size={36} color="var(--neutral-200)"/>
              <p style={{ margin: '12px 0 0', fontSize: 14 }}>Aucune transaction trouvée.</p>
              {activeFilterCount > 0 && (
                <button onClick={resetFilters} style={{ marginTop: 10, padding: '7px 16px', borderRadius: 8, border: '1.5px solid var(--neutral-200)', background: 'white', cursor: 'pointer', fontSize: 13, color: 'var(--primary-600)', fontWeight: 600 }}>
                  Réinitialiser les filtres
                </button>
              )}
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filtered.map(t => (
                  <TransactionRow key={t._id} tx={t} isAdmin={isAdmin}
                    patients={patients} doctors={doctors} departments={departments}
                    onUpdate={handleUpdate} onDelete={handleDelete}/>
                ))}
              </div>
              {txTotalPages > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 16 }}>
                  <button disabled={txPage <= 1} onClick={() => setTxPage(p => p - 1)}
                    style={{ padding: '6px 14px', borderRadius: 8, border: '1.5px solid var(--neutral-200)', background: 'white', cursor: txPage <= 1 ? 'default' : 'pointer', color: txPage <= 1 ? 'var(--neutral-300)' : 'var(--neutral-700)', fontSize: 13, fontWeight: 600 }}>
                    ← Précédent
                  </button>
                  <span style={{ fontSize: 13, color: 'var(--neutral-500)' }}>Page {txPage} / {txTotalPages}</span>
                  <button disabled={txPage >= txTotalPages} onClick={() => setTxPage(p => p + 1)}
                    style={{ padding: '6px 14px', borderRadius: 8, border: '1.5px solid var(--neutral-200)', background: 'white', cursor: txPage >= txTotalPages ? 'default' : 'pointer', color: txPage >= txTotalPages ? 'var(--neutral-300)' : 'var(--neutral-700)', fontSize: 13, fontWeight: 600 }}>
                    Suivant →
                  </button>
                </div>
              )}
            </>
          )
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {summary.length > 0 && <BilanChart months={summary}/>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <CategoryBreakdown transactions={transactions} type="income"/>
              <CategoryBreakdown transactions={transactions} type="expense"/>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <TransactionModal
          patients={patients} doctors={doctors} departments={departments}
          onClose={() => setShowModal(false)}
          onSaved={t => { setTransactions(prev => [t, ...prev]); setTxTotal(n => n + 1); setShowModal(false); }}
        />
      )}
    </div>
  );
}
