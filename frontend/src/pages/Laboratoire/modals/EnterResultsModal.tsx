import { useState } from 'react';
import { Button } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import { saveTestResults, type LabRequest, type TestResultInput } from '../../../services/laboratory';
import { CATEGORY_COLOR } from '../shared';

export default function EnterResultsModal({
  request,
  onClose,
  onSaved,
}: {
  request:  LabRequest;
  onClose:  () => void;
  onSaved:  (r: LabRequest) => void;
}) {
  const pendingTests = request.tests.map((t, i) => ({ ...t, index: i })).filter(t => t.status === 'pending');

  const [rows, setRows] = useState<Record<number, {
    value: string; numericValue: string; isAbnormal: boolean; flag: string; comment: string;
  }>>(
    Object.fromEntries(pendingTests.map(t => [t.index, { value: '', numericValue: '', isAbnormal: false, flag: '', comment: '' }]))
  );
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const handleSave = async () => {
    const results: TestResultInput[] = pendingTests
      .filter(t => rows[t.index]?.value?.trim())
      .map(t => ({
        testIndex:    t.index,
        value:        rows[t.index].value.trim(),
        numericValue: rows[t.index].numericValue ? parseFloat(rows[t.index].numericValue) : undefined,
        isAbnormal:   rows[t.index].isAbnormal,
        flag:         (rows[t.index].flag || undefined) as any,
        comment:      rows[t.index].comment.trim() || undefined,
      }));

    if (results.length === 0) { setError('Saisir au moins un résultat.'); return; }

    setSaving(true);
    try {
      const saved = await saveTestResults(request._id, results);
      onSaved(saved.request);
      onClose();
    } catch { setError('Erreur lors de la sauvegarde.'); }
    finally  { setSaving(false); }
  };

  const FLAGS = ['', 'H', 'HH', 'L', 'LL', 'POS', 'NEG'];

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 18, width: '100%', maxWidth: 640, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>

        {/* Header modal */}
        <div style={{ padding: '22px 24px 16px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--neutral-400)', letterSpacing: '0.06em' }}>SAISIE DES RÉSULTATS</div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>{request.requestNumber}</div>
            </div>
            <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 9, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14}/>
            </button>
          </div>
        </div>

        {/* Tests */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 24px' }}>
          {pendingTests.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--neutral-500)' }}>
              Tous les résultats ont déjà été saisis.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {pendingTests.map(item => {
                const t   = item.test;
                const row = rows[item.index] ?? { value: '', numericValue: '', isAbnormal: false, flag: '', comment: '' };
                const set = (k: keyof typeof row, v: string | boolean) =>
                  setRows(prev => ({ ...prev, [item.index]: { ...prev[item.index], [k]: v } }));

                return (
                  <div key={item.index} style={{ border: '1.5px solid var(--neutral-150)', borderRadius: 12, overflow: 'hidden' }}>
                    {/* Test header */}
                    <div style={{ padding: '12px 14px', background: 'var(--neutral-50)', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-100)`,
                        color: `var(--${CATEGORY_COLOR[t?.category ?? 'autre']}-600)`,
                      }}>
                        <Icon name="flask" size={14}/>
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>{t?.name}</div>
                        {t?.normalRange?.text && (
                          <div style={{ fontSize: 11, color: 'var(--neutral-500)' }}>Réf : {t.normalRange.text}</div>
                        )}
                      </div>
                      {t?.unit && (
                        <span style={{ marginLeft: 'auto', fontSize: 12, fontFamily: 'var(--font-mono)', background: 'var(--neutral-150)', padding: '3px 8px', borderRadius: 6, color: 'var(--neutral-600)' }}>
                          {t.unit}
                        </span>
                      )}
                    </div>

                    {/* Inputs */}
                    <div style={{ padding: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEUR DU RÉSULTAT *</label>
                        <input
                          value={row.value}
                          onChange={e => set('value', e.target.value)}
                          placeholder={`ex. 14.2 ${t?.unit ?? ''}`}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>VALEUR NUMÉRIQUE</label>
                        <input
                          type="number" value={row.numericValue}
                          onChange={e => set('numericValue', e.target.value)}
                          placeholder="optionnel"
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>FLAG</label>
                        <select
                          value={row.flag}
                          onChange={e => { set('flag', e.target.value); if (e.target.value && e.target.value !== '') set('isAbnormal', true); }}
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', background: 'white' }}
                        >
                          {FLAGS.map(f => <option key={f} value={f}>{f || '— Aucun —'}</option>)}
                        </select>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 22 }}>
                        <input
                          type="checkbox" id={`abn-${item.index}`}
                          checked={row.isAbnormal}
                          onChange={e => set('isAbnormal', e.target.checked)}
                          style={{ width: 16, height: 16 }}
                        />
                        <label htmlFor={`abn-${item.index}`} style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger-600)', cursor: 'pointer' }}>Anormal</label>
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', marginBottom: 5, display: 'block' }}>COMMENTAIRE</label>
                        <textarea
                          value={row.comment}
                          onChange={e => set('comment', e.target.value)}
                          rows={2}
                          placeholder="Observations, interprétation…"
                          style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, fontFamily: 'inherit', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {error && <div style={{ margin: '0 24px', padding: '10px 14px', background: 'var(--danger-50)', color: 'var(--danger-700)', borderRadius: 8, fontSize: 13 }}>{error}</div>}

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button variant="secondary" onClick={onClose} size="md">Annuler</Button>
          {pendingTests.length > 0 && (
            <Button variant="primary" onClick={handleSave} loading={saving} size="md">
              Enregistrer les résultats
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
