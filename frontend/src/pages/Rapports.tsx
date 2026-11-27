import React, { useState, useEffect, useCallback, useMemo } from 'react';
import * as XLSX from 'xlsx';
import Button from '../components/ui/Button';
import Badge  from '../components/ui/Badge';
import Icon   from '../components/ui/Icon';
import { usePermissions } from '../hooks/usePermissions';
import { useCurrencySymbol, useDateFormatter } from '../context/SettingsContext';
import {
  getTemplates, previewReport, createReport, getReports, getReportById, deleteReport,
  downloadReportPdf, downloadReportCsv, presetRange, formatCell,
  REPORT_ICON, REPORT_COLOR,
  type ReportTemplate, type ReportType, type ReportPreview, type Report, type ReportPayload,
} from '../services/reports';
import { api } from '../services/api';
import { confirmDelete, confirmAction } from '../lib/confirm';

// ── Helpers ───────────────────────────────────────────────────────────────────

interface Ref { _id: string; name?: string; specialty?: string; user?: { firstName: string; lastName: string } }

const inputSt: React.CSSProperties = {
  padding: '9px 12px', borderRadius: 9, border: '1.5px solid var(--neutral-200)',
  fontSize: 13, outline: 'none', width: '100%', boxSizing: 'border-box',
  fontFamily: 'inherit', color: 'var(--neutral-900)', background: 'white',
};
const labelSt: React.CSSProperties = {
  fontSize: 11, fontWeight: 700, color: 'var(--neutral-500)',
  letterSpacing: '0.06em', marginBottom: 6, display: 'block',
};

const PRESETS: { id: 'mois' | 'mois-dernier' | 'trimestre' | 'annee'; label: string }[] = [
  { id: 'mois',         label: 'Ce mois' },
  { id: 'mois-dernier', label: 'Mois dernier' },
  { id: 'trimestre',    label: 'Trimestre' },
  { id: 'annee',        label: 'Année' },
];

/** Un classeur par rapport, une feuille par section. */
function exportExcel(title: string, reportNumber: string, payload: ReportPayload) {
  const wb = XLSX.utils.book_new();

  if (payload.kpis?.length) {
    const rows = payload.kpis.map(k => ({ Indicateur: k.label, Valeur: k.value, Précision: k.hint ?? '' }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Indicateurs');
  }

  payload.sections?.forEach((section, i) => {
    const rows = section.rows.map(row => {
      const out: Record<string, unknown> = {};
      for (const col of section.columns) out[col.label] = row[col.key] ?? '';
      return out;
    });
    if (section.totals) {
      const out: Record<string, unknown> = {};
      for (const col of section.columns) out[col.label] = section.totals[col.key] ?? '';
      rows.push(out);
    }
    // Excel limite les noms d'onglet à 31 caractères
    const name = (section.title || `Section ${i + 1}`).slice(0, 31);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'Aucune donnée' }]), name);
  });

  XLSX.writeFile(wb, `${reportNumber || title.slice(0, 30)}.xlsx`);
}

// ── Rendu d'un rapport ────────────────────────────────────────────────────────

