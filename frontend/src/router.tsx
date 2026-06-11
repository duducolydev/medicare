import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import App from './App';
import PublicLayout  from './components/layout/PublicLayout';
import AdminLayout   from './components/layout/AdminLayout';
import AuthGuard     from './components/guards/AuthGuard';
import ModuleGuard   from './components/guards/ModuleGuard';

// ── Pages chargées en lazy ────────────────────────────────────────────────────
const Home          = lazy(() => import('./pages/Home'));
const Login         = lazy(() => import('./pages/Login'));
const Dashboard     = lazy(() => import('./pages/Dashboard'));
const Agenda        = lazy(() => import('./pages/Agenda'));
const Portal        = lazy(() => import('./pages/Portal'));
const Patients      = lazy(() => import('./pages/Patients'));
const Staff         = lazy(() => import('./pages/Staff'));
const Settings      = lazy(() => import('./pages/Settings'));
const Consultations = lazy(() => import('./pages/Consultations'));
const Teleconsult   = lazy(() => import('./pages/Teleconsult'));
const Profile       = lazy(() => import('./pages/Profile'));
const Urgences      = lazy(() => import('./pages/Urgences'));
const Laboratoire   = lazy(() => import('./pages/Laboratoire'));
const Pharmacie     = lazy(() => import('./pages/Pharmacie'));
const Facturation   = lazy(() => import('./pages/Facturation'));

// ── Skeleton de chargement ────────────────────────────────────────────────────
const Loader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--neutral-50)' }}>
    <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }} />
  </div>
);
const wrap = (el: React.ReactNode) => <Suspense fallback={<Loader />}>{el}</Suspense>;

/**
 * Placeholder générique pour les modules à venir.
 * Affiche le ModuleGuard + message "en développement".
 * Remplacer par la vraie page une fois développée.
 */
const ComingSoon: React.FC<{ label: string }> = ({ label }) => (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--neutral-50)' }}>
    <div style={{ textAlign: 'center', padding: 40 }}>
      <div style={{ fontSize: 40, marginBottom: 16 }}>🚧</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--neutral-900)', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 14, color: 'var(--neutral-500)' }}>Ce module est en cours de développement.</div>
    </div>
  </div>
);

// ── Routes ────────────────────────────────────────────────────────────────────
export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      // Publiques
      {
        element: <PublicLayout />,
        children: [
          { index: true,       element: wrap(<Home />) },
          { path: 'login',     element: wrap(<Login />) },
        ],
      },

      // Portail patient
      { path: 'portal', element: wrap(<Portal />) },

      // Zone clinique protégée (auth + rôle)
      {
        element: (
          <AuthGuard allowedRoles={['admin', 'doctor', 'staff']}>
            <AdminLayout />
          </AuthGuard>
        ),
        children: [
          // Dashboard — toujours visible
          { path: 'dashboard', element: wrap(<Dashboard />) },

          // Modules cliniques
          { path: 'agenda',          element: wrap(<ModuleGuard module="agenda">         <Agenda /></ModuleGuard>) },
          { path: 'patients',        element: wrap(<ModuleGuard module="dpe">            <Patients /></ModuleGuard>) },
          { path: 'consultations',   element: wrap(<ModuleGuard module="consultations">  <Consultations /></ModuleGuard>) },
          { path: 'teleconsult',     element: wrap(<ModuleGuard module="teleconsultation"><Teleconsult /></ModuleGuard>) },
          { path: 'hospitalisation', element: wrap(<ModuleGuard module="hospitalisation"><ComingSoon label="Hospitalisation" /></ModuleGuard>) },
          { path: 'urgences',        element: wrap(<ModuleGuard module="urgences">       <Urgences /></ModuleGuard>) },

          // Modules para-médicaux
          { path: 'pharmacy',        element: wrap(<ModuleGuard module="pharmacie">      <Pharmacie /></ModuleGuard>) },
          { path: 'laboratoire',     element: wrap(<ModuleGuard module="laboratoire">    <Laboratoire /></ModuleGuard>) },
          { path: 'imagerie',        element: wrap(<ModuleGuard module="imagerie">       <ComingSoon label="Imagerie médicale" /></ModuleGuard>) },
          { path: 'soins',           element: wrap(<ModuleGuard module="soinsInfirmiers"><ComingSoon label="Soins infirmiers" /></ModuleGuard>) },

          // Modules administratifs
          { path: 'billing',         element: wrap(<ModuleGuard module="facturation">    <Facturation /></ModuleGuard>) },
          { path: 'paiements',       element: wrap(<ModuleGuard module="paiements">      <ComingSoon label="Paiements" /></ModuleGuard>) },
          { path: 'assurances',      element: wrap(<ModuleGuard module="assurances">     <ComingSoon label="Assurances & Mutuelles" /></ModuleGuard>) },
          { path: 'comptabilite',    element: wrap(<ModuleGuard module="comptabilite">   <ComingSoon label="Comptabilité" /></ModuleGuard>) },
          { path: 'approvisionnement',element:wrap(<ModuleGuard module="approvisionnement"><ComingSoon label="Approvisionnement" /></ModuleGuard>) },

          // Modules RH
          { path: 'staff',           element: wrap(<ModuleGuard module="personnel">      <Staff /></ModuleGuard>) },
          { path: 'planning',        element: wrap(<ModuleGuard module="planning">       <ComingSoon label="Planning & Gardes" /></ModuleGuard>) },
          { path: 'conges',          element: wrap(<ModuleGuard module="conges">         <ComingSoon label="Congés & Absences" /></ModuleGuard>) },

          // Analytique
          { path: 'analytics',       element: wrap(<ModuleGuard module="analytique">     <ComingSoon label="Analytique" /></ModuleGuard>) },
          { path: 'rapports',        element: wrap(<ModuleGuard module="rapports">       <ComingSoon label="Rapports & Stats" /></ModuleGuard>) },
          { path: 'qualite',         element: wrap(<ModuleGuard module="qualite">        <ComingSoon label="Qualité & Incidents" /></ModuleGuard>) },

          // Profil utilisateur — toujours visible
          { path: 'profile', element: wrap(<Profile />) },

          // Paramètres — toujours visible pour admin
          { path: 'settings', element: wrap(<Settings />) },
        ],
      },

      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
