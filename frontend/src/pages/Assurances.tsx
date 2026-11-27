import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Button from '../components/ui/Button';
import Badge  from '../components/ui/Badge';
import Icon   from '../components/ui/Icon';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getInsurers, createInsurer, updateInsurer, deleteInsurer, getInsuranceStats,
  getClaims, getClaimable, createClaim, submitClaim, addSettlement, rejectClaimLine,
  closeClaim, deleteClaim, downloadClaimPdf,
  INSURER_TYPE_LABEL, INSURER_TYPE_SHORT, COVERAGE_SCOPE_LABEL,
  CLAIM_STATUS_LABEL, CLAIM_STATUS_TONE, LINE_STATUS_LABEL, SETTLEMENT_METHOD_LABEL,
  type Insurer, type InsurerType, type CoverageRule, type CoverageScope,
  type Claim, type ClaimableInvoice, type InsuranceStats, type SettlementMethod,
} from '../services/insurance';
import { exportCSV, csvFilename } from '../utils/csv';
import { confirmAction, confirmDelete } from '../lib/confirm';

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtInt = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n ?? 0));

function fmtShort(n: number, cur: string): string {
  const v = Math.abs(Math.round(n ?? 0));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} M ${cur}`;
  if (v >= 10_000)    return `${Math.round(v / 1_000)} k ${cur}`;
  return `${fmtInt(v)} ${cur}`;
}

const TYPE_COLOR: Record<InsurerType, string> = {
  assurance: 'var(--primary-600)', ipm: '#0D9488', mutuelle: '#7C3AED', ong: '#D97706', etat: '#0891B2',
};

const SCOPES: CoverageScope[] = [
  'all', 'consultation', 'lab', 'imagerie', 'pharmacy', 'hospitalisation', 'bloc', 'maternite', 'other',
];

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)',
  letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};
const thSt = (align: 'left' | 'right' = 'left'): React.CSSProperties => ({
  textAlign: align, padding: '10px 14px', fontSize: 10.5, fontWeight: 700,
  color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase',
});

type TabId = 'organismes' | 'bordereaux' | 'creances';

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

// ── Modale organisme ──────────────────────────────────────────────────────────

function InsurerModal({ insurer, onClose, onSaved }: {
  insurer: Insurer | null; onClose: () => void; onSaved: (i: Insurer) => void;
}) {
  const cur = useCurrencySymbol();
  const [form, setForm] = useState({
    name:            insurer?.name ?? '',
    code:            insurer?.code ?? '',
    type:            (insurer?.type ?? 'assurance') as InsurerType,
    agreementNumber: insurer?.agreementNumber ?? '',
    defaultCoverage: String(insurer?.defaultCoverage ?? 80),
    paymentTermDays: String(insurer?.paymentTermDays ?? 30),
    contactName:     insurer?.contactName ?? '',
    phone:           insurer?.phone ?? '',
    email:           insurer?.email ?? '',
    address:         insurer?.address ?? '',
    validUntil:      insurer?.validUntil?.slice(0, 10) ?? '',
    notes:           insurer?.notes ?? '',
    isActive:        insurer?.isActive ?? true,
  });
  const [rules,  setRules]  = useState<CoverageRule[]>(insurer?.rules ?? []);
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const usedScopes = new Set(rules.map(r => r.lineType));
  const freeScopes = SCOPES.filter(s => !usedScopes.has(s));

  const addRule = () => {
    if (freeScopes.length === 0) return;
    setRules(r => [...r, { lineType: freeScopes[0], coverage: Number(form.defaultCoverage) || 0 }]);
  };

  const submit = async () => {
    if (!form.name.trim()) { setError('Le nom de l\'organisme est requis.'); return; }
    setSaving(true); setError('');
    const payload = {
      name: form.name.trim(),
      code: form.code.trim() || undefined,
      type: form.type,
      agreementNumber: form.agreementNumber.trim() || undefined,
      defaultCoverage: Number(form.defaultCoverage) || 0,
      paymentTermDays: Number(form.paymentTermDays) || 0,
      contactName: form.contactName.trim() || undefined,
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      address: form.address.trim() || undefined,
      validUntil: form.validUntil || undefined,
      notes: form.notes.trim() || undefined,
      isActive: form.isActive,
      rules,
    };
    try {
      const { insurer: saved } = insurer
        ? await updateInsurer(insurer._id, payload)
        : await createInsurer(payload);
      onSaved(saved);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Enregistrement impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 640, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>
          {insurer ? 'Modifier l\'organisme' : 'Nouvel organisme payeur'}
        </div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>
          Assurance, IPM, mutuelle ou convention : les taux définis ici s'appliquent automatiquement aux factures.
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 2 }}>
            <label style={labelSt}>NOM</label>
            <input value={form.name} onChange={set('name')} style={inputSt} placeholder="ex. IPM Sonatel"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>CODE</label>
            <input value={form.code} onChange={set('code')} style={inputSt} placeholder="auto"/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 2 }}>
            <label style={labelSt}>TYPE</label>
            <select value={form.type} onChange={set('type')} style={inputSt}>
              {(Object.keys(INSURER_TYPE_LABEL) as InsurerType[]).map(t => (
                <option key={t} value={t}>{INSURER_TYPE_LABEL[t]}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>N° CONVENTION</label>
            <input value={form.agreementNumber} onChange={set('agreementNumber')} style={inputSt} placeholder="CONV-…"/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 18 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>TAUX PAR DÉFAUT (%)</label>
            <input type="number" min={0} max={100} value={form.defaultCoverage} onChange={set('defaultCoverage')} style={inputSt}/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>DÉLAI DE RÈGLEMENT (JOURS)</label>
            <input type="number" min={0} value={form.paymentTermDays} onChange={set('paymentTermDays')} style={inputSt}/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>FIN DE CONVENTION</label>
            <input type="date" value={form.validUntil} onChange={set('validUntil')} style={inputSt}/>
          </div>
        </div>

        {/* Grille de couverture */}
        <div style={{ background: 'var(--neutral-50)', borderRadius: 12, padding: 16, marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800 }}>Grille de couverture</div>
              <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 2 }}>
                Taux par type d'acte, avec plafond facultatif. Les actes non listés suivent le taux par défaut.
              </div>
            </div>
            <Button variant="secondary" size="xs" icon="plus" onClick={addRule} disabled={freeScopes.length === 0}>Ajouter</Button>
          </div>

          {rules.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--neutral-400)' }}>
              Aucune règle : le taux par défaut de {form.defaultCoverage || 0} % s'applique à tous les actes.
            </div>
          ) : rules.map((rule, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <select value={rule.lineType} style={{ ...inputSt, flex: 2, padding: '7px 10px', fontSize: 12.5 }}
                onChange={e => setRules(rs => rs.map((r, j) => j === i ? { ...r, lineType: e.target.value as CoverageScope } : r))}>
                {SCOPES.filter(s => s === rule.lineType || !usedScopes.has(s)).map(s => (
                  <option key={s} value={s}>{COVERAGE_SCOPE_LABEL[s]}</option>
                ))}
              </select>
              <div style={{ position: 'relative', flex: 1 }}>
                <input type="number" min={0} max={100} value={rule.coverage} style={{ ...inputSt, padding: '7px 24px 7px 10px', fontSize: 12.5 }}
                  onChange={e => setRules(rs => rs.map((r, j) => j === i ? { ...r, coverage: Number(e.target.value) } : r))}/>
                <span style={{ position: 'absolute', right: 9, top: 8, fontSize: 12, color: 'var(--neutral-400)' }}>%</span>
              </div>
              <input type="number" min={0} value={rule.ceiling ?? ''} placeholder={`Plafond ${cur}`}
                style={{ ...inputSt, flex: 1.4, padding: '7px 10px', fontSize: 12.5 }}
                onChange={e => setRules(rs => rs.map((r, j) => j === i ? { ...r, ceiling: e.target.value === '' ? undefined : Number(e.target.value) } : r))}/>
              <button onClick={() => setRules(rs => rs.filter((_, j) => j !== i))}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4, display: 'flex' }}>
                <Icon name="trash" size={14} color="var(--danger-600)"/>
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>INTERLOCUTEUR</label>
            <input value={form.contactName} onChange={set('contactName')} style={inputSt} placeholder="Nom du contact"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>TÉLÉPHONE</label>
            <input value={form.phone} onChange={set('phone')} style={inputSt} placeholder="+221…"/>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>EMAIL</label>
            <input value={form.email} onChange={set('email')} style={inputSt} placeholder="contact@organisme.sn"/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>ADRESSE</label>
            <input value={form.address} onChange={set('address')} style={inputSt} placeholder="Ville, quartier"/>
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelSt}>NOTES</label>
          <input value={form.notes} onChange={set('notes')} style={inputSt} placeholder="Particularités de la convention"/>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
          <input type="checkbox" checked={form.isActive} onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
            style={{ accentColor: 'var(--primary-600)', width: 15, height: 15 }}/>
          Organisme actif (proposé à l'admission et à la facturation)
        </label>

        {error && <div style={{ marginTop: 14, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
          <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
          <Button variant="primary" size="md" icon="check" loading={saving} onClick={submit}>
            {insurer ? 'Enregistrer' : 'Créer l\'organisme'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Modale création de bordereau ──────────────────────────────────────────────

function NewClaimModal({ insurers, onClose, onCreated }: {
  insurers: Insurer[]; onClose: () => void; onCreated: (c: Claim) => void;
}) {
  const cur = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();
  const firstOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

  const [insurerId, setInsurerId] = useState('');
  const [from,      setFrom]      = useState(firstOfMonth);
  const [to,        setTo]        = useState(new Date().toISOString().slice(0, 10));
  const [rows,      setRows]      = useState<ClaimableInvoice[]>([]);
  const [selected,  setSelected]  = useState<Set<string>>(new Set());
  const [notes,     setNotes]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');

  // Chaque changement de périmètre recharge les parts assureur réclamables
  useEffect(() => {
    if (!insurerId) { setRows([]); setSelected(new Set()); return; }
    let cancelled = false;
    setLoading(true);
    getClaimable(insurerId, from, to)
      .then(r => {
        if (cancelled) return;
        setRows(r.invoices);
        setSelected(new Set(r.invoices.map(i => i._id)));
      })
      .catch(() => { if (!cancelled) { setRows([]); setSelected(new Set()); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [insurerId, from, to]);

  const total = rows.filter(r => selected.has(r._id)).reduce((s, r) => s + r.amount, 0);

  const toggle = (id: string) => setSelected(s => {
    const next = new Set(s);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const submit = async () => {
    setSaving(true); setError('');
    try {
      const { claim } = await createClaim({
        insurerId, from, to,
        invoiceIds: [...selected],
        notes: notes.trim() || undefined,
      });
      onCreated(claim);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Création impossible.');
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 760, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 4 }}>Nouveau bordereau</div>
        <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 20 }}>
          Regroupe les parts assureur des factures émises sur la période, pour les réclamer à l'organisme.
        </div>

        <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
          <div style={{ flex: 2 }}>
            <label style={labelSt}>ORGANISME</label>
            <select value={insurerId} onChange={e => setInsurerId(e.target.value)} style={inputSt}>
              <option value="">— Choisir —</option>
              {insurers.filter(i => i.isActive).map(i => (
                <option key={i._id} value={i._id}>{i.name}</option>
              ))}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>DU</label>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={inputSt}/>
          </div>
          <div style={{ flex: 1 }}>
            <label style={labelSt}>AU</label>
            <input type="date" value={to} onChange={e => setTo(e.target.value)} style={inputSt}/>
          </div>
        </div>

        {!insurerId ? (
          <div style={{ padding: '30px 0', textAlign: 'center', fontSize: 13, color: 'var(--neutral-400)' }}>
            Choisissez un organisme pour voir les parts à réclamer.
          </div>
        ) : loading ? (
          <div style={{ padding: '30px 0', textAlign: 'center' }}>
            <div className="skeleton" style={{ height: 60, borderRadius: 10 }}/>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', fontSize: 13, color: 'var(--neutral-400)' }}>
            Aucune part assureur à réclamer sur cette période.
          </div>
        ) : (
          <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--neutral-50)' }}>
                  <th style={thSt()}></th>
                  <th style={thSt()}>Facture</th>
                  <th style={thSt()}>Assuré</th>
                  <th style={thSt()}>N° adhérent</th>
                  <th style={thSt()}>Soins</th>
                  <th style={thSt('right')}>Taux</th>
                  <th style={thSt('right')}>Part organisme</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r._id} style={{ borderTop: '1px solid var(--neutral-100)', opacity: selected.has(r._id) ? 1 : 0.45 }}>
                    <td style={{ padding: '9px 14px' }}>
                      <input type="checkbox" checked={selected.has(r._id)} onChange={() => toggle(r._id)}
                        style={{ accentColor: 'var(--primary-600)', width: 15, height: 15 }}/>
                    </td>
                    <td style={{ padding: '9px 14px', fontSize: 12.5, fontWeight: 700 }}>{r.invoiceNumber}</td>
                    <td style={{ padding: '9px 14px', fontSize: 12.5 }}>{r.patientName}</td>
                    <td style={{ padding: '9px 14px', fontSize: 12, color: 'var(--neutral-500)' }}>{r.memberId || '—'}</td>
                    <td style={{ padding: '9px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>{fmtDate(r.careDate)}</td>
                    <td style={{ padding: '9px 14px', fontSize: 12.5, textAlign: 'right', color: 'var(--neutral-600)' }}>{r.coverage}%</td>
                    <td style={{ padding: '9px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right' }}>{fmtInt(r.amount)} {cur}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label style={labelSt}>NOTES (OPTIONNEL)</label>
          <input value={notes} onChange={e => setNotes(e.target.value)} style={inputSt} placeholder="Référence interne, précisions pour l'organisme…"/>
        </div>

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 14 }}>
            <span style={{ color: 'var(--neutral-500)' }}>{selected.size} facture{selected.size > 1 ? 's' : ''} · </span>
            <strong style={{ fontSize: 17, color: 'var(--teal-700)' }}>{fmtInt(total)} {cur}</strong>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="secondary" size="md" onClick={onClose}>Annuler</Button>
            <Button variant="primary" size="md" icon="check" loading={saving} disabled={saving || selected.size === 0} onClick={submit}>
              Créer le bordereau
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Modale détail d'un bordereau ──────────────────────────────────────────────

function ClaimDetailModal({ claim: initial, canWrite, isAdmin, onClose, onChanged }: {
  claim: Claim; canWrite: boolean; isAdmin: boolean; onClose: () => void; onChanged: (c: Claim | null) => void;
}) {
  const cur = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();
  const [claim,  setClaim]  = useState(initial);
  const [busy,   setBusy]   = useState(false);
  const [error,  setError]  = useState('');

  // Formulaire de règlement reçu
  const [showPay,  setShowPay]  = useState(false);
  const [amount,   setAmount]   = useState('');
  const [method,   setMethod]   = useState<SettlementMethod>('bank_transfer');
  const [payDate,  setPayDate]  = useState(new Date().toISOString().slice(0, 10));
  const [payRef,   setPayRef]   = useState('');

  // Formulaire de rejet
  const [rejectFor, setRejectFor] = useState<string | null>(null);
  const [reason,    setReason]    = useState('');
  const [partial,   setPartial]   = useState('');

  const remaining = Math.max(0, claim.totalClaimed - claim.totalSettled);

  const run = async (fn: () => Promise<{ claim: Claim }>) => {
    setBusy(true); setError('');
    try {
      const { claim: updated } = await fn();
      setClaim(updated);
      onChanged(updated);
      return true;
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Opération impossible.');
      return false;
    } finally { setBusy(false); }
  };

  const handleSettle = async () => {
    const value = Number(amount) || 0;
    if (value <= 0) return;
    if (await run(() => addSettlement(claim._id, {
      amount: value, date: payDate, method, reference: payRef.trim() || undefined,
    }))) {
      setShowPay(false); setAmount(''); setPayRef('');
    }
  };

  const handleReject = async () => {
    if (!rejectFor || !reason.trim()) return;
    if (await run(() => rejectClaimLine(claim._id, {
      invoiceId: rejectFor,
      reason: reason.trim(),
      acceptedAmount: partial ? Number(partial) : undefined,
    }))) {
      setRejectFor(null); setReason(''); setPartial('');
    }
  };

  const handleDelete = async () => {
    if (!await confirmDelete(`Supprimer le bordereau ${claim.claimNumber} ?`, 'Les factures redeviendront réclamables.')) return;
    setBusy(true);
    try {
      await deleteClaim(claim._id);
      onChanged(null);
      onClose();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Suppression impossible.');
      setBusy(false);
    }
  };

  const handleClose = async () => {
    const ok = await confirmAction({
      title: `Clôturer ${claim.claimNumber} ?`,
      text: `Le solde de ${fmtInt(remaining)} ${cur} sera considéré comme abandonné.`,
      confirmLabel: 'Clôturer',
    });
    if (ok) await run(() => closeClaim(claim._id, 'Clôture manuelle'));
  };

  const overdue = claim.dueDate && new Date(claim.dueDate) < new Date() && remaining > 0;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 16, width: 860, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
        {/* En-tête */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{claim.claimNumber}</span>
              <Badge tone={CLAIM_STATUS_TONE[claim.status]} size="sm">{CLAIM_STATUS_LABEL[claim.status]}</Badge>
              {overdue && <Badge tone="danger" size="sm" dot>Échéance dépassée</Badge>}
            </div>
            <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginTop: 4 }}>
              {claim.insurer?.name} · soins du {fmtDate(claim.periodFrom)} au {fmtDate(claim.periodTo)}
              {claim.submittedAt && ` · transmis le ${fmtDate(claim.submittedAt)}`}
              {claim.dueDate && ` · échéance ${fmtDate(claim.dueDate)}`}
            </div>
          </div>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4 }}>
            <Icon name="x" size={18} color="var(--neutral-400)"/>
          </button>
        </div>

        {/* Totaux */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
          <StatCard label="Réclamé"        value={`${fmtInt(claim.totalClaimed)} ${cur}`}  icon="file-text" color="var(--primary-600)"/>
          <StatCard label="Réglé"          value={`${fmtInt(claim.totalSettled)} ${cur}`}  icon="check-circle" color="#16a34a"/>
          <StatCard label="Reste à recevoir" value={`${fmtInt(remaining)} ${cur}`}         icon="clock" color={overdue ? 'var(--danger-600)' : 'var(--warning-600)'}/>
          {claim.totalRejected > 0 && (
            <StatCard label="Rejeté" value={`${fmtInt(claim.totalRejected)} ${cur}`} icon="x-circle" color="var(--danger-600)"
              sub="À recouvrer sur les patients"/>
          )}
        </div>

        {/* Lignes */}
        <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden', marginBottom: 18 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)' }}>
                <th style={thSt()}>Facture</th>
                <th style={thSt()}>Assuré</th>
                <th style={thSt()}>N° adhérent</th>
                <th style={thSt()}>État</th>
                <th style={thSt('right')}>Part organisme</th>
                <th style={thSt('right')}></th>
              </tr>
            </thead>
            <tbody>
              {claim.lines.map(l => (
                <React.Fragment key={l.invoice}>
                  <tr style={{ borderTop: '1px solid var(--neutral-100)' }}>
                    <td style={{ padding: '10px 14px', fontSize: 12.5, fontWeight: 700 }}>{l.invoiceNumber}</td>
                    <td style={{ padding: '10px 14px', fontSize: 12.5 }}>{l.patientName}</td>
                    <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--neutral-500)' }}>{l.memberId || '—'}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <Badge size="xs" tone={l.status === 'rejected' ? 'danger' : l.status === 'accepted' ? 'success' : 'neutral'}>
                        {LINE_STATUS_LABEL[l.status]}
                      </Badge>
                    </td>
                    <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: l.status === 'rejected' ? 'var(--danger-600)' : 'var(--neutral-900)', textDecoration: l.status === 'rejected' ? 'line-through' : 'none' }}>
                      {fmtInt(l.acceptedAmount ?? l.amount)} {cur}
                      {l.acceptedAmount != null && l.acceptedAmount < l.amount && (
                        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--warning-700)', textDecoration: 'none' }}>
                          réclamé {fmtInt(l.amount)} {cur}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                      {canWrite && claim.status !== 'draft' && l.status === 'pending' && (
                        <Button variant="ghost" size="xs" icon="x-circle" onClick={() => { setRejectFor(l.invoice); setReason(''); setPartial(''); }}>
                          Rejet
                        </Button>
                      )}
                    </td>
                  </tr>
                  {l.rejectionReason && (
                    <tr>
                      <td colSpan={6} style={{ padding: '0 14px 10px 14px', fontSize: 11.5, color: 'var(--neutral-500)' }}>
                        Motif : {l.rejectionReason}
                      </td>
                    </tr>
                  )}
                  {rejectFor === l.invoice && (
                    <tr>
                      <td colSpan={6} style={{ padding: '12px 14px', background: 'var(--danger-50)' }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                          <div style={{ flex: 2, minWidth: 200 }}>
                            <label style={labelSt}>MOTIF DU REJET</label>
                            <input value={reason} onChange={e => setReason(e.target.value)} style={inputSt}
                              placeholder="Acte hors convention, adhérent non à jour…"/>
                          </div>
                          <div style={{ flex: 1, minWidth: 140 }}>
                            <label style={labelSt}>MONTANT ACCORDÉ ({cur})</label>
                            <input type="number" min={0} max={l.amount} value={partial} onChange={e => setPartial(e.target.value)}
                              style={inputSt} placeholder="vide = rejet total"/>
                          </div>
                          <Button variant="danger" size="sm" loading={busy} disabled={busy || !reason.trim()} onClick={handleReject}>
                            Enregistrer
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setRejectFor(null)}>Annuler</Button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* Règlements */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 800 }}>Règlements reçus ({claim.settlements.length})</div>
            {canWrite && claim.status !== 'draft' && claim.status !== 'closed' && remaining > 0 && (
              <Button variant="secondary" size="xs" icon="plus" onClick={() => { setShowPay(v => !v); setAmount(String(remaining)); }}>
                Enregistrer un règlement
              </Button>
            )}
          </div>

          {showPay && (
            <div style={{ background: 'var(--neutral-50)', borderRadius: 12, padding: 14, marginBottom: 12, display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 130 }}>
                <label style={labelSt}>MONTANT ({cur})</label>
                <input type="number" min={1} max={remaining} value={amount} onChange={e => setAmount(e.target.value)} style={inputSt}/>
              </div>
              <div style={{ flex: 1, minWidth: 130 }}>
                <label style={labelSt}>MOYEN</label>
                <select value={method} onChange={e => setMethod(e.target.value as SettlementMethod)} style={inputSt}>
                  {(Object.keys(SETTLEMENT_METHOD_LABEL) as SettlementMethod[]).map(m => (
                    <option key={m} value={m}>{SETTLEMENT_METHOD_LABEL[m]}</option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 120 }}>
                <label style={labelSt}>DATE</label>
                <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} style={inputSt}/>
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <label style={labelSt}>RÉFÉRENCE</label>
                <input value={payRef} onChange={e => setPayRef(e.target.value)} style={inputSt} placeholder="N° de virement"/>
              </div>
              <Button variant="primary" size="sm" icon="check" loading={busy} disabled={busy || !amount} onClick={handleSettle}>
                Valider
              </Button>
            </div>
          )}

          {claim.settlements.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--neutral-400)' }}>Aucun règlement enregistré.</div>
          ) : claim.settlements.map((s, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--neutral-50)', fontSize: 12.5 }}>
              <div>
                <span style={{ color: 'var(--neutral-800)' }}>{fmtDate(s.date)} · {SETTLEMENT_METHOD_LABEL[s.method]}</span>
                {s.reference && <span style={{ color: 'var(--neutral-400)' }}> · {s.reference}</span>}
                {s.notes && <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{s.notes}</div>}
              </div>
              <span style={{ fontWeight: 800, color: 'var(--success-600)' }}>{fmtInt(s.amount)} {cur}</span>
            </div>
          ))}
        </div>

        {claim.notes && (
          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', fontStyle: 'italic', marginBottom: 18 }}>{claim.notes}</div>
        )}

        {error && <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '9px 12px', borderRadius: 8 }}>{error}</div>}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Button variant="ghost" icon="download" onClick={() => downloadClaimPdf(claim._id, claim.claimNumber)}>Bordereau PDF</Button>
          {canWrite && claim.status === 'draft' && (
            <>
              <Button variant="ghost" icon="trash" onClick={handleDelete} disabled={busy}>Supprimer</Button>
              <Button variant="primary" icon="send" loading={busy} onClick={() => run(() => submitClaim(claim._id))}>
                Transmettre à l'organisme
              </Button>
            </>
          )}
          {isAdmin && (claim.status === 'submitted' || claim.status === 'partial') && (
            <Button variant="secondary" icon="x-circle" onClick={handleClose} disabled={busy}>Clôturer</Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Assurances() {
  const perms       = usePermissions();
  const cur         = useCurrencySymbol();
  const { fmtDate } = useDateFormatter();

  const [tab, setTab] = useState<TabId>('organismes');

  const [insurers, setInsurers] = useState<Insurer[]>([]);
  const [claims,   setClaims]   = useState<Claim[]>([]);
  const [stats,    setStats]    = useState<InsuranceStats | null>(null);
  const [loading,  setLoading]  = useState(true);

  const [search,       setSearch]       = useState('');
  const [filterType,   setFilterType]   = useState('');
  const [claimStatus,  setClaimStatus]  = useState('');
  const [claimInsurer, setClaimInsurer] = useState('');

  const [editInsurer, setEditInsurer] = useState<Insurer | null>(null);
  const [showInsurerModal, setShowInsurerModal] = useState(false);
  const [showNewClaim, setShowNewClaim] = useState(false);
  const [openClaim,   setOpenClaim]   = useState<Claim | null>(null);

  // `isAdmin` reste pour les actions que le serveur réserve à l'admin
  // (suppression d'un organisme, clôture d'un bordereau).
  const isAdmin  = perms.isAdmin;
  const canWrite = perms.canWrite('assurances');

  const loadInsurers = useCallback(async () => {
    const { insurers: rows } = await getInsurers({ search: search || undefined, type: filterType || undefined });
    setInsurers(rows);
  }, [search, filterType]);

  const loadClaims = useCallback(async () => {
    const { claims: rows } = await getClaims({
      status: claimStatus || undefined,
      insurer: claimInsurer || undefined,
      limit: 50,
    });
    setClaims(rows);
  }, [claimStatus, claimInsurer]);

  const loadStats = useCallback(async () => {
    try { setStats(await getInsuranceStats()); } catch { /* stats non bloquantes */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try { await Promise.all([loadInsurers(), loadClaims(), loadStats()]); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadInsurers(); }, [loadInsurers]);
  useEffect(() => { loadClaims(); },   [loadClaims]);

  const handleDeleteInsurer = async (insurer: Insurer) => {
    const ok = await confirmAction({
      title: `Supprimer ${insurer.name} ?`,
      text: 'Si l\'organisme est déjà utilisé, il sera désactivé au lieu d\'être supprimé.',
      confirmLabel: 'Supprimer',
    });
    if (!ok) return;
    try {
      const res = await deleteInsurer(insurer._id);
      if (res.message) {
        await confirmAction({ title: 'Organisme désactivé', text: res.message, confirmLabel: 'Compris', danger: false });
      }
      await Promise.all([loadInsurers(), loadStats()]);
    } catch (e: any) {
      await confirmAction({ title: 'Suppression impossible', text: e?.response?.data?.message ?? 'Erreur.', confirmLabel: 'Fermer' });
    }
  };

  const exportInsurers = () => {
    exportCSV(
      csvFilename('organismes-payeurs'),
      ['Nom', 'Code', 'Type', 'Convention', 'Taux defaut', 'Delai (j)', 'Patients', 'Encours', 'Actif'],
      insurers.map(i => [
        i.name, i.code, INSURER_TYPE_SHORT[i.type], i.agreementNumber ?? '',
        i.defaultCoverage, i.paymentTermDays, i.patientsCount ?? 0, i.outstanding ?? 0,
        i.isActive ? 'oui' : 'non',
      ]),
    );
  };

  const exportClaims = () => {
    exportCSV(
      csvFilename('bordereaux'),
      ['Bordereau', 'Organisme', 'Periode', 'Factures', 'Reclame', 'Regle', 'Rejete', 'Solde', 'Statut', 'Echeance'],
      claims.map(c => [
        c.claimNumber, c.insurer?.name ?? '',
        `${fmtDate(c.periodFrom)} - ${fmtDate(c.periodTo)}`,
        c.lines.length, c.totalClaimed, c.totalSettled, c.totalRejected,
        Math.max(0, c.totalClaimed - c.totalSettled),
        CLAIM_STATUS_LABEL[c.status], c.dueDate ? fmtDate(c.dueDate) : '',
      ]),
    );
  };

  const insurerOptions = useMemo(() => insurers.map(i => ({ id: i._id, name: i.name })), [insurers]);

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
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Assurances & Mutuelles</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>Conventions, tiers payant et bordereaux de remboursement</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {tab === 'organismes' && insurers.length > 0 && (
            <Button variant="ghost" icon="download" onClick={exportInsurers}>Export CSV</Button>
          )}
          {tab === 'bordereaux' && claims.length > 0 && (
            <Button variant="ghost" icon="download" onClick={exportClaims}>Export CSV</Button>
          )}
          {canWrite && tab === 'organismes' && (
            <Button variant="primary" icon="plus" onClick={() => { setEditInsurer(null); setShowInsurerModal(true); }}>
              Nouvel organisme
            </Button>
          )}
          {canWrite && tab !== 'organismes' && (
            <Button variant="primary" icon="plus" onClick={() => setShowNewClaim(true)}>Nouveau bordereau</Button>
          )}
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding: '14px 28px 0', display: 'flex', gap: 10, flexWrap: 'wrap', flexShrink: 0 }}>
          <StatCard label="Parts à réclamer" value={fmtShort(stats.pendingAmount, cur)} icon="file-text" color="var(--warning-600)"
            sub={`${stats.pendingCount} facture${stats.pendingCount > 1 ? 's' : ''}`}/>
          <StatCard label="Encours organismes" value={fmtShort(stats.outstandingAmount, cur)} icon="clock" color="var(--primary-600)"
            sub={`${stats.openClaims} bordereau${stats.openClaims > 1 ? 'x' : ''} en cours`}/>
          <StatCard label="Dépassé l'échéance" value={fmtShort(stats.overdueAmount, cur)} icon="alert"
            color={stats.overdueAmount > 0 ? 'var(--danger-600)' : 'var(--neutral-400)'}/>
          <StatCard label="Pris en charge ce mois" value={fmtShort(stats.coveredThisMonth, cur)} icon="shield" color="#0D9488"
            sub={stats.rejectedAmount > 0 ? `${fmtInt(stats.rejectedAmount)} ${cur} rejetés` : undefined}/>
        </div>
      )}

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', marginTop: 10, flexShrink: 0 }}>
        {([
          ['organismes', `Organismes (${insurers.length})`],
          ['bordereaux', `Bordereaux (${claims.length})`],
          ['creances',   'Créances par organisme'],
        ] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === id ? 700 : 500, color: tab === id ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Organismes ── */}
      {tab === 'organismes' && (
        <>
          <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '10px 28px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, pointerEvents: 'none' }}/>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Nom, code, convention…"
                style={{ padding: '7px 12px 7px 30px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, width: 230 }}/>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {[{ v: '', l: 'Tous' }, { v: 'assurance', l: 'Assurances' }, { v: 'ipm', l: 'IPM' }, { v: 'mutuelle', l: 'Mutuelles' }, { v: 'etat', l: 'État' }].map(f => (
                <button key={f.v} onClick={() => setFilterType(f.v)}
                  style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${filterType === f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: filterType === f.v ? 'var(--primary-50)' : 'white', color: filterType === f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: filterType === f.v ? 700 : 500, cursor: 'pointer' }}>
                  {f.l}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px 28px' }}>
            {insurers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                <Icon name="shield" size={36} color="var(--neutral-300)"/>
                <div style={{ marginTop: 10, fontSize: 14 }}>Aucun organisme enregistré.</div>
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)' }}>
                      <th style={thSt()}>Organisme</th>
                      <th style={thSt()}>Type</th>
                      <th style={thSt()}>Couverture</th>
                      <th style={thSt('right')}>Délai</th>
                      <th style={thSt('right')}>Patients</th>
                      <th style={thSt('right')}>Encours</th>
                      <th style={thSt('right')}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {insurers.map(i => (
                      <tr key={i._id} style={{ borderTop: '1px solid var(--neutral-100)', opacity: i.isActive ? 1 : 0.55 }}>
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--neutral-900)', display: 'flex', alignItems: 'center', gap: 8 }}>
                            {i.name}
                            {!i.isActive && <Badge tone="neutral" size="xs">Inactif</Badge>}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
                            {i.code}{i.agreementNumber ? ` · ${i.agreementNumber}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '11px 14px' }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: TYPE_COLOR[i.type] }}>{INSURER_TYPE_SHORT[i.type]}</span>
                        </td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                          <strong style={{ color: 'var(--neutral-900)' }}>{i.defaultCoverage}%</strong> par défaut
                          {i.rules?.length > 0 && (
                            <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
                              {i.rules.length} règle{i.rules.length > 1 ? 's' : ''} par acte
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', color: 'var(--neutral-600)' }}>{i.paymentTermDays} j</td>
                        <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{i.patientsCount ?? 0}</td>
                        <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: (i.outstanding ?? 0) > 0 ? 'var(--warning-700)' : 'var(--neutral-400)' }}>
                          {fmtInt(i.outstanding ?? 0)} {cur}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {canWrite && (
                            <Button variant="ghost" size="xs" icon="edit" onClick={() => { setEditInsurer(i); setShowInsurerModal(true); }}>Modifier</Button>
                          )}
                          {isAdmin && (
                            <Button variant="ghost" size="xs" icon="trash" onClick={() => handleDeleteInsurer(i)}>Supprimer</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Bordereaux ── */}
      {tab === 'bordereaux' && (
        <>
          <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '10px 28px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
            <select value={claimInsurer} onChange={e => setClaimInsurer(e.target.value)}
              style={{ ...inputSt, width: 'auto', padding: '7px 10px', fontSize: 12.5 }}>
              <option value="">Tous les organismes</option>
              {insurerOptions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 5 }}>
              {[{ v: '', l: 'Tous' }, { v: 'draft', l: 'Brouillons' }, { v: 'submitted', l: 'Transmis' }, { v: 'partial', l: 'Partiels' }, { v: 'paid', l: 'Réglés' }].map(f => (
                <button key={f.v} onClick={() => setClaimStatus(f.v)}
                  style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${claimStatus === f.v ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: claimStatus === f.v ? 'var(--primary-50)' : 'white', color: claimStatus === f.v ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: claimStatus === f.v ? 700 : 500, cursor: 'pointer' }}>
                  {f.l}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '14px 28px 28px' }}>
            {claims.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
                <Icon name="file-text" size={36} color="var(--neutral-300)"/>
                <div style={{ marginTop: 10, fontSize: 14 }}>Aucun bordereau.</div>
                {canWrite && stats && stats.pendingAmount > 0 && (
                  <div style={{ marginTop: 8, fontSize: 13 }}>
                    {fmtInt(stats.pendingAmount)} {cur} de parts assureur attendent d'être réclamés.
                  </div>
                )}
              </div>
            ) : (
              <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--neutral-50)' }}>
                      <th style={thSt()}>Bordereau</th>
                      <th style={thSt()}>Organisme</th>
                      <th style={thSt()}>Période</th>
                      <th style={thSt('right')}>Factures</th>
                      <th style={thSt('right')}>Réclamé</th>
                      <th style={thSt('right')}>Réglé</th>
                      <th style={thSt('right')}>Solde</th>
                      <th style={thSt()}>Échéance</th>
                      <th style={thSt('right')}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.map(c => {
                      const balance = Math.max(0, c.totalClaimed - c.totalSettled);
                      const overdue = c.dueDate && new Date(c.dueDate) < new Date() && balance > 0;
                      return (
                        <tr key={c._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                          <td style={{ padding: '11px 14px' }}>
                            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{c.claimNumber}</div>
                            <Badge tone={CLAIM_STATUS_TONE[c.status]} size="xs">{CLAIM_STATUS_LABEL[c.status]}</Badge>
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5 }}>{c.insurer?.name ?? '—'}</td>
                          <td style={{ padding: '11px 14px', fontSize: 12, color: 'var(--neutral-600)' }}>
                            {fmtDate(c.periodFrom)} → {fmtDate(c.periodTo)}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{c.lines.length}</td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{fmtInt(c.totalClaimed)} {cur}</td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', color: c.totalSettled > 0 ? 'var(--success-600)' : 'var(--neutral-400)', fontWeight: c.totalSettled > 0 ? 700 : 400 }}>
                            {fmtInt(c.totalSettled)} {cur}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: balance > 0 ? 'var(--warning-700)' : 'var(--success-600)' }}>
                            {fmtInt(balance)} {cur}
                          </td>
                          <td style={{ padding: '11px 14px', fontSize: 12.5 }}>
                            {c.dueDate
                              ? <span style={{ color: overdue ? 'var(--danger-600)' : 'var(--neutral-600)', fontWeight: overdue ? 700 : 400 }}>{fmtDate(c.dueDate)}</span>
                              : <span style={{ color: 'var(--neutral-400)' }}>—</span>}
                          </td>
                          <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <Button variant="soft" size="xs" icon="eye" onClick={() => setOpenClaim(c)}>Ouvrir</Button>
                            <Button variant="ghost" size="xs" icon="download" onClick={() => downloadClaimPdf(c._id, c.claimNumber)}>PDF</Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Créances ── */}
      {tab === 'creances' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
          {!stats || stats.byInsurer.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
              <Icon name="check-circle" size={36} color="var(--success-400)"/>
              <div style={{ marginTop: 10, fontSize: 14 }}>Aucune créance en cours auprès des organismes.</div>
            </div>
          ) : (
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--neutral-50)' }}>
                    <th style={thSt()}>Organisme</th>
                    <th style={thSt('right')}>Bordereaux</th>
                    <th style={thSt('right')}>Réclamé</th>
                    <th style={thSt('right')}>Réglé</th>
                    <th style={thSt('right')}>Solde dû</th>
                    <th style={thSt('right')}>Dont échu</th>
                    <th style={thSt('right')}>Ancienneté</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byInsurer.map(row => (
                    <tr key={row.insurer?._id ?? row.insurer?.name} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{row.insurer?.name ?? '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
                          {row.insurer?.type ? INSURER_TYPE_SHORT[row.insurer.type] : ''}
                          {row.insurer?.paymentTermDays != null ? ` · délai ${row.insurer.paymentTermDays} j` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{row.claims}</td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right' }}>{fmtInt(row.claimed)} {cur}</td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', color: 'var(--success-600)' }}>{fmtInt(row.settled)} {cur}</td>
                      <td style={{ padding: '11px 14px', fontSize: 13, fontWeight: 800, textAlign: 'right', color: 'var(--warning-700)' }}>{fmtInt(row.balance)} {cur}</td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, textAlign: 'right', fontWeight: row.overdue > 0 ? 800 : 400, color: row.overdue > 0 ? 'var(--danger-600)' : 'var(--neutral-400)' }}>
                        {fmtInt(row.overdue)} {cur}
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right' }}>
                        <Badge size="xs" tone={row.oldestDays > 90 ? 'danger' : row.oldestDays > 45 ? 'warning' : 'neutral'}>
                          {row.oldestDays} j
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {stats && stats.rejectedAmount > 0 && (
            <div style={{ marginTop: 16, background: 'var(--danger-50)', borderRadius: 12, padding: '14px 18px', fontSize: 12.5, color: 'var(--danger-700)' }}>
              <strong>{fmtInt(stats.rejectedAmount)} {cur} rejetés</strong> par les organismes : ces montants sont à recouvrer
              auprès des patients. Les factures concernées portent la mention « Rejetée — à recouvrer ».
            </div>
          )}
        </div>
      )}

      {/* Modales */}
      {showInsurerModal && (
        <InsurerModal
          insurer={editInsurer}
          onClose={() => { setShowInsurerModal(false); setEditInsurer(null); }}
          onSaved={async () => {
            setShowInsurerModal(false); setEditInsurer(null);
            await Promise.all([loadInsurers(), loadStats()]);
          }}
        />
      )}
      {showNewClaim && (
        <NewClaimModal
          insurers={insurers}
          onClose={() => setShowNewClaim(false)}
          onCreated={async claim => {
            setShowNewClaim(false);
            await Promise.all([loadClaims(), loadStats()]);
            setTab('bordereaux');
            setOpenClaim(claim);
          }}
        />
      )}
      {openClaim && (
        <ClaimDetailModal
          claim={openClaim}
          canWrite={canWrite}
          isAdmin={isAdmin}
          onClose={() => setOpenClaim(null)}
          onChanged={async updated => {
            setOpenClaim(updated);
            await Promise.all([loadClaims(), loadStats()]);
          }}
        />
      )}
    </div>
  );
}
