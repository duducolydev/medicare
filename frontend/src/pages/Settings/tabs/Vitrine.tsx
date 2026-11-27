import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api';
import { Button, Icon, Avatar } from '../../../components/ui';
import { LandingTestimonial, LandingBlogPost, LandingStat } from '../../../services/landing';
import { confirmDelete } from '../../../lib/confirm';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DoctorOption { _id: string; specialty: string; photo?: string; user: { firstName: string; lastName: string } }

interface LandingConfig {
  heroDescription: string;
  heroStats:       LandingStat[];
  aboutTitle:      string;
  aboutText:       string;
  ctaSubtitle:     string;
  footerTagline:   string;
  featuredDoctors: string[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function slugify(str: string) {
  return str.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

const BG_COLORS = ['var(--sky-100)', 'var(--primary-50)', 'var(--teal-50)', 'var(--success-50)', 'var(--warning-50)'];

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'white', borderRadius: 16, border: '1px solid var(--neutral-100)', padding: 28, marginBottom: 24 }}>
      <h3 style={{ margin: '0 0 20px', fontSize: 16, fontWeight: 700, color: 'var(--neutral-900)' }}>{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--neutral-600)', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--neutral-200)',
  fontSize: 14, color: 'var(--neutral-900)', outline: 'none', boxSizing: 'border-box',
  fontFamily: 'inherit',
};

// ── Main component ────────────────────────────────────────────────────────────

