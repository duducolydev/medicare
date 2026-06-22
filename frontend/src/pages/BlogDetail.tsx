import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon, Logo } from '../components/ui';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { LandingBlogPost, fetchBlogPost } from '../services/landing';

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

export default function BlogDetail() {
  const { slug }      = useParams<{ slug: string }>();
  const navigate      = useNavigate();
  const { settings }  = useSettings();
  const { isAuthenticated } = useAuth();

  const [post, setPost]       = useState<LandingBlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const structureName = settings?.structureName ?? 'MediCare';
  const logoSrc       = settings?.logo ?? '';
  const phone1        = settings?.phones?.[0] ?? '+221 33 822 14 00';
  const hasPortal     = settings?.modules?.portailPatient !== false;
  const loginPath     = isAuthenticated ? '/dashboard' : '/login';

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    fetchBlogPost(slug)
      .then(setPost)
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [slug]);

  const cs = post ? categoryStyle(post.category) : { bg: 'var(--neutral-100)', text: 'var(--neutral-700)' };

  return (
    <div style={{ background: 'white', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

      {/* ── Top bar ── */}
      <div style={{ background: 'var(--primary-900)', color: 'white', padding: '8px 0', fontSize: 12.5, fontWeight: 500, flexShrink: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="phone" size={12}/> {phone1}
          </span>
          <button onClick={() => navigate(loginPath)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.75)', fontSize: 12.5, fontWeight: 500, background: 'none', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'white')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.75)')}
          >
            <Icon name="user" size={12}/> {isAuthenticated ? 'Mon espace' : 'Mon espace personnel'}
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
              <a key={l.label} href={l.anchor}
                onClick={e => { e.preventDefault(); navigate(l.anchor); }}
                style={{ fontSize: 14, fontWeight: l.anchor === '/blog' ? 600 : 500, color: l.anchor === '/blog' ? 'var(--primary-700)' : 'var(--neutral-700)', textDecoration: 'none', transition: 'color 0.15s' }}
                onMouseEnter={e => (e.currentTarget.style.color = 'var(--primary-700)')}
                onMouseLeave={e => (e.currentTarget.style.color = l.anchor === '/blog' ? 'var(--primary-700)' : 'var(--neutral-700)')}
              >{l.label}</a>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {hasPortal && <button onClick={() => navigate('/portal')} style={{ fontSize: 13.5, padding: '8px 16px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="user" size={14}/>Espace patient</button>}
            <button onClick={() => navigate(loginPath)} style={{ fontSize: 13.5, padding: '8px 16px', borderRadius: 8, border: '1px solid var(--neutral-200)', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><Icon name="stethoscope" size={14}/>Connexion</button>
          </div>
        </div>
      </nav>

      {/* ── Contenu ── */}
      <div style={{ flex: 1 }}>
        {loading ? (
          <div style={{ maxWidth: 800, margin: '0 auto', padding: '60px 32px' }}>
            <div className="skeleton" style={{ height: 380, borderRadius: 16, marginBottom: 32 }}/>
            <div className="skeleton" style={{ height: 36, width: '70%', borderRadius: 8, marginBottom: 16 }}/>
            <div className="skeleton" style={{ height: 20, borderRadius: 8, marginBottom: 8 }}/>
            <div className="skeleton" style={{ height: 20, borderRadius: 8, marginBottom: 8 }}/>
            <div className="skeleton" style={{ height: 20, width: '60%', borderRadius: 8 }}/>
          </div>
        ) : notFound || !post ? (
          <div style={{ textAlign: 'center', padding: '100px 32px' }}>
            <Icon name="file-text" size={56} color="var(--neutral-300)"/>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--neutral-500)', marginTop: 20, marginBottom: 12 }}>Article introuvable</div>
            <button onClick={() => navigate('/blog')} style={{ fontSize: 14, color: 'var(--primary-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name="arrow-left" size={14}/> Retour au blog
            </button>
          </div>
        ) : (
          <>
            {/* Hero image ou gradient */}
            {post.coverImage ? (
              <div style={{ width: '100%', height: 420, background: `url(${post.coverImage}) center/cover`, position: 'relative' }}>
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 100%)' }}/>
                <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '40px 32px', maxWidth: 900, margin: '0 auto' }}>
                  <div style={{ maxWidth: 900, margin: '0 auto' }}>
                    <span style={{ display: 'inline-block', fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 20, background: cs.bg, color: cs.text, marginBottom: 16 }}>{post.category}</span>
                    <h1 style={{ margin: '0 0 16px', fontSize: 40, fontWeight: 800, color: 'white', lineHeight: 1.2, letterSpacing: '-0.02em' }}>{post.title}</h1>
                    <PostMeta post={post}/>
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ background: 'linear-gradient(135deg, var(--primary-900) 0%, var(--primary-700) 100%)', padding: '60px 32px 50px', position: 'relative', overflow: 'hidden' }}>
                <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.06 }}>
                  <defs><pattern id="hex-detail" width="40" height="46" patternUnits="userSpaceOnUse"><polygon points="20,2 38,12 38,34 20,44 2,34 2,12" fill="none" stroke="white" strokeWidth="1"/></pattern></defs>
                  <rect width="100%" height="100%" fill="url(#hex-detail)"/>
                </svg>
                <div style={{ maxWidth: 900, margin: '0 auto', position: 'relative' }}>
                  <span style={{ display: 'inline-block', fontSize: 12, fontWeight: 700, padding: '4px 12px', borderRadius: 20, background: cs.bg, color: cs.text, marginBottom: 16 }}>{post.category}</span>
                  <h1 style={{ margin: '0 0 20px', fontSize: 40, fontWeight: 800, color: 'white', lineHeight: 1.2, letterSpacing: '-0.02em', maxWidth: 720 }}>{post.title}</h1>
                  <PostMeta post={post} light/>
                </div>
              </div>
            )}

            {/* Corps de l'article */}
            <div style={{ maxWidth: 900, margin: '0 auto', padding: '48px 32px 80px' }}>
              <button onClick={() => navigate('/blog')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--primary-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', marginBottom: 36, padding: 0 }}>
                <Icon name="arrow-left" size={14}/> Retour au blog
              </button>

              {/* Extrait mis en avant */}
              <p style={{ fontSize: 18, color: 'var(--neutral-600)', lineHeight: 1.7, marginBottom: 36, paddingBottom: 36, borderBottom: '1px solid var(--neutral-100)', fontStyle: 'italic' }}>
                {post.excerpt}
              </p>

              {/* Contenu HTML */}
              {post.content ? (
                <div className="blog-content" dangerouslySetInnerHTML={{ __html: post.content }}/>
              ) : (
                <div style={{ color: 'var(--neutral-400)', fontSize: 15, textAlign: 'center', padding: '40px 0' }}>
                  Contenu complet à venir.
                </div>
              )}

              {/* Footer article */}
              <div style={{ marginTop: 56, paddingTop: 28, borderTop: '1px solid var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 999, background: 'var(--primary-100)', color: 'var(--primary-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>
                    {post.author.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--neutral-900)' }}>{post.author}</div>
                    {post.publishedAt && (
                      <div style={{ fontSize: 12.5, color: 'var(--neutral-400)' }}>
                        Publié le {new Date(post.publishedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </div>
                    )}
                  </div>
                </div>
                <button onClick={() => navigate('/blog')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, color: 'var(--primary-700)', background: 'var(--primary-50)', border: 'none', borderRadius: 10, padding: '10px 20px', cursor: 'pointer' }}>
                  <Icon name="arrow-left" size={14}/> Autres articles
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Footer ── */}
      <footer style={{ background: 'var(--neutral-900)', color: 'rgba(255,255,255,0.6)', padding: '28px 0', flexShrink: 0 }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
          <div>© {new Date().getFullYear()} {structureName}. Tous droits réservés.</div>
          <button onClick={() => navigate('/')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.6)', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.color = 'white')}
            onMouseLeave={e => (e.currentTarget.style.color = 'rgba(255,255,255,0.6)')}
          >
            <Icon name="arrow-left" size={14}/> Retour à l'accueil
          </button>
        </div>
      </footer>

      <style>{`
        .blog-content { font-size: 16px; line-height: 1.8; color: var(--neutral-800); }
        .blog-content h2 { font-size: 22px; font-weight: 700; color: var(--neutral-900); margin: 36px 0 14px; letter-spacing: -0.01em; }
        .blog-content h3 { font-size: 18px; font-weight: 600; color: var(--neutral-900); margin: 28px 0 10px; }
        .blog-content p  { margin: 0 0 20px; }
        .blog-content ul, .blog-content ol { margin: 0 0 20px; padding-left: 24px; }
        .blog-content li { margin-bottom: 8px; }
        .blog-content strong { color: var(--neutral-900); font-weight: 600; }
        .blog-content blockquote { margin: 28px 0; padding: 16px 20px; border-left: 4px solid var(--primary-400); background: var(--primary-50); border-radius: 0 10px 10px 0; font-style: italic; color: var(--neutral-700); }
      `}</style>
    </div>
  );
}

function PostMeta({ post, light }: { post: LandingBlogPost; light?: boolean }) {
  const c = light ? 'rgba(255,255,255,0.75)' : 'var(--neutral-500)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', fontSize: 13.5, color: c }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Icon name="user" size={14}/> {post.author}
      </span>
      {post.publishedAt && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="calendar" size={14}/>
          {new Date(post.publishedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
        </span>
      )}
      {post.readTime && (
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon name="clock" size={14}/> {post.readTime} min de lecture
        </span>
      )}
    </div>
  );
}
