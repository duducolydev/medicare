import { useState, useEffect } from 'react';
import { useSettings, AppModules } from '../../../context/SettingsContext';
import { api } from '../../../services/api';
import Toggle from '../../../components/ui/Toggle';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/ui/Icon';

interface ModuleDef {
  key: keyof AppModules;
  label: string;
  desc: string;
  icon: string;
  required?: boolean;
  /**
   * Fonction assurée par un autre module, sans écran propre : elle suit l'état
   * de ce module et n'est pas basculable ici. Évite une bascule sans effet.
   */
  includedIn?: keyof AppModules;
  includedInLabel?: string;
}

const GROUPS: { label: string; color: string; modules: ModuleDef[] }[] = [
  {
    label: 'Clinique', color: 'var(--primary-700)',
    modules: [
      { key: 'dpe',              label: 'Dossier Patient (DPE)',  desc: 'Dossier médical électronique complet',          icon: 'users',       required: true },
      { key: 'admissions',       label: 'Admissions',             desc: 'Enregistrement et accueil des patients',         icon: 'user'             },
      { key: 'agenda',           label: 'Agenda & RDV',           desc: 'Prise de rendez-vous et planning médecins',      icon: 'calendar'         },
      { key: 'consultations',    label: 'Consultations',          desc: 'Notes SOAP, diagnostics, ordonnances',           icon: 'stethoscope'      },
      { key: 'teleconsultation', label: 'Téléconsultation',       desc: 'Consultations vidéo HD en ligne',                icon: 'video'            },
      { key: 'urgences',         label: 'Urgences',               desc: 'Triage et gestion des urgences 24/7',            icon: 'activity'         },
    ],
  },
  {
    label: 'Hospitalisation', color: '#7C3AED',
    modules: [
      { key: 'admissions',      label: 'Bureau des entrées', desc: "Dossiers d'admission, formalités et acomptes", icon: 'file-text'  },
      { key: 'hospitalisation', label: 'Hospitalisation',   desc: 'Gestion des lits, admissions et sorties',    icon: 'building'    },
      { key: 'soinsInfirmiers', label: 'Soins infirmiers',  desc: 'Feuilles de soins et transmissions',          icon: 'heart'       },
      { key: 'bloc',            label: 'Bloc opératoire',   desc: 'Planning des blocs et comptes-rendus',        icon: 'shield'      },
      { key: 'maternite',       label: 'Maternité',         desc: 'Suivi grossesse et accouchements',            icon: 'heart'       },
    ],
  },
  {
    label: 'Para-médical', color: '#0D9488',
    modules: [
      { key: 'laboratoire',  label: 'Laboratoire',         desc: 'Prescriptions et résultats d\'analyses',     icon: 'flask'        },
      { key: 'imagerie',     label: 'Imagerie médicale',   desc: 'Radiologie, échographie, gestion DICOM',     icon: 'camera'       },
      { key: 'pharmacie',    label: 'Pharmacie & Stock',   desc: 'Stock médicaments, délivrances, commandes',  icon: 'pill'         },
    ],
  },
  {
    label: 'Administratif & Financier', color: '#D97706',
    modules: [
      { key: 'facturation',      label: 'Facturation',            desc: 'Factures, devis et avoirs',                   icon: 'file'    },
      { key: 'paiements',        label: 'Caisse & Paiements',     desc: 'Encaissements, reçus, sessions de caisse et impayés', icon: 'wallet' },
      { key: 'assurances',       label: 'Assurances & Mutuelles', desc: 'Conventions, tiers payant et bordereaux de remboursement', icon: 'shield' },
      { key: 'comptabilite',     label: 'Comptabilité',           desc: 'Journal, bilan et exports comptables',        icon: 'chart-bar'},
      { key: 'approvisionnement',label: 'Approvisionnement',      desc: 'Commandes fournisseurs et inventaire',        icon: 'box'     },
    ],
  },
  {
    label: 'Ressources Humaines', color: '#DB2777',
    modules: [
      { key: 'personnel', label: 'Personnel',       desc: 'Fiches staff et documents RH',            icon: 'users'    },
      { key: 'planning',  label: 'Planning & Gardes',desc: 'Rotations, astreintes et planning mensuel',icon: 'calendar' },
      { key: 'conges',    label: 'Congés & Absences',desc: 'Demandes, validation et soldes de congés', icon: 'clock'    },
    ],
  },
  {
    label: 'Analytique & Qualité', color: '#0891B2',
    modules: [
      { key: 'analytique', label: 'Analytique',         desc: 'KPIs et tableaux de bord temps réel',      icon: 'chart-bar' },
      { key: 'rapports',   label: 'Rapports',           desc: "États d'activité par période, archivés et exportables", icon: 'file-text' },
      { key: 'qualite',    label: 'Qualité & Incidents', desc: 'Signalements et protocoles de qualité',   icon: 'shield'    },
    ],
  },
  {
    label: 'Communication & Portail', color: '#65A30D',
    modules: [
      { key: 'notifications', label: 'Notifications',      desc: 'SMS, email et rappels automatiques',    icon: 'bell'     },
      { key: 'messagerie',    label: 'Messagerie interne', desc: 'Chat entre membres du personnel',       icon: 'message'  },
      { key: 'portailPatient',label: 'Portail patient',    desc: 'Application mobile et web patient',     icon: 'phone'    },
    ],
  },
  {
    label: 'Modules avancés (Hôpital)', color: '#6B7280',
    modules: [
      { key: 'equipements', label: 'Équipements',  desc: 'Inventaire et maintenance du matériel',  icon: 'settings' },
      { key: 'transport',   label: 'Transport',    desc: 'Flotte d\'ambulances et dispatching',    icon: 'activity' },
      { key: 'morgue',      label: 'Morgue',       desc: 'Gestion des corps et certificats décès', icon: 'file'     },
    ],
  },
];

