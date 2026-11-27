import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useModules, AppModules } from '../../context/SettingsContext';
import { useAuth } from '../../context/AuthContext';
import { permissionIdOf, isGuardedModule } from '../../lib/permissions';
import Icon from '../ui/Icon';
import Button from '../ui/Button';

const MODULE_LABELS: Partial<Record<keyof AppModules, string>> = {
  dpe:               'Dossier Patient (DPE)',
  admissions:        'Bureau des entrées',
  hospitalisation:   'Hospitalisation',
  urgences:          'Urgences',
  agenda:            'Agenda & RDV',
  consultations:     'Consultations',
  teleconsultation:  'Téléconsultation',
  bloc:              'Bloc opératoire',
  maternite:         'Maternité',
  laboratoire:       'Laboratoire',
  imagerie:          'Imagerie médicale',
  pharmacie:         'Pharmacie & Stock',
  soinsInfirmiers:   'Soins infirmiers',
  facturation:       'Facturation',
  paiements:         'Caisse & Paiements',
  assurances:        'Assurances & Mutuelles',
  comptabilite:      'Comptabilité',
  approvisionnement: 'Approvisionnement',
  personnel:         'Personnel RH',
  planning:          'Planning & Gardes',
  conges:            'Congés & Absences',
  analytique:        'Analytique',
  rapports:          'Rapports',
  qualite:           'Qualité & Incidents',
  notifications:     'Notifications',
  messagerie:        'Messagerie',
  portailPatient:    'Portail patient',
  equipements:       'Équipements',
  transport:         'Transport',
  morgue:            'Morgue',
};

interface ModuleGuardProps {
  module: keyof AppModules;
  /**
   * 'staff' (défaut) : message interne, avec raccourci vers les paramètres.
   * 'public' : message destiné aux patients (portail), sans référence à l'administration.
   */
  audience?: 'staff' | 'public';
  children: React.ReactNode;
}

const ModuleGuard: React.FC<ModuleGuardProps> = ({ module, audience = 'staff', children }) => {
  const modules    = useModules();
  const { user, hasPermission } = useAuth();
  const navigate   = useNavigate();

  // 1. Module désactivé au niveau paramètres — version patient
  if (!modules[module] && audience === 'public') {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--neutral-50)' }}>
        <div style={{ textAlign: 'center', maxWidth: 420, padding: '0 32px' }}>
          <div style={{ width: 80, height: 80, borderRadius: 20, background: 'var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Icon name="phone" size={36} color="var(--neutral-400)"/>
          </div>
          <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--neutral-900)' }}>
            Portail indisponible
          </h2>
          <p style={{ margin: '0 0 28px', color: 'var(--neutral-600)', lineHeight: 1.6, fontSize: 15 }}>
            Le portail patient n'est pas ouvert pour le moment. Contactez votre établissement
            pour prendre rendez-vous ou consulter votre dossier.
          </p>
          <Button variant="primary" size="md" icon="home" onClick={() => navigate('/')}>Retour à l'accueil</Button>
        </div>
      </div>
    );
  }

  // 1 bis. Module désactivé au niveau paramètres — version interne
  if (!modules[module]) {
    const label = MODULE_LABELS[module] ?? module;
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--neutral-50)', minHeight: 0 }}>
        <div style={{ textAlign: 'center', maxWidth: 440, padding: '0 32px' }}>
          <div style={{ width: 80, height: 80, borderRadius: 20, background: 'var(--neutral-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <Icon name="box" size={36} color="var(--neutral-400)"/>
          </div>
          <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--neutral-900)' }}>
            Module non activé
          </h2>
          <p style={{ margin: '0 0 8px', color: 'var(--neutral-600)', lineHeight: 1.6, fontSize: 15 }}>
            Le module <strong>{label}</strong> n'est pas activé pour votre structure.
          </p>
          <p style={{ margin: '0 0 28px', fontSize: 13.5, color: 'var(--neutral-500)' }}>
            Activez-le dans Paramètres → Modules actifs pour y accéder.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <Button variant="ghost" size="md" icon="arrow-left" onClick={() => navigate(-1)}>Retour</Button>
            <Button variant="primary" size="md" icon="settings" onClick={() => navigate('/settings')}>Aller aux paramètres</Button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Vérification permission rôle (admins passent toujours)
  if (user && user.role !== 'admin') {
    const permModule = permissionIdOf(module);
    if (isGuardedModule(module) && !hasPermission(permModule, 'view')) {
      const label = MODULE_LABELS[module] ?? module;
      return (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--neutral-50)', minHeight: 0 }}>
          <div style={{ textAlign: 'center', maxWidth: 440, padding: '0 32px' }}>
            <div style={{ width: 80, height: 80, borderRadius: 20, background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
              <Icon name="shield-off" size={36} color="#D97706"/>
            </div>
            <h2 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--neutral-900)' }}>
              Accès refusé
            </h2>
            <p style={{ margin: '0 0 8px', color: 'var(--neutral-600)', lineHeight: 1.6, fontSize: 15 }}>
              Votre rôle <strong>{user.roleRef?.name ?? user.role}</strong> ne permet pas d'accéder au module <strong>{label}</strong>.
            </p>
            <p style={{ margin: '0 0 28px', fontSize: 13.5, color: 'var(--neutral-500)' }}>
              Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
            </p>
            <Button variant="ghost" size="md" icon="arrow-left" onClick={() => navigate(-1)}>Retour</Button>
          </div>
        </div>
      );
    }
  }

  return <>{children}</>;
};

export default ModuleGuard;