export default function TabVitrine() {
  const [config, setConfig]   = useState<LandingConfig>({
    heroDescription: '',
    heroStats: [
      { value: '60+', label: 'Médecins' }, { value: '24/7', label: 'Urgences' },
      { value: '15K+', label: 'Patients' }, { value: '98%', label: 'Satisfaction' },
    ],
    aboutTitle:   '',
    aboutText:    '',
    ctaSubtitle:  '',
    footerTagline: '',
    featuredDoctors: [],
  });
  const [doctors, setDoctors]         = useState<DoctorOption[]>([]);
  const [testimonials, setTestimonials] = useState<LandingTestimonial[]>([]);
  const [blogPosts, setBlogPosts]     = useState<LandingBlogPost[]>([]);
  const [saving, setSaving]           = useState(false);
  const [saved, setSaved]             = useState(false);

  // Testimonial form state
  const [tForm, setTForm] = useState<Partial<LandingTestimonial & { _id?: string }>>({});
  const [tEditing, setTEditing] = useState(false);

  // Blog form state
  const [bForm, setBForm] = useState<Partial<LandingBlogPost & { _id?: string; slugTouched?: boolean }>>({});
  const [bEditing, setBEditing] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get('/settings').then(r => r.data.settings),
      api.get('/doctors').then(r => r.data.doctors ?? []),
      api.get('/testimonials').then(r => r.data.testimonials ?? []),
      api.get('/blog').then(r => r.data.blogPosts ?? []),
    ]).then(([settings, docs, tms, posts]) => {
      setDoctors(docs);
      setTestimonials(tms);
      setBlogPosts(posts);
      if (settings?.landing) {
        setConfig(prev => ({
          ...prev,
          heroDescription:  settings.landing.heroDescription ?? prev.heroDescription,
          heroStats:        settings.landing.heroStats?.length ? settings.landing.heroStats : prev.heroStats,
          aboutTitle:       settings.landing.aboutTitle      ?? prev.aboutTitle,
          aboutText:        settings.landing.aboutText       ?? prev.aboutText,
          ctaSubtitle:      settings.landing.ctaSubtitle     ?? prev.ctaSubtitle,
          footerTagline:    settings.landing.footerTagline   ?? prev.footerTagline,
          featuredDoctors:  (settings.landing.featuredDoctors ?? []).map((id: any) => id.toString?.() ?? id),
        }));
      }
    }).catch(() => {});
  }, []);

  const saveConfig = useCallback(async () => {
    setSaving(true);
    try {
      await api.patch('/settings', { landing: config });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }, [config]);

  // Stat helpers
  const updateStat = (i: number, key: 'value' | 'label', val: string) =>
    setConfig(prev => {
      const stats = [...prev.heroStats];
      stats[i] = { ...stats[i], [key]: val };
      return { ...prev, heroStats: stats };
    });

  const addStat = () => setConfig(prev => ({ ...prev, heroStats: [...prev.heroStats, { value: '', label: '' }] }));
  const removeStat = (i: number) =>
    setConfig(prev => ({ ...prev, heroStats: prev.heroStats.filter((_, idx) => idx !== i) }));

  // Featured doctors
  const toggleDoctor = (id: string) =>
    setConfig(prev => ({
      ...prev,
      featuredDoctors: prev.featuredDoctors.includes(id)
        ? prev.featuredDoctors.filter(d => d !== id)
        : [...prev.featuredDoctors, id],
    }));

  // Testimonial CRUD
  const saveTestimonial = async () => {
    const body = {
      ...tForm,
      initials: tForm.initials || (tForm.name ?? '').split(' ').map(w => w[0]).join('').toUpperCase(),
      bgColor: tForm.bgColor || BG_COLORS[testimonials.length % BG_COLORS.length],
    };
    if (tForm._id) {
      const r = await api.patch(`/testimonials/${tForm._id}`, body);
      setTestimonials(prev => prev.map(t => t._id === tForm._id ? r.data.testimonial : t));
    } else {
      const r = await api.post('/testimonials', body);
      setTestimonials(prev => [...prev, r.data.testimonial]);
    }
    setTForm({});
    setTEditing(false);
  };

  const deleteTestimonial = async (id: string) => {
    if (!await confirmDelete('Supprimer ce témoignage ?')) return;
    await api.delete(`/testimonials/${id}`);
    setTestimonials(prev => prev.filter(t => t._id !== id));
  };

  // Blog CRUD
  const saveBlog = async () => {
    const { slugTouched: _, ...rest } = bForm as any;
    const body = {
      ...rest,
      slug: bForm.slug || slugify(bForm.title ?? ''),
    };
    if (bForm._id) {
      const r = await api.patch(`/blog/${bForm._id}`, body);
      setBlogPosts(prev => prev.map(p => p._id === bForm._id ? r.data.blogPost : p));
    } else {
      const r = await api.post('/blog', body);
      setBlogPosts(prev => [...prev, r.data.blogPost]);
    }
    setBForm({});
    setBEditing(false);
  };

  const deleteBlog = async (id: string) => {
    if (!await confirmDelete('Supprimer cet article ?')) return;
    await api.delete(`/blog/${id}`);
    setBlogPosts(prev => prev.filter(p => p._id !== id));
  };

  return (
    <div>
      {/* ── Hero ── */}
      <SectionCard title="Section Héros">
        <Field label="Description de la page d'accueil">
          <textarea value={config.heroDescription} onChange={e => setConfig(p => ({ ...p, heroDescription: e.target.value }))}
            rows={3} style={{ ...inputStyle, resize: 'vertical' }}/>
        </Field>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--neutral-700)', marginBottom: 10 }}>Statistiques affichées</div>
        {config.heroStats.map((stat, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr auto', gap: 8, marginBottom: 8 }}>
            <input placeholder="Valeur (ex: 60+)" value={stat.value} onChange={e => updateStat(i, 'value', e.target.value)} style={inputStyle}/>
            <input placeholder="Libellé (ex: Médecins)" value={stat.label} onChange={e => updateStat(i, 'label', e.target.value)} style={inputStyle}/>
            <button onClick={() => removeStat(i)} style={{ padding: '0 12px', background: 'none', border: '1px solid var(--error-200)', borderRadius: 8, color: 'var(--error-600)', cursor: 'pointer' }}>
              <Icon name="trash" size={14}/>
            </button>
          </div>
        ))}
        <button onClick={addStat} style={{ fontSize: 13, color: 'var(--primary-600)', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0' }}>
          + Ajouter une statistique
        </button>
      </SectionCard>

      {/* ── À propos ── */}
      <SectionCard title="Section « À propos »">
        <Field label="Titre de la section">
          <input value={config.aboutTitle} onChange={e => setConfig(p => ({ ...p, aboutTitle: e.target.value }))} placeholder="Notre engagement, votre santé." style={inputStyle}/>
        </Field>
        <Field label="Texte de présentation">
          <textarea value={config.aboutText} onChange={e => setConfig(p => ({ ...p, aboutText: e.target.value }))}
            rows={4} placeholder="Décrivez votre établissement, son histoire, sa mission…" style={{ ...inputStyle, resize: 'vertical' }}/>
        </Field>
      </SectionCard>

      {/* ── CTA & Footer ── */}
      <SectionCard title="Section CTA & Footer">
        <Field label="Texte sous-titre du CTA">
          <input value={config.ctaSubtitle} onChange={e => setConfig(p => ({ ...p, ctaSubtitle: e.target.value }))} style={inputStyle}/>
        </Field>
        <Field label="Tagline du footer">
          <input value={config.footerTagline} onChange={e => setConfig(p => ({ ...p, footerTagline: e.target.value }))} style={inputStyle}/>
        </Field>
      </SectionCard>

      {/* ── Médecins à la une ── */}
      <SectionCard title="Médecins à la une">
        <p style={{ fontSize: 13, color: 'var(--neutral-500)', marginBottom: 16 }}>
          Sélectionnez jusqu'à 4 médecins à afficher. Si aucun n'est sélectionné, les 4 mieux notés apparaîtront automatiquement.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
          {doctors.map(d => {
            const selected = config.featuredDoctors.includes(d._id);
            return (
              <div key={d._id} onClick={() => toggleDoctor(d._id)} style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
                border: `2px solid ${selected ? 'var(--primary-400)' : 'var(--neutral-200)'}`,
                background: selected ? 'var(--primary-50)' : 'white', transition: 'all 0.15s',
              }}>
                <Avatar name={`${d.user.firstName} ${d.user.lastName}`} size={36}/>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--neutral-900)' }}>Dr. {d.user.firstName} {d.user.lastName}</div>
                  <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>{d.specialty}</div>
                </div>
                {selected && <Icon name="check-circle" size={18} color="var(--primary-600)"/>}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Save config */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 24 }}>
        <Button variant="primary" icon={saved ? 'check' : 'save'} onClick={saveConfig} disabled={saving}>
          {saving ? 'Enregistrement…' : saved ? 'Enregistré !' : 'Enregistrer les paramètres'}
        </Button>
      </div>

      {/* ── Témoignages ── */}
      <SectionCard title="Témoignages patients">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
          {testimonials.map(t => (
            <div key={t._id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 16px', border: '1px solid var(--neutral-100)', borderRadius: 10, background: 'white' }}>
              <div style={{ width: 40, height: 40, borderRadius: 999, background: t.bgColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, color: 'var(--primary-700)', flexShrink: 0 }}>
                {t.initials}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--neutral-900)' }}>{t.name}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.content}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => { setTForm({ ...t } as any); setTEditing(true); }} style={{ padding: '6px 10px', background: 'none', border: '1px solid var(--neutral-200)', borderRadius: 7, cursor: 'pointer' }}>
                  <Icon name="edit" size={14}/>
                </button>
                <button onClick={() => deleteTestimonial(t._id)} style={{ padding: '6px 10px', background: 'none', border: '1px solid var(--error-200)', borderRadius: 7, color: 'var(--error-600)', cursor: 'pointer' }}>
                  <Icon name="trash" size={14}/>
                </button>
              </div>
            </div>
          ))}
        </div>

        {tEditing ? (
          <div style={{ border: '1px solid var(--primary-200)', borderRadius: 12, padding: 20, background: 'var(--primary-50)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <Field label="Nom du patient">
                <input value={tForm.name ?? ''} onChange={e => setTForm(p => ({ ...p, name: e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Initiales">
                <input value={tForm.initials ?? ''} onChange={e => setTForm(p => ({ ...p, initials: e.target.value }))} placeholder="Auto-généré" style={inputStyle}/>
              </Field>
              <Field label="Âge (optionnel)">
                <input type="number" value={tForm.age ?? ''} onChange={e => setTForm(p => ({ ...p, age: +e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Ville / région">
                <input value={tForm.location ?? ''} onChange={e => setTForm(p => ({ ...p, location: e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Patient depuis (ex: 2023)">
                <input value={tForm.since ?? ''} onChange={e => setTForm(p => ({ ...p, since: e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Note (1-5)">
                <input type="number" min={1} max={5} value={tForm.rating ?? 5} onChange={e => setTForm(p => ({ ...p, rating: +e.target.value }))} style={inputStyle}/>
              </Field>
            </div>
            <Field label="Témoignage">
              <textarea value={tForm.content ?? ''} onChange={e => setTForm(p => ({ ...p, content: e.target.value }))} rows={3} style={{ ...inputStyle, resize: 'vertical' }}/>
            </Field>
            <Field label="Couleur de fond">
              <div style={{ display: 'flex', gap: 8 }}>
                {BG_COLORS.map(c => (
                  <div key={c} onClick={() => setTForm(p => ({ ...p, bgColor: c }))} style={{
                    width: 32, height: 32, borderRadius: 8, background: c, cursor: 'pointer',
                    border: tForm.bgColor === c ? '2px solid var(--primary-600)' : '2px solid var(--neutral-200)',
                  }}/>
                ))}
              </div>
            </Field>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <Button variant="primary" size="sm" onClick={saveTestimonial}>Enregistrer</Button>
              <Button variant="ghost" size="sm" onClick={() => { setTForm({}); setTEditing(false); }}>Annuler</Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" size="sm" icon="plus" onClick={() => { setTForm({}); setTEditing(true); }}>
            Ajouter un témoignage
          </Button>
        )}
      </SectionCard>

      {/* ── Blog ── */}
      <SectionCard title="Articles de blog">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
          {blogPosts.map(p => (
            <div key={p._id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 16px', border: '1px solid var(--neutral-100)', borderRadius: 10, background: 'white' }}>
              <div style={{ width: 8, height: 8, borderRadius: 999, background: p.publishedAt ? 'var(--success-500)' : 'var(--neutral-300)', flexShrink: 0 }}/>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--neutral-900)' }}>{p.title}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)' }}>
                  {p.category} · {p.author} · {p.publishedAt ? 'Publié' : 'Brouillon'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => { setBForm({ ...p } as any); setBEditing(true); }} style={{ padding: '6px 10px', background: 'none', border: '1px solid var(--neutral-200)', borderRadius: 7, cursor: 'pointer' }}>
                  <Icon name="edit" size={14}/>
                </button>
                <button onClick={() => deleteBlog(p._id)} style={{ padding: '6px 10px', background: 'none', border: '1px solid var(--error-200)', borderRadius: 7, color: 'var(--error-600)', cursor: 'pointer' }}>
                  <Icon name="trash" size={14}/>
                </button>
              </div>
            </div>
          ))}
        </div>

        {bEditing ? (
          <div style={{ border: '1px solid var(--primary-200)', borderRadius: 12, padding: 20, background: 'var(--primary-50)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <Field label="Titre">
                <input value={bForm.title ?? ''} onChange={e => {
                  const title = e.target.value;
                  setBForm(p => ({ ...p, title, ...(!p.slugTouched ? { slug: slugify(title) } : {}) }));
                }} style={inputStyle}/>
              </Field>
              <Field label="Catégorie">
                <input value={bForm.category ?? ''} onChange={e => setBForm(p => ({ ...p, category: e.target.value }))} placeholder="ex: Cardiologie" style={inputStyle}/>
              </Field>
              <Field label="Auteur">
                <input value={bForm.author ?? ''} onChange={e => setBForm(p => ({ ...p, author: e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Temps de lecture (min)">
                <input type="number" value={bForm.readTime ?? 3} onChange={e => setBForm(p => ({ ...p, readTime: +e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Image de couverture (URL)">
                <input value={bForm.coverImage ?? ''} onChange={e => setBForm(p => ({ ...p, coverImage: e.target.value }))} style={inputStyle}/>
              </Field>
              <Field label="Slug (identifiant dans l'URL)">
                <input value={bForm.slug ?? ''} onChange={e => setBForm(p => ({ ...p, slug: e.target.value, slugTouched: true }))}
                  placeholder="ex: consultation-cardiologie" style={inputStyle}/>
                <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 4 }}>Auto-généré depuis le titre, modifiable librement.</div>
              </Field>
            </div>
            <Field label="Extrait">
              <textarea value={bForm.excerpt ?? ''} onChange={e => setBForm(p => ({ ...p, excerpt: e.target.value }))} rows={2} style={{ ...inputStyle, resize: 'vertical' }}/>
            </Field>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13.5, marginBottom: 16 }}>
              <input type="checkbox" checked={!!bForm.publishedAt} onChange={e => setBForm(p => ({ ...p, publishedAt: e.target.checked ? (p.publishedAt ?? new Date().toISOString()) : undefined }))}/>
              Publier immédiatement
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="primary" size="sm" onClick={saveBlog}>Enregistrer</Button>
              <Button variant="ghost" size="sm" onClick={() => { setBForm({}); setBEditing(false); }}>Annuler</Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" size="sm" icon="plus" onClick={() => { setBForm({}); setBEditing(true); }}>
            Ajouter un article
          </Button>
        )}
      </SectionCard>
    </div>
  );
}