export default function TabModules() {
  const { settings, refresh } = useSettings();
  const [modules, setModules] = useState<AppModules>({ ...settings?.modules } as AppModules);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setModules({ ...settings?.modules } as AppModules); }, [settings]);

  const toggle = (key: keyof AppModules) => {
    setModules(m => ({ ...m, [key]: !m[key] }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await api.patch('/settings/modules', modules);
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally { setSaving(false); }
  };

  // Les fonctions rattachées à un autre module ne sont pas comptées à part :
  // leur bascule n'existe pas.
  const ownModules = GROUPS.flatMap(g => g.modules).filter(m => !m.includedIn);
  const activeCount = ownModules.filter(m => modules[m.key]).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 13.5, color: 'var(--neutral-600)' }}>
          <span style={{ fontWeight: 700, color: 'var(--primary-700)' }}>{activeCount}</span> modules actifs sur {ownModules.length}
        </div>
        <Button variant="primary" size="sm" icon="check" loading={saving} onClick={save}
          style={saved ? { background: 'var(--success-600)' } : undefined}>
          {saving ? 'Enregistrement…' : saved ? 'Enregistré !' : 'Enregistrer'}
        </Button>
      </div>

      {GROUPS.map(g => (
        <Card key={g.label} padding={24}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: g.color, flexShrink: 0 }}/>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--neutral-800)' }}>{g.label}</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {g.modules.map(m => {
              const locked = !!m.required || !!m.includedIn;
              const active = m.includedIn ? modules[m.includedIn] : modules[m.key];
              return (
                <div key={m.key} style={{
                  display: 'flex', alignItems: 'center', gap: 14,
                  padding: '14px 16px', borderRadius: 12,
                  background: active ? `${g.color}08` : 'var(--neutral-50)',
                  border: `1px solid ${active ? g.color + '30' : 'var(--neutral-200)'}`,
                  transition: 'all 0.2s',
                }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: active ? `${g.color}15` : 'var(--neutral-200)', color: active ? g.color : 'var(--neutral-400)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.2s' }}>
                    <Icon name={m.icon} size={18}/>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: active ? 'var(--neutral-900)' : 'var(--neutral-600)' }}>
                      {m.label}
                      {m.required && <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--neutral-400)', fontWeight: 400 }}>requis</span>}
                      {m.includedIn && (
                        <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--neutral-400)', fontWeight: 400 }}>
                          inclus dans {m.includedInLabel}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--neutral-500)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.desc}</div>
                  </div>
                  <Toggle checked={!!active} onChange={() => !locked && toggle(m.key)} disabled={locked} size="sm"/>
                </div>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}
