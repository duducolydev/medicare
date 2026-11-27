import React from 'react';
import { usePermissions } from '../../hooks/usePermissions';
import type { AppModules } from '../../context/SettingsContext';
import type { RoleAction } from '../../types';

interface CanProps {
  /** Clé de module de l'interface (`dpe`, `facturation`, `paiements`…) */
  module:   keyof AppModules | string;
  action:   RoleAction;
  children: React.ReactNode;
  /** Affiché à la place quand le droit manque (rien par défaut) */
  fallback?: React.ReactNode;
}

/**
 * Affiche ses enfants seulement si le rôle en a le droit.
 *
 * ```tsx
 * <Can module="facturation" action="create">
 *   <Button icon="plus">Nouvelle facture</Button>
 * </Can>
 * ```
 *
 * Le serveur reste l'autorité : ce composant évite de proposer une action
 * vouée au 403, il ne la protège pas.
 */
const Can: React.FC<CanProps> = ({ module, action, children, fallback = null }) => {
  const { can } = usePermissions();
  return <>{can(module, action) ? children : fallback}</>;
};

export default Can;
