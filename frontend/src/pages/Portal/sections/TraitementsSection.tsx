import { useState, useEffect } from 'react';
import { usePatientAuth } from '../../../context/PatientAuthContext';
import { useDateFormatter, useCurrencySymbol } from '../../../context/SettingsContext';
import { getPatientDispensings, type Dispensing as DispensingPortal } from '../../../services/pharmacy';

export default function TraitementsSection() {
  const { fmtDate } = useDateFormatter();
  const cur = useCurrencySymbol();
  const { profile } = usePatientAuth();
  const [dispensings, setDispensings] = useState<DispensingPortal[]>([]);
  const [loading,     setLoading]     = useState(true);

  useEffect(() => {
    if (!profile?._id) return;
    getPatientDispensings(profile._id)
      .then(r => setDispensings(r.dispensings))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [profile?._id]);

  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;

  if (loading) return <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{Array.from({ length: 3 }).map((_,i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 14 }}/>)}</div>;

  if (!dispensings.length) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>💊</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>Aucun traitement dispensé</div>
        <div style={{ fontSize: 14 }}>Vos dispensations de médicaments apparaîtront ici.</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {dispensings.map(d => (
        <div key={d._id} style={{ background: 'white', borderRadius: 16, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}>
          <div style={{ padding: '14px 18px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--success-100)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: 18 }}>💊</span>
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{fmtDate(d.dispensedAt)}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontFamily: 'var(--font-mono)' }}>{d.dispensingNumber}</div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--success-700)' }}>{fmtPrice(d.totalAmount)}</div>
              <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>{d.items.length} médicament{d.items.length > 1 ? 's' : ''}</div>
            </div>
          </div>
          <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {d.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: 'var(--neutral-50)', borderRadius: 10 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{(item.drug as any)?.name} {(item.drug as any)?.dosage}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--neutral-400)', textTransform: 'capitalize' }}>{(item.drug as any)?.form} · {(item.drug as any)?.brandName}</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)' }}>{item.quantity} {(item.drug as any)?.unit} · {fmtPrice(item.totalPrice)}</div>
              </div>
            ))}
            {d.notes && <div style={{ fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic', padding: '4px 12px' }}>📝 {d.notes}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Contenu du portail (une fois connecté) ───────────────────────────────────
