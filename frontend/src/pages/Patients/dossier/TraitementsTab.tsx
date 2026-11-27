import { Badge, Card } from '../../../components/ui';
import Icon from '../../../components/ui/Icon';
import type { Dispensing as DispensingRecord } from '../../../services/pharmacy';

/** Traitements délivrés par la pharmacie. Extrait de `PatientDossier` sans modification du rendu. */
interface Props {
  dispensings: DispensingRecord[];
  canEdit: boolean;
  fmtDate: (d?: string | Date | null) => string;
  onDispense: () => void;
}

export default function TraitementsTab({ dispensings, canEdit, fmtDate, onDispense }: Props) {
  const fmtPrice = (n: number) => new Intl.NumberFormat('fr-FR').format(n) + ' XOF';
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Traitements dispensés</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <span style={{ fontSize: 12, color: 'var(--neutral-500)', background: 'var(--neutral-100)', padding: '4px 10px', borderRadius: 20 }}>
            {dispensings.length} dispensation{dispensings.length > 1 ? 's' : ''}
          </span>
          {canEdit && (
            <button
              onClick={onDispense}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: 'var(--success-50)', border: '1.5px solid var(--success-200)', color: 'var(--success-700)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
              <Icon name="plus" size={12}/>Dispenser médicaments
            </button>
          )}
        </div>
      </div>
      {dispensings.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--neutral-400)' }}>Aucune dispensation enregistrée</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {dispensings.map(d => (
            <Card key={d._id} style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', background: 'var(--neutral-50)', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="package" size={14} color="var(--success-600)"/>
                  <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>{d.dispensingNumber}</span>
                  <Badge tone={d.status === 'completed' ? 'success' : 'neutral'} size="xs">{d.status === 'completed' ? 'Dispensé' : 'Annulé'}</Badge>
                </div>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', fontSize: 12, color: 'var(--neutral-500)' }}>
                  <span>{fmtDate(d.dispensedAt)}</span>
                  <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--success-700)' }}>{fmtPrice(d.totalAmount)}</span>
                </div>
              </div>
              <div style={{ padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {d.items.map((item, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <div>
                      <span style={{ fontWeight: 600 }}>{(item.drug as any)?.name ?? '—'} {(item.drug as any)?.dosage}</span>
                      <span style={{ color: 'var(--neutral-400)', marginLeft: 8 }}>{(item.drug as any)?.form}</span>
                    </div>
                    <div style={{ color: 'var(--neutral-600)' }}>
                      {item.quantity} × {fmtPrice(item.unitPrice)} = <strong>{fmtPrice(item.totalPrice)}</strong>
                    </div>
                  </div>
                ))}
                {d.notes && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--neutral-500)', fontStyle: 'italic' }}>Note : {d.notes}</div>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
