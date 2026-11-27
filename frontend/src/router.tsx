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
const Approvisionnement = lazy(() => import('./pages/Approvisionnement'));
const Facturation   = lazy(() => import('./pages/Facturation'));
const Analytique    = lazy(() => import('./pages/Analytique'));
const Blog            = lazy(() => import('./pages/Blog'));
const BlogDetail      = lazy(() => import('./pages/BlogDetail'));
const ForgotPassword  = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword   = lazy(() => import('./pages/ResetPassword'));
const Planning           = lazy(() => import('./pages/Planning'));
const Hospitalisation    = lazy(() => import('./pages/Hospitalisation'));
const SoinsInfirmiers    = lazy(() => import('./pages/SoinsInfirmiers'));
const CongesAbsences     = lazy(() => import('./pages/CongesAbsences'));
const Imagerie           = lazy(() => import('./pages/Imagerie'));
const Qualite            = lazy(() => import('./pages/Qualite'));
const Morgue             = lazy(() => import('./pages/Morgue'));
const Equipements        = lazy(() => import('./pages/Equipements'));
const Bloc               = lazy(() => import('./pages/Bloc'));
const Maternite          = lazy(() => import('./pages/Maternite'));
const Comptabilite       = lazy(() => import('./pages/Comptabilite'));
const Caisse             = lazy(() => import('./pages/Caisse'));
const Assurances         = lazy(() => import('./pages/Assurances'));
const Admissions         = lazy(() => import('./pages/Admissions'));
const Rapports           = lazy(() => import('./pages/Rapports'));
const Transport          = lazy(() => import('./pages/Transport'));
const Messagerie         = lazy(() => import('./pages/Messagerie'));

// ── Skeleton de chargement ────────────────────────────────────────────────────
const Loader = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--neutral-50)' }}>
    <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }} />
  </div>
);
const wrap = (el: React.ReactNode) => <Suspense fallback={<Loader />}>{el}</Suspense>;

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
          { index: true,                       element: wrap(<Home />) },
          { path: 'login',                     element: wrap(<Login />) },
          { path: 'forgot-password',           element: wrap(<ForgotPassword />) },
          { path: 'reset-password/:token',     element: wrap(<ResetPassword />) },
          { path: 'blog',                      element: wrap(<Blog />) },
          { path: 'blog/:slug',                element: wrap(<BlogDetail />) },
        ],
      },

      // Portail patient — inaccessible si le module est désactivé
      { path: 'portal', element: wrap(<ModuleGuard module="portailPatient" audience="public"><Portal /></ModuleGuard>) },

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
          { path: 'agenda',          element: wrap(<ModuleGuard module="agenda">          <Agenda /></ModuleGuard>) },
          { path: 'patients',        element: wrap(<ModuleGuard module="dpe">             <Patients /></ModuleGuard>) },
          { path: 'consultations',   element: wrap(<ModuleGuard module="consultations">   <Consultations /></ModuleGuard>) },
          { path: 'teleconsult',     element: wrap(<ModuleGuard module="teleconsultation"><Teleconsult /></ModuleGuard>) },
          { path: 'urgences',        element: wrap(<ModuleGuard module="urgences">        <Urgences /></ModuleGuard>) },

          // Modules para-médicaux
          { path: 'pharmacy',        element: wrap(<ModuleGuard module="pharmacie">       <Pharmacie /></ModuleGuard>) },
          { path: 'laboratoire',     element: wrap(<ModuleGuard module="laboratoire">     <Laboratoire /></ModuleGuard>) },
          { path: 'imagerie',        element: wrap(<ModuleGuard module="imagerie">        <Imagerie /></ModuleGuard>) },
          { path: 'qualite',         element: wrap(<ModuleGuard module="qualite">          <Qualite /></ModuleGuard>) },
          { path: 'morgue',          element: wrap(<ModuleGuard module="morgue">           <Morgue /></ModuleGuard>) },
          { path: 'equipements',     element: wrap(<ModuleGuard module="equipements">     <Equipements /></ModuleGuard>) },
          { path: 'bloc',            element: wrap(<ModuleGuard module="bloc">            <Bloc /></ModuleGuard>) },
          { path: 'maternite',       element: wrap(<ModuleGuard module="maternite">       <Maternite /></ModuleGuard>) },
          { path: 'comptabilite',    element: wrap(<ModuleGuard module="comptabilite">    <Comptabilite /></ModuleGuard>) },
          { path: 'transport',       element: wrap(<ModuleGuard module="transport">       <Transport /></ModuleGuard>) },
          { path: 'messagerie',      element: wrap(<ModuleGuard module="messagerie">      <Messagerie /></ModuleGuard>) },

          // Modules administratifs
          { path: 'billing',         element: wrap(<ModuleGuard module="facturation">     <Facturation /></ModuleGuard>) },
          { path: 'caisse',          element: wrap(<ModuleGuard module="paiements">       <Caisse /></ModuleGuard>) },
          { path: 'assurances',      element: wrap(<ModuleGuard module="assurances">      <Assurances /></ModuleGuard>) },
          { path: 'approvisionnement', element: wrap(<ModuleGuard module="approvisionnement"><Approvisionnement /></ModuleGuard>) },

          // Modules RH
          { path: 'staff',              element: wrap(<ModuleGuard module="personnel">       <Staff /></ModuleGuard>) },
          { path: 'planning',           element: wrap(<ModuleGuard module="planning">        <Planning /></ModuleGuard>) },
          { path: 'admissions',         element: wrap(<ModuleGuard module="admissions">      <Admissions /></ModuleGuard>) },
          { path: 'hospitalisation',    element: wrap(<ModuleGuard module="hospitalisation"> <Hospitalisation /></ModuleGuard>) },
          { path: 'soins',              element: wrap(<ModuleGuard module="soinsInfirmiers"> <SoinsInfirmiers /></ModuleGuard>) },
          { path: 'conges',             element: wrap(<ModuleGuard module="conges">          <CongesAbsences /></ModuleGuard>) },

          // Analytique
          { path: 'analytics',       element: wrap(<ModuleGuard module="analytique">      <Analytique /></ModuleGuard>) },
          { path: 'rapports',        element: wrap(<ModuleGuard module="rapports">        <Rapports /></ModuleGuard>) },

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