function PayloadView({ payload }: { payload: ReportPayload }) {
  const cur = useCurrencySymbol();

  return (
    <>
      {payload.kpis?.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
          {payload.kpis.map(k => (
            <div key={k.label} style={{ flex: '1 1 160px', minWidth: 150, background: '#f0f9ff', borderRadius: 12, padding: '14px 16px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                {k.label}
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#0e7490', marginTop: 4 }}>
                {formatCell(k.value, k.unit, cur)}
              </div>
              {k.hint && <div style={{ fontSize: 11, color: 'var(--neutral-400)', marginTop: 2 }}>{k.hint}</div>}
            </div>
          ))}
        </div>
      )}

      {payload.sections?.map(section => (
        <div key={section.title} style={{ marginBottom: 22 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>{section.title}</div>

          {section.rows.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>{section.emptyLabel ?? 'Aucune donnée.'}</div>
          ) : (
            <div style={{ border: '1px solid var(--neutral-100)', borderRadius: 12, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--neutral-50)' }}>
                    {section.columns.map((c, i) => (
                      <th key={c.key} style={{ textAlign: i === 0 ? 'left' : 'right', padding: '9px 14px', fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.rows.map((row, ri) => (
                    <tr key={ri} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                      {section.columns.map((c, i) => (
                        <td key={c.key} style={{ padding: '9px 14px', fontSize: 12.5, textAlign: i === 0 ? 'left' : 'right', fontWeight: i === 0 ? 500 : 700, color: i === 0 ? 'var(--neutral-700)' : 'var(--neutral-900)' }}>
                          {formatCell(row[c.key], c.format, cur)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {section.totals && (
                    <tr style={{ borderTop: '2px solid var(--neutral-200)', background: '#f0f9ff' }}>
                      {section.columns.map((c, i) => (
                        <td key={c.key} style={{ padding: '10px 14px', fontSize: 13, textAlign: i === 0 ? 'left' : 'right', fontWeight: 800, color: '#0e7490' }}>
                          {section.totals![c.key] == null ? '' : formatCell(section.totals![c.key], c.format, cur)}
                        </td>
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Rapports() {
  const perms       = usePermissions();
  const { fmtDate, fmtDateTime } = useDateFormatter();

  const [tab, setTab] = useState<'generer' | 'archives'>('generer');

  const [templates,   setTemplates]   = useState<ReportTemplate[]>([]);
  const [departments, setDepartments] = useState<Ref[]>([]);
  const [doctors,     setDoctors]     = useState<Ref[]>([]);
  const [loading,     setLoading]     = useState(true);

  const [type,   setType]   = useState<ReportType | null>(null);
  const [range,  setRange]  = useState(presetRange('mois'));
  const [preset, setPreset] = useState<string>('mois');
  const [department, setDepartment] = useState('');
  const [doctor,     setDoctor]     = useState('');

  const [preview,   setPreview]   = useState<ReportPreview | null>(null);
  const [computing, setComputing] = useState(false);
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState('');

  const [archives, setArchives] = useState<Report[]>([]);
  const [opened,   setOpened]   = useState<Report | null>(null);

  // Archiver demande le droit de création ; supprimer reste admin côté serveur.
  const isAdmin  = perms.isAdmin;
  const canSave  = perms.canCreate('rapports');
  const template = useMemo(() => templates.find(t => t.type === type) ?? null, [templates, type]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [tpl, depts, docs] = await Promise.all([
          getTemplates(),
          api.get('/departments').then(r => r.data.departments as Ref[]).catch(() => []),
          api.get('/doctors').then(r => r.data.doctors as Ref[]).catch(() => []),
        ]);
        if (cancelled) return;
        setTemplates(tpl.templates);
        setDepartments(depts);
        setDoctors(docs);
        setType(tpl.templates[0]?.type ?? null);
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const loadArchives = useCallback(async () => {
    const { reports } = await getReports({ limit: 50 });
    setArchives(reports);
  }, []);

  useEffect(() => { if (tab === 'archives') loadArchives().catch(() => {}); }, [tab, loadArchives]);

  // Changer de rapport invalide l'aperçu : les filtres acceptés diffèrent
  useEffect(() => { setPreview(null); setError(''); }, [type]);

  const applyPreset = (id: typeof PRESETS[number]['id']) => {
    setPreset(id);
    setRange(presetRange(id));
    setPreview(null);
  };

  const run = async () => {
    if (!type) return;
    setComputing(true); setError(''); setPreview(null);
    try {
      setPreview(await previewReport({
        type, from: range.from, to: range.to,
        department: template?.filters.includes('department') && department ? department : undefined,
        doctor:     template?.filters.includes('doctor') && doctor ? doctor : undefined,
      }));
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Calcul impossible.');
    } finally { setComputing(false); }
  };

  const archive = async () => {
    if (!type || !preview) return;
    setSaving(true); setError('');
    try {
      const { report } = await createReport({
        type, from: range.from, to: range.to,
        department: preview.filters?.department,
        doctor:     preview.filters?.doctor,
      });
      await confirmAction({
        title: 'Rapport archivé',
        text: `${report.reportNumber} — les chiffres sont figés et resteront identiques à la relecture.`,
        confirmLabel: 'Fermer', danger: false,
      });
      if (tab === 'archives') await loadArchives();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Archivage impossible.');
    } finally { setSaving(false); }
  };

  const openArchive = async (report: Report) => {
    try {
      const { report: full } = await getReportById(report._id);
      setOpened(full);
    } catch {
      setOpened(report);
    }
  };

  const removeArchive = async (report: Report) => {
    if (!await confirmDelete(`Supprimer ${report.reportNumber} ?`, report.title)) return;
    await deleteReport(report._id);
    await loadArchives();
    if (opened?._id === report._id) setOpened(null);
  };

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%' }}/>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Rapports</h1>
          <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--neutral-500)' }}>
            États d'activité sur une période, exportables et archivables
          </p>
        </div>
        {tab === 'generer' && preview && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="ghost" icon="download"
              onClick={() => exportExcel(preview.title, '', preview.payload)}>Excel</Button>
            {canSave && (
              <Button variant="primary" icon="save" loading={saving} onClick={archive}>Archiver</Button>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ background: 'white', borderBottom: '1px solid var(--neutral-100)', padding: '0 28px', display: 'flex', flexShrink: 0 }}>
        {([['generer', 'Générer'], ['archives', `Archives (${archives.length})`]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ padding: '11px 20px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: tab === id ? 700 : 500, color: tab === id ? 'var(--primary-700)' : 'var(--neutral-500)', borderBottom: tab === id ? '2.5px solid var(--primary-600)' : '2.5px solid transparent' }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Générer ── */}
      {tab === 'generer' && (
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
          {/* Catalogue */}
          <div style={{ width: 300, flexShrink: 0, borderRight: '1px solid var(--neutral-100)', background: 'white', overflowY: 'auto', padding: '16px 14px' }}>
            <div style={{ ...labelSt, marginBottom: 10 }}>TYPE DE RAPPORT</div>
            {templates.map(t => (
              <button key={t.type} onClick={() => setType(t.type)}
                style={{ width: '100%', textAlign: 'left', marginBottom: 8, padding: '11px 12px', borderRadius: 11, cursor: 'pointer', border: `1.5px solid ${type === t.type ? REPORT_COLOR[t.type] : 'var(--neutral-200)'}`, background: type === t.type ? `${REPORT_COLOR[t.type]}0F` : 'white', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Icon name={REPORT_ICON[t.type]} size={16} color={REPORT_COLOR[t.type]}/>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: type === t.type ? REPORT_COLOR[t.type] : 'var(--neutral-800)' }}>
                    {t.label}
                  </span>
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--neutral-500)', marginTop: 2, lineHeight: 1.35 }}>
                    {t.description}
                  </span>
                </span>
              </button>
            ))}
          </div>

          {/* Paramètres et aperçu */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
            <div style={{ background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 14, padding: 18, marginBottom: 18 }}>
              <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                {PRESETS.map(p => (
                  <button key={p.id} onClick={() => applyPreset(p.id)}
                    style={{ padding: '6px 14px', borderRadius: 20, border: `1.5px solid ${preset === p.id ? 'var(--primary-400)' : 'var(--neutral-200)'}`, background: preset === p.id ? 'var(--primary-50)' : 'white', color: preset === p.id ? 'var(--primary-700)' : 'var(--neutral-600)', fontSize: 12.5, fontWeight: preset === p.id ? 700 : 500, cursor: 'pointer' }}>
                    {p.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: '0 0 150px' }}>
                  <label style={labelSt}>DU</label>
                  <input type="date" value={range.from} style={inputSt}
                    onChange={e => { setRange(r => ({ ...r, from: e.target.value })); setPreset(''); setPreview(null); }}/>
                </div>
                <div style={{ flex: '0 0 150px' }}>
                  <label style={labelSt}>AU</label>
                  <input type="date" value={range.to} style={inputSt}
                    onChange={e => { setRange(r => ({ ...r, to: e.target.value })); setPreset(''); setPreview(null); }}/>
                </div>

                {template?.filters.includes('department') && (
                  <div style={{ flex: '1 1 180px' }}>
                    <label style={labelSt}>SERVICE</label>
                    <select value={department} onChange={e => { setDepartment(e.target.value); setPreview(null); }} style={inputSt}>
                      <option value="">Tous les services</option>
                      {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                    </select>
                  </div>
                )}

                {template?.filters.includes('doctor') && (
                  <div style={{ flex: '1 1 200px' }}>
                    <label style={labelSt}>MÉDECIN</label>
                    <select value={doctor} onChange={e => { setDoctor(e.target.value); setPreview(null); }} style={inputSt}>
                      <option value="">Tous les médecins</option>
                      {doctors.map(d => (
                        <option key={d._id} value={d._id}>
                          Dr {d.user?.firstName} {d.user?.lastName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <Button variant="primary" icon="chart-bar" loading={computing} disabled={!type || computing} onClick={run}>
                  Calculer
                </Button>
              </div>
            </div>

            {error && (
              <div style={{ marginBottom: 16, fontSize: 12.5, color: 'var(--danger-600)', background: 'var(--danger-50)', padding: '10px 14px', borderRadius: 10 }}>
                {error}
              </div>
            )}

            {computing && <div className="skeleton" style={{ height: 120, borderRadius: 12 }}/>}

            {preview && !computing && (
              <div style={{ background: 'white', border: '1px solid var(--neutral-100)', borderRadius: 14, padding: 22 }}>
                <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>{preview.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--neutral-500)', marginBottom: 18 }}>
                  Aperçu non archivé — « Archiver » fige ces chiffres sous un numéro de rapport.
                </div>
                <PayloadView payload={preview.payload}/>
              </div>
            )}

            {!preview && !computing && !error && (
              <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--neutral-400)' }}>
                <Icon name="chart-bar" size={34} color="var(--neutral-300)"/>
                <div style={{ marginTop: 10, fontSize: 14 }}>Choisissez une période puis lancez le calcul.</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Archives ── */}
      {tab === 'archives' && (
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 28px 28px' }}>
          {archives.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--neutral-400)' }}>
              <Icon name="file-text" size={36} color="var(--neutral-300)"/>
              <div style={{ marginTop: 10, fontSize: 14 }}>Aucun rapport archivé.</div>
              <div style={{ marginTop: 4, fontSize: 12.5 }}>
                Les rapports d'activité et de recettes du mois écoulé sont archivés automatiquement le 1er.
              </div>
            </div>
          ) : (
            <div style={{ background: 'white', borderRadius: 14, border: '1px solid var(--neutral-100)', overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--neutral-50)' }}>
                    {['Rapport', 'Période', 'Généré', ''].map((h, i) => (
                      <th key={h + i} style={{ textAlign: i === 3 ? 'right' : 'left', padding: '10px 14px', fontSize: 10.5, fontWeight: 700, color: 'var(--neutral-500)', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {archives.map(r => (
                    <tr key={r._id} style={{ borderTop: '1px solid var(--neutral-100)' }}>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Icon name={REPORT_ICON[r.type]} size={14} color={REPORT_COLOR[r.type]}/>
                          <span style={{ fontSize: 12.5, fontWeight: 700 }}>{r.reportNumber}</span>
                          {r.scheduled && <Badge tone="info" size="xs">Automatique</Badge>}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 2 }}>{r.title}</div>
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                        {fmtDate(r.periodFrom)} → {fmtDate(r.periodTo)}
                      </td>
                      <td style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--neutral-600)' }}>
                        {fmtDateTime(r.generatedAt)}
                        <div style={{ fontSize: 11, color: 'var(--neutral-400)' }}>
                          {r.generatedBy ? `${r.generatedBy.firstName} ${r.generatedBy.lastName}` : 'Planificateur'}
                        </div>
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <Button variant="soft" size="xs" icon="eye" onClick={() => openArchive(r)}>Ouvrir</Button>
                        <Button variant="ghost" size="xs" icon="download" onClick={() => downloadReportPdf(r._id, r.reportNumber)}>PDF</Button>
                        <Button variant="ghost" size="xs" icon="file-text" onClick={() => downloadReportCsv(r._id, r.reportNumber)}>CSV</Button>
                        {isAdmin && <Button variant="ghost" size="xs" icon="trash" onClick={() => removeArchive(r)}>Suppr.</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Rapport archivé ouvert */}
      {opened && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'white', borderRadius: 16, width: 900, maxHeight: '92vh', overflowY: 'auto', padding: 28, boxShadow: '0 20px 60px rgba(0,0,0,0.18)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 18, fontWeight: 800 }}>{opened.reportNumber}</span>
                  {opened.scheduled && <Badge tone="info" size="sm">Automatique</Badge>}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4 }}>{opened.title}</div>
                <div style={{ fontSize: 12, color: 'var(--neutral-500)', marginTop: 2 }}>
                  Généré le {fmtDateTime(opened.generatedAt)}
                  {opened.generatedBy ? ` par ${opened.generatedBy.firstName} ${opened.generatedBy.lastName}` : ''}
                </div>
              </div>
              <button onClick={() => setOpened(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4 }}>
                <Icon name="x" size={18} color="var(--neutral-400)"/>
              </button>
            </div>

            {opened.payload
              ? <PayloadView payload={opened.payload}/>
              : <div style={{ fontSize: 13, color: 'var(--neutral-400)' }}>Contenu indisponible.</div>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 20 }}>
              <Button variant="ghost" icon="download" onClick={() => downloadReportPdf(opened._id, opened.reportNumber)}>PDF</Button>
              <Button variant="ghost" icon="file-text" onClick={() => downloadReportCsv(opened._id, opened.reportNumber)}>CSV</Button>
              {opened.payload && (
                <Button variant="secondary" icon="download"
                  onClick={() => exportExcel(opened.title, opened.reportNumber, opened.payload!)}>Excel</Button>
              )}
              <Button variant="primary" onClick={() => setOpened(null)}>Fermer</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
