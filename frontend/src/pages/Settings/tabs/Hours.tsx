import React, { useState, useEffect } from 'react';
import { useSettings } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import Toggle from '../../../components/ui/Toggle';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';

const DAY_LABELS: Record<string, string> = {
  monday: 'Lundi', tuesday: 'Mardi', wednesday: 'Mercredi',
  thursday: 'Jeudi', friday: 'Vendredi', saturday: 'Samedi', sunday: 'Dimanche',
};
const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];

type DayHours = { day: string; open: string; close: string; isClosed: boolean };
type Toast = { type: 'success' | 'error'; msg: string } | null;

export default function TabHours() {
  const { settings, refresh } = useSettings();
  const [hours, setHours] = useState<DayHours[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (settings?.openingHours?.length) {
      const ordered = DAYS.map(d => settings.openingHours.find(h => h.day === d) ?? { day: d, open: '08:00', close: '17:00', isClosed: false });
      setHours(ordered);
    } else {
      setHours(DAYS.map(d => ({ day: d, open: d === 'sunday' ? '00:00' : '08:00', close: d === 'saturday' ? '13:00' : d === 'sunday' ? '00:00' : '17:00', isClosed: d === 'sunday' })));
    }
  }, [settings]);

  const setDay = (day: string, field: keyof DayHours, value: string | boolean) =>
    setHours(h => h.map(x => x.day === day ? { ...x, [field]: value } : x));

  const applyToAll = (source: DayHours) => {
    setHours(h => h.map(x => x.day === 'saturday' || x.day === 'sunday' ? x : { ...x, open: source.open, close: source.close }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings', { openingHours: hours });
      await refresh();
      setToast({ type: 'success', msg: 'Horaires enregistrés.' });
    } catch {
      setToast({ type: 'error', msg: 'Erreur lors de la sauvegarde.' });
    } finally {
      setSaving(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const openCount = hours.filter(h => !h.isClosed).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {toast && (
        <div style={{ padding: '12px 16px', borderRadius: 12, background: toast.type === 'success' ? 'var(--success-50)' : 'var(--danger-50)', border: `1px solid ${toast.type === 'success' ? 'var(--success-200)' : 'var(--danger-200)'}`, fontSize: 13.5, color: toast.type === 'success' ? 'var(--success-700)' : 'var(--danger-700)', display: 'flex', gap: 8 }}>
          <Icon name={toast.type === 'success' ? 'check-circle' : 'alert'} size={16} color="currentColor"/>{toast.msg}
        </div>
      )}

      <Card padding={20} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{openCount} jours d'ouverture / semaine</span>
          <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginTop: 2 }}>Utilisés pour l'agenda et les rappels automatiques</div>
        </div>
        <Button variant="primary" size="sm" icon="check" loading={saving} onClick={save}>Enregistrer</Button>
      </Card>

      <Card padding={0} style={{ overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr 1fr 80px 120px', padding: '10px 24px', fontSize: 11, fontWeight: 600, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase', borderBottom: '1px solid var(--neutral-100)', background: 'var(--neutral-50)' }}>
          <div>Jour</div><div>Ouverture</div><div>Fermeture</div><div>Fermé</div><div/>
        </div>

        {hours.map((h, i) => {
          const isWeekend = h.day === 'saturday' || h.day === 'sunday';
          return (
            <div key={h.day} style={{ display: 'grid', gridTemplateColumns: '160px 1fr 1fr 80px 120px', padding: '16px 24px', alignItems: 'center', borderBottom: i < hours.length - 1 ? '1px solid var(--neutral-100)' : 'none', background: h.isClosed ? 'var(--neutral-50)' : 'white', opacity: h.isClosed ? 0.6 : 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: h.isClosed ? 'var(--neutral-300)' : isWeekend ? 'var(--warning-500)' : 'var(--success-500)', flexShrink: 0 }}/>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--neutral-900)' }}>{DAY_LABELS[h.day]}</span>
              </div>
              <input type="time" value={h.open} disabled={h.isClosed}
                onChange={e => setDay(h.day, 'open', e.target.value)}
                style={{ width: 110, padding: '8px 12px', border: '1px solid var(--neutral-200)', borderRadius: 10, fontSize: 14, fontFamily: 'var(--font-mono)', fontWeight: 600, background: h.isClosed ? 'transparent' : 'white' }}/>
              <input type="time" value={h.close} disabled={h.isClosed}
                onChange={e => setDay(h.day, 'close', e.target.value)}
                style={{ width: 110, padding: '8px 12px', border: '1px solid var(--neutral-200)', borderRadius: 10, fontSize: 14, fontFamily: 'var(--font-mono)', fontWeight: 600, background: h.isClosed ? 'transparent' : 'white' }}/>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <Toggle checked={h.isClosed} onChange={v => setDay(h.day, 'isClosed', v)} size="sm"/>
              </div>
              {!h.isClosed && !isWeekend && (
                <button onClick={() => applyToAll(h)} style={{ fontSize: 11.5, color: 'var(--primary-700)', fontWeight: 600, textAlign: 'right' }}>
                  Appliquer à sem. →
                </button>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}
