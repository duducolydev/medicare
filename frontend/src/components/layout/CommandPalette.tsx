import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { search, SearchResults } from '../../services/search';
import Icon from '../ui/Icon';

// ─── Types ───────────────────────────────────────────────────────────────────

type Category = 'patient' | 'doctor' | 'appointment' | 'drug' | 'invoice';

interface FlatResult {
  id:       string;
  flatIdx:  number;
  category: Category;
  title:    string;
  subtitle: string;
  icon:     string;
  route:    string;
  badge?:   string;
  badgeColor?: string;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

const RECENT_KEY = 'medicare_recent_searches';
const MAX_RECENT = 6;

const CAT_LABEL: Record<Category, string> = {
  patient:     'Patients',
  doctor:      'Médecins',
  appointment: 'Rendez-vous',
  drug:        'Médicaments',
  invoice:     'Factures',
};

const CAT_ORDER: Category[] = ['patient', 'doctor', 'appointment', 'drug', 'invoice'];

const STATUS_COLORS: Record<string, string> = {
  paid:      'var(--success-600)',
  sent:      'var(--primary-600)',
  draft:     'var(--neutral-500)',
  confirmed: 'var(--success-600)',
  pending:   'var(--warning-600)',
  completed: 'var(--primary-600)',
  cancelled: 'var(--neutral-400)',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function saveRecent(q: string) {
  try {
    const prev: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    const next = [q, ...prev.filter(s => s !== q)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

function getRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); }
  catch { return []; }
}

function flatten(results: SearchResults): FlatResult[] {
  const flat: FlatResult[] = [];
  let idx = 0;

  for (const p of results.patients) {
    flat.push({
      id: p._id, flatIdx: idx++, category: 'patient',
      title:    `${p.firstName} ${p.lastName}`,
      subtitle: p.email ?? '',
      icon:     'user',
      route:    '/patients',
      badge:    p.bloodGroup,
    });
  }
  for (const d of results.doctors) {
    flat.push({
      id: d._id, flatIdx: idx++, category: 'doctor',
      title:    `Dr. ${d.firstName} ${d.lastName}`,
      subtitle: d.department ? `${d.specialty} · ${d.department}` : d.specialty,
      icon:     'stethoscope',
      route:    '/staff',
      badge:    d.isAvailableNow ? 'Disponible' : undefined,
      badgeColor: 'var(--success-600)',
    });
  }
  for (const a of results.appointments) {
    flat.push({
      id: a._id, flatIdx: idx++, category: 'appointment',
      title:    a.motif,
      subtitle: `${a.patientName} · ${new Date(a.date).toLocaleDateString('fr-FR')} ${a.startTime}`,
      icon:     'calendar',
      route:    '/agenda',
      badge:    a.status,
      badgeColor: STATUS_COLORS[a.status],
    });
  }
  for (const d of results.drugs) {
    flat.push({
      id: d._id, flatIdx: idx++, category: 'drug',
      title:    `${d.name} ${d.dosage}`,
      subtitle: `${d.brandName} · ${d.form}`,
      icon:     'pill',
      route:    '/pharmacy',
      badge:    d.category,
    });
  }
  for (const inv of results.invoices) {
    flat.push({
      id: inv._id, flatIdx: idx++, category: 'invoice',
      title:    inv.invoiceNumber,
      subtitle: `${inv.patientName} · ${inv.totalAmount.toLocaleString('fr-FR')} FCFA`,
      icon:     'file-text',
      route:    '/billing',
      badge:    inv.status,
      badgeColor: STATUS_COLORS[inv.status],
    });
  }
  return flat;
}

// ─── Composant ───────────────────────────────────────────────────────────────

const CommandPalette: React.FC = () => {
  const navigate  = useNavigate();
  const [open, setOpen]             = useState(false);
  const [query, setQuery]           = useState('');
  const [results, setResults]       = useState<FlatResult[]>([]);
  const [loading, setLoading]       = useState(false);
  const [selIdx, setSelIdx]         = useState(0);
  const [recent, setRecent]         = useState<string[]>([]);
  const inputRef  = useRef<HTMLInputElement>(null);
  const listRef   = useRef<HTMLDivElement>(null);
  const timerRef  = useRef<ReturnType<typeof setTimeout>>();

  // ── Ouverture / fermeture ─────────────────────────────────────────────────

  const openPalette = useCallback(() => {
    setQuery('');
    setResults([]);
    setSelIdx(0);
    setRecent(getRecent());
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => setOpen(false), []);

  // Ctrl+K / ⌘K global
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(o => { if (!o) { setQuery(''); setResults([]); setSelIdx(0); setRecent(getRecent()); } return !o; });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Custom event depuis Topbar
  useEffect(() => {
    window.addEventListener('medicare:search', openPalette);
    return () => window.removeEventListener('medicare:search', openPalette);
  }, [openPalette]);

  // Focus input à l'ouverture
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  // ── Recherche avec debounce ───────────────────────────────────────────────

  useEffect(() => {
    clearTimeout(timerRef.current);
    if (!query.trim() || query.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try {
        const data = await search(query.trim());
        setResults(flatten(data));
        setSelIdx(0);
      } catch { /* silent */ }
      finally   { setLoading(false); }
    }, 200);
    return () => clearTimeout(timerRef.current);
  }, [query]);

  // ── Scroll vers l'item sélectionné ───────────────────────────────────────

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-flat="${selIdx}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selIdx]);

  // ── Navigation ────────────────────────────────────────────────────────────

  const goTo = useCallback((route: string) => {
    if (query.trim()) saveRecent(query.trim());
    closePalette();
    navigate(route);
  }, [query, navigate, closePalette]);

  // ── Clavier quand ouvert ─────────────────────────────────────────────────

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape')     { closePalette(); return; }
      if (!results.length) return;
      if (e.key === 'ArrowDown')  { e.preventDefault(); setSelIdx(i => Math.min(i + 1, results.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSelIdx(i => Math.max(i - 1, 0)); }
      else if (e.key === 'Enter') { e.preventDefault(); const r = results[selIdx]; if (r) goTo(r.route); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, selIdx, goTo, closePalette]);

  if (!open) return null;

  // ── Groupement par catégorie ──────────────────────────────────────────────

  const grouped = CAT_ORDER
    .map(cat => ({ cat, items: results.filter(r => r.category === cat) }))
    .filter(g => g.items.length > 0);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      onMouseDown={e => { if (e.target === e.currentTarget) closePalette(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(15,23,42,0.5)',
        backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        paddingTop: '11vh',
      }}
    >
      <div style={{
        width: '100%', maxWidth: 640, margin: '0 16px',
        background: 'white', borderRadius: 16,
        boxShadow: '0 32px 72px rgba(0,0,0,0.22), 0 0 0 1px rgba(0,0,0,0.05)',
        maxHeight: '72vh', display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
      }}>

        {/* ── Barre de recherche ── */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 20px',
          borderBottom: '1px solid var(--neutral-100)',
        }}>
          {loading ? (
            <span style={{
              width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
              border: '2px solid var(--primary-200)', borderTopColor: 'var(--primary-600)',
              animation: 'spin 0.65s linear infinite', display: 'inline-block',
            }} />
          ) : (
            <Icon name="search" size={18} style={{ color: 'var(--neutral-400)', flexShrink: 0 }} />
          )}

          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher patients, médecins, RDV, médicaments, factures…"
            style={{
              flex: 1, border: 'none', outline: 'none', background: 'transparent',
              fontSize: 15, color: 'var(--neutral-900)',
            }}
          />

          {query ? (
            <button
              onClick={() => setQuery('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--neutral-400)', padding: 2, display: 'flex', borderRadius: 4 }}
            >
              <Icon name="x" size={16} />
            </button>
          ) : (
            <kbd style={{
              padding: '2px 7px', borderRadius: 5, fontSize: 11,
              background: 'var(--neutral-50)', color: 'var(--neutral-400)',
              border: '1px solid var(--neutral-200)', fontFamily: 'inherit', flexShrink: 0,
            }}>Esc</kbd>
          )}
        </div>

        {/* ── Corps ── */}
        <div ref={listRef} style={{ flex: 1, overflowY: 'auto' }}>

          {/* Aucune saisie → recherches récentes */}
          {!query && recent.length > 0 && (
            <div style={{ padding: '10px 0 4px' }}>
              <SectionLabel>Recherches récentes</SectionLabel>
              {recent.map((r, i) => (
                <RecentItem key={i} label={r} onClick={() => setQuery(r)} />
              ))}
            </div>
          )}

          {/* Aucune saisie + pas d'historique */}
          {!query && recent.length === 0 && (
            <EmptyHint text="Tapez au moins 2 caractères pour rechercher" />
          )}

          {/* Saisie courte */}
          {query.length === 1 && (
            <EmptyHint text="Continuez à taper…" />
          )}

          {/* Résultats */}
          {query.length >= 2 && !loading && results.length === 0 && (
            <EmptyHint text={`Aucun résultat pour « ${query} »`} />
          )}

          {grouped.map(({ cat, items }) => (
            <div key={cat} style={{ padding: '8px 0 4px' }}>
              <SectionLabel>{CAT_LABEL[cat]}</SectionLabel>
              {items.map(item => (
                <ResultRow
                  key={item.id}
                  item={item}
                  selected={item.flatIdx === selIdx}
                  onHover={() => setSelIdx(item.flatIdx)}
                  onClick={() => goTo(item.route)}
                />
              ))}
            </div>
          ))}
        </div>

        {/* ── Pied de page ── */}
        <div style={{
          padding: '8px 20px', borderTop: '1px solid var(--neutral-100)',
          display: 'flex', gap: 16, fontSize: 11, color: 'var(--neutral-400)',
          flexShrink: 0,
        }}>
          {[['↑↓', 'naviguer'], ['↵', 'ouvrir'], ['Esc', 'fermer']].map(([key, label]) => (
            <span key={key}>
              <kbd style={{ padding: '1px 5px', border: '1px solid var(--neutral-200)', borderRadius: 4, background: 'var(--neutral-50)', fontFamily: 'inherit' }}>{key}</kbd>
              {' '}{label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

// ─── Sous-composants ─────────────────────────────────────────────────────────

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{
    padding: '2px 20px 6px',
    fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase',
    letterSpacing: '0.08em', color: 'var(--neutral-400)',
  }}>
    {children}
  </div>
);

const EmptyHint: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--neutral-400)', fontSize: 13 }}>
    {text}
  </div>
);

const RecentItem: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => {
  const [hov, setHov] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 10,
        width: '100%', padding: '8px 20px',
        background: hov ? 'var(--neutral-50)' : 'none',
        border: 'none', cursor: 'pointer', textAlign: 'left',
        color: 'var(--neutral-600)', fontSize: 13,
      }}
    >
      <Icon name="clock" size={14} style={{ color: 'var(--neutral-400)', flexShrink: 0 }} />
      {label}
    </button>
  );
};

const ResultRow: React.FC<{
  item:     FlatResult;
  selected: boolean;
  onHover:  () => void;
  onClick:  () => void;
}> = ({ item, selected, onHover, onClick }) => (
  <button
    data-flat={item.flatIdx}
    onClick={onClick}
    onMouseEnter={onHover}
    style={{
      display: 'flex', alignItems: 'center', gap: 12,
      width: '100%', padding: '9px 20px',
      background: selected ? 'var(--primary-50)' : 'none',
      borderLeft: `2px solid ${selected ? 'var(--primary-500)' : 'transparent'}`,
      border: 'none', borderLeftStyle: 'solid',
      borderLeftWidth: 2,
      borderLeftColor: selected ? 'var(--primary-500)' : 'transparent',
      cursor: 'pointer', textAlign: 'left',
      transition: 'background 0.08s',
    }}
  >
    {/* Icône catégorie */}
    <span style={{
      width: 34, height: 34, borderRadius: 9, flexShrink: 0,
      background: selected ? 'var(--primary-100)' : 'var(--neutral-100)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: selected ? 'var(--primary-600)' : 'var(--neutral-500)',
      transition: 'background 0.08s, color 0.08s',
    }}>
      <Icon name={item.icon} size={15} />
    </span>

    {/* Texte */}
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{
        display: 'block', fontSize: 14, fontWeight: 600,
        color: 'var(--neutral-900)',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {item.title}
      </span>
      <span style={{
        display: 'block', fontSize: 12, color: 'var(--neutral-500)', marginTop: 1,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {item.subtitle}
      </span>
    </span>

    {/* Badge optionnel */}
    {item.badge && (
      <span style={{
        fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 5,
        background: 'var(--neutral-100)',
        color: item.badgeColor ?? 'var(--neutral-600)',
        flexShrink: 0, whiteSpace: 'nowrap',
      }}>
        {item.badge}
      </span>
    )}

    <Icon name="chevron-right" size={13} style={{ color: 'var(--neutral-300)', flexShrink: 0 }} />
  </button>
);

export default CommandPalette;
