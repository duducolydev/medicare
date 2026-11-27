import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Icon from '../components/ui/Icon';
import { useAuth } from '../context/AuthContext';
import { useDateFormatter } from '../context/SettingsContext';
import {
  getConversations, getOrCreateDirect, createGroup,
  getMessages, getAvailableUsers,
  type MsgConversation, type MsgMessage, type MsgUser,
} from '../services/messaging';
import { useMessagingSocket } from '../hooks/useMessagingSocket';

// ── Helpers ───────────────────────────────────────────────────────────────────

function getInitials(u: { firstName?: string; lastName?: string }) {
  const f = u.firstName?.[0] ?? '?';
  const l = u.lastName?.[0]  ?? '';
  return `${f}${l}`.toUpperCase();
}

function roleColor(role: string) {
  const map: Record<string, string> = { admin: '#1e40af', doctor: '#0d9488', staff: '#7c3aed' };
  return map[role] ?? '#64748b';
}

// ── Mini composants ───────────────────────────────────────────────────────────

const UserAvatar: React.FC<{ user: MsgUser; size?: number; online?: boolean }> = ({ user, size = 36, online }) => (
  <div style={{ position: 'relative', flexShrink: 0 }}>
    {user.avatar
      ? <img src={user.avatar} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }}/>
      : <div style={{ width: size, height: size, borderRadius: '50%', background: roleColor(user.role), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: size * 0.35 }}>{getInitials(user)}</div>
    }
    {online && <span style={{ position: 'absolute', bottom: 0, right: 0, width: 10, height: 10, borderRadius: '50%', background: '#22c55e', border: '2px solid white' }}/>}
  </div>
);

const GroupAvatar: React.FC<{ participants: MsgUser[]; size?: number }> = ({ participants, size = 36 }) => {
  const p = participants.slice(0, 2);
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      {p.map((u, i) => (
        <div key={u._id} style={{ position: 'absolute', width: size * 0.65, height: size * 0.65, borderRadius: '50%', background: roleColor(u.role), display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: size * 0.24, border: '2px solid white', top: i === 0 ? 0 : 'auto', bottom: i === 1 ? 0 : 'auto', left: i === 0 ? 0 : 'auto', right: i === 1 ? 0 : 'auto' }}>
          {getInitials(u)}
        </div>
      ))}
    </div>
  );
};

// ── Modale nouvelle conversation ──────────────────────────────────────────────

