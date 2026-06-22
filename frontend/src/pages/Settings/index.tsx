import React, { useState } from 'react';
import { useSettings } from '../../context/SettingsContext';
import Icon from '../../components/ui/Icon';
import Topbar from '../../components/layout/Topbar';
import TabGeneral      from './tabs/General';
import TabModules      from './tabs/Modules';
import TabRoles        from './tabs/Roles';
import TabUsers        from './tabs/Users';
import TabPreferences  from './tabs/Preferences';
import TabHours        from './tabs/Hours';
import TabNotifications from './tabs/Notifications';
import TabSecurity     from './tabs/Security';
import TabLaboratoire  from './tabs/Laboratoire';
import TabPharmacie   from './tabs/Pharmacie';
import TabImagerie    from './tabs/Imagerie';
import TabVitrine     from './tabs/Vitrine';
import TabAuditLog   from './tabs/AuditLog';

type SectionId = 'general' | 'modules' | 'roles' | 'users' | 'preferences' | 'hours' | 'notifications' | 'security' | 'laboratoire' | 'pharmacie' | 'imagerie' | 'vitrine' | 'audit';

const SECTIONS: { id: SectionId; label: string; icon: string; description: string }[] = [
  { id: 'general',       label: 'Identité & branding',     icon: 'building',   description: 'Nom, logo, couleurs, coordonnées'      },
  { id: 'modules',       label: 'Modules actifs',           icon: 'box',        description: 'Activez les fonctionnalités de l\'app' },
  { id: 'roles',         label: 'Rôles & permissions',      icon: 'shield',     description: 'Droits d\'accès par rôle'              },
  { id: 'users',         label: 'Utilisateurs',             icon: 'users',      description: 'Gérez le personnel et leurs accès'     },
  { id: 'preferences',   label: 'Préférences régionales',   icon: 'globe',      description: 'Langue, devise, formats'               },
  { id: 'hours',         label: 'Horaires d\'ouverture',    icon: 'clock',      description: 'Jours et plages horaires d\'activité'  },
  { id: 'notifications', label: 'Notifications',            icon: 'bell',       description: 'SMS, email, rappels'                   },
  { id: 'security',      label: 'Sécurité',                 icon: 'shield',     description: 'Sessions, mots de passe, 2FA'          },
  { id: 'laboratoire',  label: 'Catalogue d\'analyses',   icon: 'flask',      description: 'Gérez les analyses et leurs tarifs'    },
  { id: 'pharmacie',   label: 'Catalogue médicaments',  icon: 'package',    description: 'Médicaments, formes, prix, seuils alerte'    },
  { id: 'imagerie',  label: 'Catalogue imagerie',    icon: 'camera',     description: 'Types d\'examens, tarifs, préparations'       },
  { id: 'vitrine',    label: 'Page d\'accueil vitrine', icon: 'layout',     description: 'Contenu dynamique de la page publique'   },
  { id: 'audit',      label: 'Journal d\'audit',        icon: 'clock',      description: 'Historique de toutes les actions du système' },
];

export default function Settings() {
  const { settings } = useSettings();
  const [active, setActive] = useState<SectionId>('general');
  const current = SECTIONS.find(s => s.id === active)!;

  return (
    <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <Topbar title="Paramètres" subtitle={settings?.structureName?.toUpperCase()} compact />

      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
        {/* ── Sidebar nav ── */}
        <nav style={{ width: 260, background: 'white', borderRight: '1px solid var(--neutral-100)', padding: '20px 12px', overflowY: 'auto', flexShrink: 0 }}>
          {SECTIONS.map(s => {
            const isActive = s.id === active;
            return (
              <button key={s.id} onClick={() => setActive(s.id)} style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                padding: '11px 14px', borderRadius: 10, marginBottom: 2, textAlign: 'left',
                background: isActive ? 'var(--primary-50)' : 'transparent',
                color: isActive ? 'var(--primary-700)' : 'var(--neutral-700)',
                fontWeight: isActive ? 600 : 500, fontSize: 13.5,
                transition: 'all 0.15s',
              }}>
                <Icon name={s.icon} size={17} strokeWidth={isActive ? 2 : 1.75} color="currentColor"/>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>{s.label}</div>
                  {isActive && <div style={{ fontSize: 11, color: 'var(--primary-500)', fontWeight: 400, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.description}</div>}
                </div>
                {isActive && <Icon name="chevron-right" size={14} color="var(--primary-400)"/>}
              </button>
            );
          })}
        </nav>

        {/* ── Contenu ── */}
        <main style={{ flex: 1, overflow: 'auto', background: 'var(--neutral-50)' }}>
          {/* Header section */}
          <div style={{ padding: '28px 36px 0' }}>
            <h2 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--neutral-900)' }}>
              {current.label}
            </h2>
            <p style={{ margin: '0 0 24px', fontSize: 14, color: 'var(--neutral-500)' }}>{current.description}</p>
          </div>

          {/* Onglet actif */}
          <div style={{ padding: '0 36px 40px' }}>
            {active === 'general'       && <TabGeneral />}
            {active === 'modules'       && <TabModules />}
            {active === 'roles'         && <TabRoles />}
            {active === 'users'         && <TabUsers />}
            {active === 'preferences'   && <TabPreferences />}
            {active === 'hours'         && <TabHours />}
            {active === 'notifications' && <TabNotifications />}
            {active === 'security'      && <TabSecurity />}
            {active === 'laboratoire'   && <TabLaboratoire />}
            {active === 'pharmacie'     && <TabPharmacie />}
            {active === 'imagerie'      && <TabImagerie />}
            {active === 'vitrine'       && <TabVitrine />}
            {active === 'audit'         && <TabAuditLog />}
          </div>
        </main>
      </div>
    </div>
  );
}
