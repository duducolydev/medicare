import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon, Button, Logo } from '../components/ui';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { LandingBlogPost, fetchBlogPosts } from '../services/landing';

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  'Cardiologie':   { bg: 'var(--error-50)',   text: 'var(--error-700)'   },
  'Pédiatrie':     { bg: 'var(--success-50)', text: 'var(--success-700)' },
  'Prévention':    { bg: 'var(--sky-50)',      text: 'var(--sky-700)'     },
  'Urgences':      { bg: 'var(--warning-50)', text: 'var(--warning-700)' },
  'Gynécologie':   { bg: 'var(--accent-50)',  text: 'var(--accent)'      },
  'Neurologie':    { bg: 'var(--primary-50)', text: 'var(--primary-700)' },
};

function categoryStyle(cat: string) {
  return CATEGORY_COLORS[cat] ?? { bg: 'var(--neutral-100)', text: 'var(--neutral-700)' };
}

export default function Blog() {
  const navigate  = useNavigate();
  const { settings } = useSettings();

  const [posts, setPosts]           = useState<LandingBlogPost[]>([]);
  const [loading, setLoading]       = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>('Tous');
  const [search, setSearch]         = useState('');

  const { isAuthenticated } = useAuth();

  const structureName = settings?.structureName ?? 'MediCare';
  const logoSrc       = settings?.logo ?? '';
  const phone1        = settings?.phones?.[0] ?? '+221 33 822 14 00';
  const hasPortal     = settings?.modules?.portailPatient !== false;
  const loginPath     = isAuthenticated ? '/dashboard' : '/login';

  useEffect(() => {
    fetchBlogPosts()
      .then(setPosts)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const categories = ['Tous', ...Array.from(new Set(posts.map(p => p.category))).sort()];

  const filtered = posts.filter(p => {
    const matchCat = activeCategory === 'Tous' || p.category === activeCategory;
    const matchSearch = !search || p.title.toLowerCase().includes(search.toLowerCase()) || p.excerpt.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div style={{ background: 'white', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

      {/* ── Top bar ── */}
      <div style={{ background: 'var(--primary-900)', color: 'white', padding: '8px 0', fontSize: 12.5, fontWeight: 500, flexShrink: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="phone" size={12}/> {phone1}
          </span>
          <button onClick={() => navigate(loginPath)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.75)', fontSize: 12.5, fontWeight: 500 }}
            onMouseEnter={e => (e.currentTarget.style.color = 'white')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
          >
            <Icon name="user" size={12}/> Mon espace personnel
          </button>
        </div>
      </div>

      {/* ── Nav ── */}
      <nav style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 0', position: 'sticky', top: 0, zIndex: 50, flexShrink: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button onClick={() => navigate('/')} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <Logo src={logoSrc} name={structureName}/>
          </button>
          <div style={{ display: 'flex', gap: 32, alignItems: 'center' }}>
            {[
              { label: 'Accueil',      anchor: '/' },
              { label: 'Services',     anchor: '/#services' },
              { label: 'Médecins',     anchor: '/#medecins' },
              { label: 'Départements', anchor: '/#departements' },
              { label: 'À propos',     anchor: '/#apropos' },
              { label: 'Blog',         anchor: '/blog' },
            ].map((l) => (
              <a key={l.label}
                href={l.anchor}
                onClick={e => { e.preventDefault(); navigate(l.anchor); }}
                style={{ fontSize: 14, fontWeight: l.anchor === '/blog' ? 600 : 500, color: l.anchor === '/blog' ? 'var(--primary-700)' : 'var(--neutral-700)', textDecoration: 'none', transition: 'color 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--primary-700)')}
                onMouseLeave={e => (e.currentTarget.style.color = l.anchor === '/blog' ? 'var(--primary-700)' : 'var(--neutral-700)')}
              >{l.label}</a>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {hasPortal && (
              <Button variant="ghost" size="sm" icon="user" onClick={() => navigate('/portal')}>Espace patient</Button>
            )}
            {hasPortal && <div style={{ width: 1, height: 20, background: 'var(--neutral-200)' }}/>}
            <Button variant="secondary" size="sm" icon="stethoscope" onClick={() => navigate(loginPath)}>Connexion</Button>
            {hasPortal && (
              <Button variant="primary" size="sm" iconRight="arrow-right" onClick={() => navigate('/portal')}>Prendre RDV</Button>
            )}
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section style={{ background: 'linear-gradient(135deg, var(--primary-900) 0%, var(--primary-700) 100%)', color: 'white', padding: '64px 0 80px', position: 'relative', overflow: 'hidden', flexShrink: 0 }}>
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.06 }}>
          <defs><pattern id="hex-blog" width="40" height="46" patternUnits="userSpaceOnUse"><polygon points="20,2 38,12 38,34 20,44 2,34 2,12" fill="none" stroke="white" strokeWidth="1"/></pattern></defs>
          <rect width="100%" height="100%" fill="url(#hex-blog)"/>
        </svg>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', position: 'relative', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 20, padding: '6px 16px', fontSize: 12.5, fontWeight: 600, color: 'var(--teal-200)', marginBottom: 20 }}>
            <Icon name="file-text" size={14}/> BLOG SANTÉ
          </div>
          <h1 style={{ margin: '0 0 16px', fontSize: 52, fontWeight: 800, letterSpacing: '-0.025em', color: 'white' }}>
            Actualités & conseils médicaux
          </h1>
          <p style={{ margin: '0 auto 36px', fontSize: 16, color: 'rgba(255,255,255,0.72)', maxWidth: 520, lineHeight: 1.6 }}>
            Restez informé avec les dernières actualités médicales, conseils de santé et innovations de notre équipe.
          </p>
          {/* Search */}
          <div style={{ maxWidth: 480, margin: '0 auto', position: 'relative' }}>
            <Icon name="search" size={16} color="var(--neutral-400)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}/>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un article…"
              style={{ width: '100%', padding: '13px 14px 13px 44px', borderRadius: 12, border: 'none', fontSize: 14.5, outline: 'none', boxSizing: 'border-box', boxShadow: 'var(--shadow-lg)' }}
            />
          </div>
        </div>
      </section>

      {/* ── Contenu ── */}
      <div style={{ flex: 1, background: 'var(--neutral-50)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '40px 32px 80px' }}>

          {/* Category tabs */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 36 }}>
            {categories.map(cat => {
              const active = cat === activeCategory;
              return (
                <button key={cat} onClick={() => setActiveCategory(cat)} style={{
                  padding: '7px 18px', borderRadius: 20, fontSize: 13.5, fontWeight: active ? 700 : 500, cursor: 'pointer', transition: 'all 0.15s',
                  background: active ? 'var(--primary-700)' : 'white',
                  color: active ? 'white' : 'var(--neutral-700)',
                  border: `1px solid ${active ? 'var(--primary-700)' : 'var(--neutral-200)'}`,
                  boxShadow: active ? 'var(--shadow-sm)' : 'none',
                }}>
                  {cat}
                  {cat !== 'Tous' && (
                    <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.75 }}>
                      ({posts.filter(p => p.category === cat).length})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Results count */}
          <div style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 24 }}>
            {loading ? 'Chargement…' : `${filtered.length} article${filtered.length !== 1 ? 's' : ''}${activeCategory !== 'Tous' ? ` en ${activeCategory}` : ''}`}
          </div>

          {/* Grid */}
          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
              {[1,2,3,4,5,6].map(i => (
                <div key={i} style={{ borderRadius: 16, overflow: 'hidden', background: 'white' }}>
                  <div className="skeleton" style={{ height: 200 }}/>
                  <div style={{ padding: 24 }}>
                    <div className="skeleton" style={{ height: 14, width: '40%', borderRadius: 6, marginBottom: 12 }}/>
                    <div className="skeleton" style={{ height: 20, borderRadius: 6, marginBottom: 8 }}/>
                    <div className="skeleton" style={{ height: 14, borderRadius: 6, marginBottom: 4 }}/>
                    <div className="skeleton" style={{ height: 14, width: '70%', borderRadius: 6 }}/>
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '80px 0' }}>
              <Icon name="file-text" size={48} color="var(--neutral-300)"/>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--neutral-500)', marginTop: 16 }}>
                {search ? 'Aucun article ne correspond à votre recherche.' : 'Aucun article publié pour le moment.'}
              </div>
              {search && (
                <button onClick={() => setSearch('')} style={{ marginTop: 12, fontSize: 13.5, color: 'var(--primary-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>
                  Effacer la recherche
                </button>
              )}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
              {filtered.map(post => {
                const cs = categoryStyle(post.category);
                return (
                  <article key={post._id} onClick={() => navigate(`/blog/${post.slug}`)} style={{
                    background: 'white', borderRadius: 16, overflow: 'hidden',
                    border: '1px solid var(--neutral-100)',
                    display: 'flex', flexDirection: 'column',
                    transition: 'box-shadow 0.2s, transform 0.2s', cursor: 'pointer',
                  }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = 'var(--shadow-lg)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = 'none'; (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; }}
                  >
                    {/* Cover */}
                    {post.coverImage ? (
                      <div style={{ height: 200, background: `url(${post.coverImage}) center/cover`, flexShrink: 0 }}/>
                    ) : (
                      <div style={{ height: 200, background: 'linear-gradient(135deg, var(--primary-800), var(--primary-600))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
                        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.08 }}>
                          <rect width="100%" height="100%" fill="url(#hex-blog)"/>
                        </svg>
                        <Icon name="file-text" size={44} color="rgba(255,255,255,0.25)"/>
                      </div>
                    )}

                    <div style={{ padding: 24, flex: 1, display: 'flex', flexDirection: 'column' }}>
                      {/* Category + read time */}
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 10px', borderRadius: 20, background: cs.bg, color: cs.text }}>
                          {post.category}
                        </span>
                        {post.readTime && (
                          <span style={{ fontSize: 11.5, color: 'var(--neutral-400)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Icon name="clock" size={11}/> {post.readTime} min
                          </span>
                        )}
                      </div>

                      <h2 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 700, color: 'var(--neutral-900)', lineHeight: 1.35 }}>{post.title}</h2>
                      <p style={{ margin: '0 0 20px', fontSize: 13.5, color: 'var(--neutral-600)', lineHeight: 1.6, flex: 1 }}>{post.excerpt}</p>

                      {/* Footer */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--neutral-100)', paddingTop: 14, marginTop: 'auto' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 28, height: 28, borderRadius: 999, background: 'var(--primary-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
                            {post.author.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                          </div>
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-700)' }}>{post.author}</span>
                        </div>
                        {post.publishedAt && (
                          <span style={{ fontSize: 12, color: 'var(--neutral-400)' }}>
                            {new Date(post.publishedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Footer minimal ── */}
      <footer style={{ background: 'var(--neutral-900)', color: 'rgba(255,255,255,0.6)', padding: '28px 0', flexShrink: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
          <div>© {new Date().getFullYear()} {structureName}. Tous droits réservés.</div>
          <button onClick={() => navigate('/')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.6)', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer', transition: 'color 0.15s' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'white')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}
          >
            <Icon name="arrow-left" size={14}/> Retour à l'accueil
          </button>
        </div>
      </footer>
    </div>
  );
}
