import { Badge } from '../../components/ui';
import Icon from '../../components/ui/Icon';
import { useDateFormatter } from '../../context/SettingsContext';
import type { LabRequest } from '../../services/laboratory';
import { STATUS_LABEL, STATUS_TONE, URGENCY_LABEL, URGENCY_TONE } from './shared';

export default function RequestCard({
  request, selected, onClick,
}: { request: LabRequest; selected: boolean; onClick: () => void }) {
  const { fmtDate } = useDateFormatter();
  const patName = `${request.patient.user.firstName} ${request.patient.user.lastName}`;
  const abnormCount = request.tests.filter(t => t.result?.isAbnormal).length;

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', gap: 14, padding: '14px 16px', borderRadius: 12, textAlign: 'left', width: '100%',
        background: selected ? 'var(--primary-50)' : 'white',
        border: `1.5px solid ${selected ? 'var(--primary-300)' : 'var(--neutral-100)'}`,
        cursor: 'pointer', transition: 'border-color 0.15s, background 0.15s',
        boxShadow: selected ? '0 0 0 2px var(--primary-100)' : '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      {/* Urgency dot */}
      <div style={{
        width: 42, height: 42, borderRadius: 11, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `var(--${URGENCY_TONE[request.urgency]}-50)`,
        color: `var(--${URGENCY_TONE[request.urgency]}-600)`,
      }}>
        <Icon name="flask" size={18}/>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
          <span style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 150 }}>{patName}</span>
          {request.urgency !== 'routine' && (
            <Badge tone={URGENCY_TONE[request.urgency] as never} size="xs">{URGENCY_LABEL[request.urgency]}</Badge>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {request.requestNumber} · {request.tests.length} analyse{request.tests.length > 1 ? 's' : ''}
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <Badge tone={STATUS_TONE[request.status] as never} size="xs">{STATUS_LABEL[request.status]}</Badge>
          {abnormCount > 0 && (
            <Badge tone="danger" size="xs" icon="alert">{abnormCount} anormaux</Badge>
          )}
        </div>
      </div>

      <div style={{ fontSize: 11, color: 'var(--neutral-400)', flexShrink: 0, alignSelf: 'flex-start', paddingTop: 2 }}>
        {fmtDate(request.createdAt)}
      </div>
    </button>
  );
}