const NewConvModal: React.FC<{
  meId: string;
  onClose: () => void;
  onStart: (conv: MsgConversation) => void;
}> = ({ meId, onClose, onStart }) => {
  const [mode,     setMode]     = useState<'direct'|'group'>('direct');
  const [search,   setSearch]   = useState('');
  const [users,    setUsers]    = useState<MsgUser[]>([]);
  const [selected, setSelected] = useState<MsgUser[]>([]);
  const [groupName,setGroupName]= useState('');
  const [loading,  setLoading]  = useState(false);
  const [creating, setCreating] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout>>();

  const loadUsers = useCallback(async (q: string) => {
    setLoading(true);
    try { setUsers(await getAvailableUsers(q || undefined)); } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadUsers(''); }, [loadUsers]);

  useEffect(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => loadUsers(search), 300);
  }, [search, loadUsers]);

  const toggle = (u: MsgUser) => {
    if (mode === 'direct') { setSelected([u]); return; }
    setSelected(prev => prev.find(p => p._id === u._id) ? prev.filter(p => p._id !== u._id) : [...prev, u]);
  };

  const start = async () => {
    if (selected.length === 0) return;
    setCreating(true);
    try {
      let conv: MsgConversation;
      if (mode === 'direct') {
        conv = await getOrCreateDirect(selected[0]._id);
      } else {
        if (!groupName.trim()) return;
        conv = await createGroup(groupName.trim(), selected.map(u => u._id));
      }
      onStart(conv); onClose();
    } finally { setCreating(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
      <div style={{ background: 'white', borderRadius: 20, width: '100%', maxWidth: 460, maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Nouvelle conversation</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'var(--neutral-100)', borderRadius: 8, width: 30, height: 30, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={14}/>
          </button>
        </div>

        <div style={{ padding: '12px 22px 0' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            {([['direct','Message direct'],['group','Groupe']] as const).map(([m, l]) => (
              <button key={m} onClick={() => { setMode(m); setSelected([]); }} style={{ flex: 1, padding: '7px', borderRadius: 9, cursor: 'pointer', border: `1.5px solid ${mode===m ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: mode===m ? 'var(--primary-50)' : 'white', color: mode===m ? 'var(--primary-700)' : 'var(--neutral-600)', fontWeight: mode===m ? 700 : 500, fontSize: 13, fontFamily: 'inherit' }}>{l}</button>
            ))}
          </div>

          {mode === 'group' && (
            <input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="Nom du groupe" style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, marginBottom: 10, boxSizing: 'border-box' as const }}/>
          )}

          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un utilisateur…" style={{ width: '100%', padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const }}/>

          {selected.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {selected.map(u => (
                <span key={u._id} style={{ padding: '3px 10px', borderRadius: 20, background: 'var(--primary-50)', color: 'var(--primary-700)', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                  {u.firstName} {u.lastName}
                  <button onClick={() => toggle(u)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--primary-400)', padding: 0, lineHeight: 1, fontSize: 14 }}>×</button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '8px 22px' }}>
          {loading
            ? <p style={{ textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13, padding: '20px 0' }}>Chargement…</p>
            : users.filter(u => u._id !== meId).map(u => {
                const isSel = selected.some(s => s._id === u._id);
                return (
                  <button key={u._id} onClick={() => toggle(u)} style={{ width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${isSel ? 'var(--primary-300)' : 'transparent'}`, background: isSel ? 'var(--primary-50)' : 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, marginBottom: 2 }}>
                    <UserAvatar user={u} size={36}/>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--neutral-900)' }}>{u.firstName} {u.lastName}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>{u.position ?? u.role}</div>
                    </div>
                    {isSel && <Icon name="check-circle" size={16} color="var(--primary-600)"/>}
                  </button>
                );
              })
          }
        </div>

        <div style={{ padding: '12px 22px', borderTop: '1px solid var(--neutral-100)' }}>
          <button onClick={start} disabled={creating || selected.length === 0 || (mode === 'group' && !groupName.trim())} style={{ width: '100%', padding: '10px', borderRadius: 10, border: 'none', background: 'var(--primary-600)', color: 'white', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: selected.length === 0 ? 0.5 : 1, fontFamily: 'inherit' }}>
            {creating ? 'Création…' : mode === 'direct' ? 'Ouvrir la conversation' : `Créer le groupe (${selected.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Bulle de message ──────────────────────────────────────────────────────────

const MessageBubble: React.FC<{
  msg: MsgMessage; isMe: boolean; showAvatar: boolean; meId: string;
}> = ({ msg, isMe, showAvatar, meId }) => {
  const { fmtTime } = useDateFormatter();
  const isRead = msg.readBy.some(r => r.user !== meId);
  return (
    <div style={{ display: 'flex', flexDirection: isMe ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 8, marginBottom: 2 }}>
      {!isMe && showAvatar
        ? <UserAvatar user={msg.sender} size={28}/>
        : !isMe && <div style={{ width: 28, flexShrink: 0 }}/>
      }
      <div style={{ maxWidth: '70%', display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
        {!isMe && showAvatar && (
          <span style={{ fontSize: 11, color: 'var(--neutral-500)', marginBottom: 2, paddingLeft: 4 }}>
            {msg.sender.firstName} {msg.sender.lastName}
          </span>
        )}
        <div style={{ padding: '9px 13px', borderRadius: isMe ? '18px 18px 4px 18px' : '18px 18px 18px 4px', background: isMe ? 'var(--primary-600)' : 'var(--neutral-100)', color: isMe ? 'white' : 'var(--neutral-900)', fontSize: 13.5, lineHeight: 1.5, wordBreak: 'break-word', maxWidth: '100%' }}>
          {msg.deleted ? <em style={{ opacity: 0.6 }}>Message supprimé</em> : msg.content}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, paddingRight: isMe ? 2 : 0, paddingLeft: isMe ? 0 : 2 }}>
          <span style={{ fontSize: 10.5, color: 'var(--neutral-400)' }}>{fmtTime(msg.createdAt)}</span>
          {isMe && <span style={{ fontSize: 11, color: isRead ? '#22c55e' : 'var(--neutral-300)' }}>✓✓</span>}
        </div>
      </div>
    </div>
  );
};

// ── Fenêtre de chat ───────────────────────────────────────────────────────────

const ChatWindow: React.FC<{
  conv: MsgConversation;
  meId: string;
  messages: MsgMessage[];
  typingUsers: Map<string, { firstName: string; lastName: string }>;
  onSend: (content: string) => void;
  onTypingStart: () => void;
  onTypingStop: () => void;
  loadingMessages: boolean;
}> = ({ conv, meId, messages, typingUsers, onSend, onTypingStart, onTypingStop, loadingMessages }) => {
  const [text, setText]       = useState('');
  const messagesEnd            = useRef<HTMLDivElement>(null);
  const typingTimer            = useRef<ReturnType<typeof setTimeout>>();
  const isTyping               = useRef(false);

  useEffect(() => { messagesEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  const other = conv.type === 'direct' ? conv.participants.find(p => p._id !== meId) : null;
  const title = conv.type === 'group' ? conv.name : other ? `${other.firstName} ${other.lastName}` : '?';
  const sub   = conv.type === 'group' ? `${conv.participants.length} participants` : (other?.position ?? other?.role ?? '');

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    if (!isTyping.current) { isTyping.current = true; onTypingStart(); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { isTyping.current = false; onTypingStop(); }, 1500);
  };

  const handleSend = () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    clearTimeout(typingTimer.current);
    isTyping.current = false;
    onTypingStop();
    onSend(t);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const typingList = Array.from(typingUsers.entries());

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header conv */}
      <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', gap: 12, background: 'white', flexShrink: 0 }}>
        {conv.type === 'group'
          ? <GroupAvatar participants={conv.participants} size={40}/>
          : other && <UserAvatar user={other} size={40} online/>
        }
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, color: 'var(--neutral-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</div>
        </div>
        {conv.type === 'group' && (
          <div style={{ display: 'flex', gap: -6 }}>
            {conv.participants.slice(0,5).map((p,i) => (
              <div key={p._id} style={{ marginLeft: i > 0 ? -8 : 0, border: '2px solid white', borderRadius: '50%' }}>
                <UserAvatar user={p} size={26}/>
              </div>
            ))}
            {conv.participants.length > 5 && <span style={{ fontSize: 11, color: 'var(--neutral-500)', marginLeft: 6, alignSelf: 'center' }}>+{conv.participants.length - 5}</span>}
          </div>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {loadingMessages
          ? <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)' }}>Chargement…</div>
          : messages.length === 0
            ? <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--neutral-400)', fontSize: 13 }}>
                <Icon name="message-circle" size={36} color="var(--neutral-200)"/>
                <p style={{ marginTop: 10 }}>Commencez la conversation !</p>
              </div>
            : messages.map((msg, i) => (
                <MessageBubble
                  key={msg._id}
                  msg={msg}
                  isMe={msg.sender._id === meId}
                  showAvatar={i === 0 || messages[i-1]?.sender._id !== msg.sender._id}
                  meId={meId}
                />
              ))
        }
        {/* Indicateur frappe */}
        {typingList.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 36 }}>
            <div style={{ padding: '8px 13px', borderRadius: '18px 18px 18px 4px', background: 'var(--neutral-100)', display: 'flex', gap: 4, alignItems: 'center' }}>
              {[0,1,2].map(i => (
                <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--neutral-400)', animation: `bounce 1s ${i * 0.15}s infinite` }}/>
              ))}
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--neutral-400)' }}>
              {typingList[0][1].firstName} écrit…
            </span>
          </div>
        )}
        <div ref={messagesEnd}/>
      </div>

      {/* Saisie */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--neutral-100)', background: 'white', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', background: 'var(--neutral-50)', borderRadius: 14, padding: '8px 12px', border: '1.5px solid var(--neutral-200)' }}>
          <textarea
            value={text}
            onChange={handleChange}
            onKeyDown={handleKey}
            placeholder="Écrire un message… (Entrée pour envoyer, Maj+Entrée pour saut de ligne)"
            rows={1}
            style={{ flex: 1, border: 'none', background: 'transparent', resize: 'none', fontSize: 14, lineHeight: 1.5, outline: 'none', fontFamily: 'inherit', maxHeight: 120, overflowY: 'auto' }}
          />
          <button onClick={handleSend} disabled={!text.trim()} style={{ width: 36, height: 36, borderRadius: 10, border: 'none', background: text.trim() ? 'var(--primary-600)' : 'var(--neutral-200)', cursor: text.trim() ? 'pointer' : 'default', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'background 0.15s' }}>
            <Icon name="send" size={16} color={text.trim() ? 'white' : 'var(--neutral-400)'}/>
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Page principale ───────────────────────────────────────────────────────────

export default function Messagerie() {
  const { fmtDate, fmtTime } = useDateFormatter();
  const relativeTime = (d: string) => {
    const date = new Date(d);
    const diff = new Date().getDate() - date.getDate();
    if (diff === 0) return fmtTime(date);
    if (diff === 1) return 'Hier';
    return fmtDate(date);
  };
  const { user, token } = useAuth();
  const meId = user?._id ?? '';

  const [conversations, setConversations]   = useState<MsgConversation[]>([]);
  const [activeConvId,  setActiveConvId]    = useState<string | null>(null);
  const [messages,      setMessages]        = useState<MsgMessage[]>([]);
  const [loadingConvs,  setLoadingConvs]    = useState(true);
  const [loadingMsgs,   setLoadingMsgs]     = useState(false);
  const [showNewModal,  setShowNewModal]    = useState(false);
  const [search,        setSearch]          = useState('');
  const [typingUsers,   setTypingUsers]     = useState<Map<string, { firstName: string; lastName: string }>>(new Map());
  const typingTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const activeConv = conversations.find(c => c._id === activeConvId) ?? null;

  // ── Socket callbacks ────────────────────────────────────────────────────────

  const handleNewMessage = useCallback((conversationId: string, message: MsgMessage) => {
    if (conversationId === activeConvId) {
      setMessages(prev => {
        if (prev.some(m => m._id === message._id)) return prev;
        return [...prev, message];
      });
    }
    setConversations(prev => prev.map(c => c._id === conversationId
      ? {
          ...c,
          lastMessage:  { _id: message._id, content: message.content, sender: message.sender._id, createdAt: message.createdAt, deleted: message.deleted },
          lastActivity: message.createdAt,
          unreadCount:  c._id === activeConvId ? 0 : c.unreadCount + 1,
        }
      : c
    ).sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime()));
  }, [activeConvId]);

  const handleConvUpdated = useCallback((conv: MsgConversation) => {
    setConversations(prev => {
      const exists = prev.some(c => c._id === conv._id);
      const updated = exists ? prev.map(c => c._id === conv._id ? { ...c, ...conv } : c) : [conv, ...prev];
      return updated.sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime());
    });
  }, []);

  const handleUserTyping = useCallback((conversationId: string, userId: string, userInfo: { firstName: string; lastName: string }) => {
    if (conversationId !== activeConvId || userId === meId) return;
    setTypingUsers(prev => new Map(prev).set(userId, userInfo));
    const old = typingTimers.current.get(userId);
    if (old) clearTimeout(old);
    typingTimers.current.set(userId, setTimeout(() => {
      setTypingUsers(prev => { const m = new Map(prev); m.delete(userId); return m; });
    }, 3000));
  }, [activeConvId, meId]);

  const handleUserStoppedTyping = useCallback((conversationId: string, userId: string) => {
    if (conversationId !== activeConvId) return;
    setTypingUsers(prev => { const m = new Map(prev); m.delete(userId); return m; });
  }, [activeConvId]);

  const { sendMessage, markRead, emitTypingStart, emitTypingStop, joinConversation } = useMessagingSocket(
    token ?? null,
    { onNewMessage: handleNewMessage, onConversationUpdated: handleConvUpdated, onUserTyping: handleUserTyping, onUserStoppedTyping: handleUserStoppedTyping }
  );

  // ── Chargement initial ──────────────────────────────────────────────────────

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try { setConversations(await getConversations()); } finally { setLoadingConvs(false); }
  }, []);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // ── Ouverture d'une conversation ────────────────────────────────────────────

  const openConversation = useCallback(async (convId: string) => {
    setActiveConvId(convId);
    setMessages([]);
    setTypingUsers(new Map());
    setLoadingMsgs(true);
    try {
      const msgs = await getMessages(convId);
      // Fusionner avec les messages arrivés via socket pendant le chargement HTTP
      setMessages(prev => {
        const httpIds = new Set(msgs.map(m => m._id));
        return [...msgs, ...prev.filter(m => !httpIds.has(m._id))];
      });
      markRead(convId);
      setConversations(prev => prev.map(c => c._id === convId ? { ...c, unreadCount: 0 } : c));
    } finally { setLoadingMsgs(false); }
  }, [markRead]);

  // ── Envoi d'un message ──────────────────────────────────────────────────────

  const handleSend = useCallback(async (content: string) => {
    if (!activeConvId) return;
    // Le serveur broadcast new_message à toute la room (émetteur inclus) — pas d'ajout local ici
    await sendMessage(activeConvId, content);
  }, [activeConvId, sendMessage]);

  // ── Nouvelle conversation ───────────────────────────────────────────────────

  const handleNewConv = useCallback((conv: MsgConversation) => {
    joinConversation(conv._id);
    setConversations(prev => {
      const exists = prev.some(c => c._id === conv._id);
      return exists ? prev : [{ ...conv, unreadCount: 0 }, ...prev];
    });
    openConversation(conv._id);
  }, [joinConversation, openConversation]);

  // ── Filtrage ────────────────────────────────────────────────────────────────

  const filteredConvs = useMemo(() => {
    if (!search.trim()) return conversations;
    const q = search.toLowerCase();
    return conversations.filter(c => {
      if (c.type === 'group') return c.name?.toLowerCase().includes(q);
      const other = c.participants.find(p => p._id !== meId);
      return other && `${other.firstName} ${other.lastName}`.toLowerCase().includes(q);
    });
  }, [conversations, search, meId]);

  const totalUnread = conversations.reduce((s, c) => s + c.unreadCount, 0);

  const getConvTitle = (c: MsgConversation) => {
    if (c.type === 'group') return c.name ?? 'Groupe';
    const other = c.participants.find(p => p._id !== meId);
    return other ? `${other.firstName} ${other.lastName}` : '?';
  };
  const getConvOther = (c: MsgConversation) => c.participants.find(p => p._id !== meId);

  return (
    <div style={{ flex: 1, display: 'flex', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      {/* ── Panel gauche : liste des conversations ── */}
      <div style={{ width: 320, flexShrink: 0, display: 'flex', flexDirection: 'column', background: 'white', borderRight: '1px solid var(--neutral-100)' }}>
        {/* Header */}
        <div style={{ padding: '16px 18px 10px', borderBottom: '1px solid var(--neutral-100)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: 'var(--neutral-900)' }}>Messages</h2>
              {totalUnread > 0 && (
                <span style={{ padding: '2px 7px', borderRadius: 10, background: 'var(--primary-600)', color: 'white', fontSize: 11, fontWeight: 700 }}>{totalUnread}</span>
              )}
            </div>
            <button onClick={() => setShowNewModal(true)} title="Nouvelle conversation" style={{ width: 32, height: 32, borderRadius: 9, border: 'none', background: 'var(--primary-50)', color: 'var(--primary-600)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="edit" size={15} color="var(--primary-600)"/>
            </button>
          </div>
          <div style={{ position: 'relative' }}>
            <Icon name="search" size={14} color="var(--neutral-400)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' } as React.CSSProperties}/>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…" style={{ width: '100%', padding: '7px 12px 7px 32px', borderRadius: 9, border: '1.5px solid var(--neutral-200)', fontSize: 13, boxSizing: 'border-box' as const, background: 'var(--neutral-50)' }}/>
          </div>
        </div>

        {/* Liste */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          {loadingConvs
            ? <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>Chargement…</div>
            : filteredConvs.length === 0
              ? <div style={{ padding: '40px 18px', textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>
                  <Icon name="message-circle" size={32} color="var(--neutral-200)"/>
                  <p style={{ marginTop: 10 }}>Aucune conversation. Commencez-en une !</p>
                  <button onClick={() => setShowNewModal(true)} style={{ marginTop: 8, padding: '8px 16px', borderRadius: 9, border: 'none', background: 'var(--primary-600)', color: 'white', fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>Nouvelle conversation</button>
                </div>
              : filteredConvs.map(c => {
                  const isActive = c._id === activeConvId;
                  const other    = getConvOther(c);
                  const title    = getConvTitle(c);
                  const lastTxt  = c.lastMessage ? (c.lastMessage.deleted ? 'Message supprimé' : c.lastMessage.content) : 'Aucun message';
                  return (
                    <button key={c._id} onClick={() => openConversation(c._id)} style={{ width: '100%', textAlign: 'left', padding: '11px 16px', border: 'none', background: isActive ? 'var(--primary-50)' : 'transparent', borderLeft: isActive ? '3px solid var(--primary-600)' : '3px solid transparent', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center' }}>
                      {c.type === 'group'
                        ? <GroupAvatar participants={c.participants} size={42}/>
                        : other && <UserAvatar user={other} size={42} online/>
                      }
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
                          <span style={{ fontWeight: c.unreadCount > 0 ? 700 : 600, fontSize: 13.5, color: 'var(--neutral-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '65%' }}>{title}</span>
                          {c.lastMessage && <span style={{ fontSize: 11, color: 'var(--neutral-400)', flexShrink: 0 }}>{relativeTime(c.lastActivity)}</span>}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 12.5, color: c.unreadCount > 0 ? 'var(--neutral-700)' : 'var(--neutral-400)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, fontWeight: c.unreadCount > 0 ? 600 : 400 }}>
                            {lastTxt.slice(0, 45)}{lastTxt.length > 45 ? '…' : ''}
                          </span>
                          {c.unreadCount > 0 && (
                            <span style={{ marginLeft: 8, padding: '1px 7px', borderRadius: 10, background: 'var(--primary-600)', color: 'white', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{c.unreadCount}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
          }
        </div>
      </div>

      {/* ── Panel droit : fenêtre de chat ── */}
      {activeConv
        ? <ChatWindow
            conv={activeConv}
            meId={meId}
            messages={messages}
            typingUsers={typingUsers}
            onSend={handleSend}
            onTypingStart={() => emitTypingStart(activeConvId!)}
            onTypingStop={() => emitTypingStop(activeConvId!)}
            loadingMessages={loadingMsgs}
          />
        : <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'var(--neutral-400)' }}>
            <Icon name="message-circle" size={56} color="var(--neutral-200)"/>
            <p style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>Sélectionnez une conversation</p>
            <p style={{ fontSize: 13, margin: 0 }}>ou démarrez-en une nouvelle</p>
            <button onClick={() => setShowNewModal(true)} style={{ marginTop: 8, padding: '10px 20px', borderRadius: 10, border: 'none', background: 'var(--primary-600)', color: 'white', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>
              Nouvelle conversation
            </button>
          </div>
      }

      {showNewModal && <NewConvModal meId={meId} onClose={() => setShowNewModal(false)} onStart={handleNewConv}/>}

      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  );
}
