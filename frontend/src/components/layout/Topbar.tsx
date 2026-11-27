import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Icon, Button, Avatar } from '../ui';
import { useAuth } from '../../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  type AppNotification,
} from '../../services/notifications';

interface TopbarProps {
  title: string;
  subtitle?: string;
  compact?: boolean;
}

const NOTIF_ICON: Record<string, string> = {
  emergency_new:          '🚨',
  admission_request:      '🛏️',
  lab_result:             '🧪',
  appointment_new:        '📅',
  appointment_cancelled:  '❌',
  invoice_sent:           '📄',
  invoice_paid:           '✅',
  stock_low:              '⚠️',
  stock_expiring:         '🕐',
  transmission_urgent:    '📣',
  leave_requested:        '🗓️',
  leave_approved:         '✅',
  leave_rejected:         '🚫',
  death_declared:         '✝️',
  info:                   'ℹ️',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1)  return 'à l\'instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h}h`;
  return `il y a ${Math.floor(h / 24)}j`;
}

const Topbar: React.FC<TopbarProps> = ({ title, subtitle, compact = false }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [open,        setOpen]        = useState(false);
  const [items,       setItems]       = useState<AppNotification[]>([]);
  const [unread,      setUnread]      = useState(0);
  const [loading,     setLoading]     = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bellRef  = useRef<HTMLButtonElement>(null);

  const fetchCount = useCallback(async () => {
    try { setUnread(await getUnreadCount()); } catch { /* silent */ }
  }, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getNotifications({ limit: 20 });
      setItems(data.notifications);
      setUnread(data.unreadCount);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  // Poll unread count every 30 s
  useEffect(() => {
    fetchCount();
    const id = setInterval(fetchCount, 30_000);
    return () => clearInterval(id);
  }, [fetchCount]);

  // Load items when panel opens
  useEffect(() => {
    if (open) fetchItems();
  }, [open, fetchItems]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        panelRef.current && !panelRef.current.contains(e.target as Node) &&
        bellRef.current  && !bellRef.current.contains(e.target as Node)
      ) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleClickNotif = async (n: AppNotification) => {
    if (!n.read) {
      await markRead(n._id).catch(() => {});
      setItems(prev => prev.map(x => x._id === n._id ? { ...x, read: true } : x));
      setUnread(c => Math.max(0, c - 1));
    }
    if (n.link) { navigate(n.link); setOpen(false); }
  };

  const handleMarkAll = async () => {
    await markAllRead().catch(() => {});
    setItems(prev => prev.map(x => ({ ...x, read: true })));
    setUnread(0);
  };

  return (
    <header style={{
      height: 68, padding: '0 32px', background: 'white',
      borderBottom: '1px solid var(--neutral-100)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      flexShrink: 0, gap: 16,
    }}>
      <div style={{ minWidth: 0, flex: '0 1 auto' }}>
        {subtitle && (
          <div style={{ fontSize: 11, color: 'var(--neutral-500)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 2 }}>
            {subtitle}
          </div>
        )}
        <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', color: 'var(--neutral-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {!compact ? (
          <div
            onClick={() => window.dispatchEvent(new Event('medicare:search'))}
            style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--neutral-50)', borderRadius: 10, padding: '8px 14px', width: 280, cursor: 'text' }}
          >
            <Icon name="search" size={16} color="var(--neutral-500)" />
            <span style={{ flex: 1, fontSize: 13, color: 'var(--neutral-400)' }}>Rechercher patient, RDV…</span>
            <kbd style={{ fontSize: 10, color: 'var(--neutral-500)', background: 'white', padding: '2px 6px', borderRadius: 4, border: '1px solid var(--neutral-200)', fontFamily: 'var(--font-mono)' }}>⌘K</kbd>
          </div>
        ) : (
          <button
            onClick={() => window.dispatchEvent(new Event('medicare:search'))}
            style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--neutral-50)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="search" size={18} color="var(--neutral-700)" />
          </button>
        )}

        <Button variant="secondary" size="sm" icon="plus" onClick={() => navigate('/agenda')}>
          Nouveau RDV
        </Button>

        {/* Bell button */}
        <div style={{ position: 'relative' }}>
          <button
            ref={bellRef}
            onClick={() => setOpen(o => !o)}
            style={{ width: 40, height: 40, borderRadius: 10, background: open ? 'var(--neutral-100)' : 'var(--neutral-50)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer', position: 'relative' }}
          >
            <Icon name="bell" size={18} color="var(--neutral-700)" />
            {unread > 0 && (
              <span style={{
                position: 'absolute', top: 6, right: 6,
                minWidth: 16, height: 16, borderRadius: 8,
                background: 'var(--danger-500)', border: '2px solid white',
                fontSize: 9, fontWeight: 700, color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '0 3px', lineHeight: 1,
              }}>
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </button>

          {/* Notification panel */}
          {open && (
            <div
              ref={panelRef}
              style={{
                position: 'absolute', top: 48, right: 0, width: 360,
                background: 'white', borderRadius: 14, boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
                border: '1px solid var(--neutral-100)', zIndex: 1000, overflow: 'hidden',
              }}
            >
              {/* Panel header */}
              <div style={{ padding: '14px 16px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--neutral-100)' }}>
                <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--neutral-900)' }}>
                  Notifications {unread > 0 && <span style={{ background: 'var(--danger-500)', color: 'white', fontSize: 10, fontWeight: 700, borderRadius: 10, padding: '1px 6px', marginLeft: 6 }}>{unread}</span>}
                </span>
                {unread > 0 && (
                  <button onClick={handleMarkAll} style={{ fontSize: 12, color: 'var(--primary-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    Tout marquer lu
                  </button>
                )}
              </div>

              {/* Items */}
              <div style={{ maxHeight: 400, overflowY: 'auto' }}>
                {loading && (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--neutral-500)', fontSize: 13 }}>Chargement…</div>
                )}
                {!loading && items.length === 0 && (
                  <div style={{ padding: 32, textAlign: 'center' }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}>🔔</div>
                    <div style={{ fontSize: 13, color: 'var(--neutral-500)' }}>Aucune notification</div>
                  </div>
                )}
                {!loading && items.map(n => (
                  <button
                    key={n._id}
                    onClick={() => handleClickNotif(n)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'flex-start', gap: 10,
                      padding: '11px 16px', borderBottom: '1px solid var(--neutral-50)',
                      background: n.read ? 'white' : 'var(--primary-50)',
                      border: 'none', cursor: n.link ? 'pointer' : 'default',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ fontSize: 18, flexShrink: 0, marginTop: 1 }}>{NOTIF_ICON[n.type] ?? 'ℹ️'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: n.read ? 500 : 700, color: 'var(--neutral-900)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--neutral-600)', lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {n.message}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>{timeAgo(n.createdAt)}</div>
                    </div>
                    {!n.read && (
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--primary-500)', flexShrink: 0, marginTop: 6 }} />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {user && <Avatar name={user.fullName} size={40} status="online" />}
      </div>
    </header>
  );
};

export default Topbar;
