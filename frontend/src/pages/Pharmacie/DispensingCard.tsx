import { useState } from 'react';
import { Badge } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useAuth } from '../../context/AuthContext';
import { useCurrencySymbol, useDateFormatter } from '../../context/SettingsContext';
import type { Dispensing } from '../../services/pharmacy';

export default function DispensingCard({ d, onCancel }: { d: Dispensing; onCancel: (id: string) => void }) {
  const { fmtDateTime } = useDateFormatter();
  const cur      = useCurrencySymbol();
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' ' + cur;
  const [expanded, setExpanded] = useState(false);
  const { user } = useAuth();
  return (
    <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.04)' }}>
      <div style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => setExpanded(p => !p)}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 800, background: 'var(--primary-50)', color: 'var(--primary-700)', padding: '2px 8px', borderRadius: 6 }}>{d.dispensingNumber}</span>
            <Badge tone={d.status === 'completed' ? 'success' : 'neutral'} size="xs">{d.status === 'completed' ? 'Dispensé' : 'Annulé'}</Badge>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{d.patient?.user?.firstName} {d.patient?.user?.lastName}</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
            {d.items.length} médicament{d.items.length > 1 ? 's' : ''} · {fmtDateTime(d.dispensedAt)} · {d.dispensedBy?.firstName} {d.dispensedBy?.lastName}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--primary-700)' }}>{fmtPrice(d.totalAmount)}</div>
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color="var(--neutral-400)"/>
        </div>
      </div>
      {expanded && (
        <div style={{ borderTop: '1px solid var(--neutral-50)', padding: '12px 18px' }}>
          <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--neutral-50)' }}>
                {['Médicament', 'Forme', 'Qté', 'P.U.', 'Total'].map(h => (
                  <th key={h} style={{ padding: '7px 10px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.04em' }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.items.map((item, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--neutral-50)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{item.drug?.name} {item.drug?.dosage}</td>
                  <td style={{ padding: '8px 10px', color: 'var(--neutral-500)' }}>{item.drug?.form}</td>
                  <td style={{ padding: '8px 10px' }}>{item.quantity} {item.drug?.unit}</td>
                  <td style={{ padding: '8px 10px' }}>{fmtPrice(item.unitPrice)}</td>
                  <td style={{ padding: '8px 10px', fontWeight: 700 }}>{fmtPrice(item.totalPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.notes && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>Note : {d.notes}</div>}
          {d.status === 'completed' && user?.role === 'admin' && (
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => onCancel(d._id)} style={{ fontSize: 12, color: 'var(--danger-600)', background: 'var(--danger-50)', border: '1px solid var(--danger-200)', borderRadius: 8, padding: '6px 14px', cursor: 'pointer' }}>
                Annuler la dispensation
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
