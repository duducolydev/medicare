import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { PatientAuthProvider, usePatientAuth } from '../../context/PatientAuthContext';
import PatientSidebar from './PatientSidebar';
import PatientTopbar from './PatientTopbar';
import type { Section } from './shared';
import HomeSection          from './sections/HomeSection';
import BookingSection       from './sections/BookingSection';
import AppointmentsSection  from './sections/AppointmentsSection';
import ConsultationsSection from './sections/ConsultationsSection';
import AnalysesSection      from './sections/AnalysesSection';
import ImagingSection       from './sections/ImagingSection';
import TraitementsSection   from './sections/TraitementsSection';
import FacturesSection      from './sections/FacturesSection';
import DocumentsSection     from './sections/DocumentsSection';
import TeleconsultSection   from './sections/TeleconsultSection';
import ProfileSection       from './sections/ProfileSection';

/**
 * Portail patient : espace personnel du patient (rendez-vous, résultats,
 * documents, factures).
 *
 * Le fichier unique de ~2 360 lignes a été découpé en une section par
 * fichier, sans changer le comportement ; les tests de rendu posés avant le
 * découpage servent de contrôle.
 */

function PortalContent() {
  const { isAuthenticated, isLoading } = usePatientAuth();
  const [section, setSection] = useState<Section>('home');

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--neutral-50)' }}>
        <div className="skeleton" style={{ width: 48, height: 48, borderRadius: '50%' }}/>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace/>;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--neutral-50)' }}>
      <PatientSidebar active={section} onNavigate={setSection}/>
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <PatientTopbar section={section}/>
        <main style={{ flex: 1, overflow: 'auto' }}>
          {section === 'home'          && <HomeSection          onNavigate={setSection}/>}
          {section === 'booking'       && <BookingSection      onBack={() => setSection('home')}/>}
          {section === 'appointments'  && <AppointmentsSection onBook={() => setSection('booking')}/>}
          {section === 'consultations' && <ConsultationsSection/>}
          {section === 'analyses'      && <AnalysesSection/>}
          {section === 'imagerie'      && <ImagingSection/>}
          {section === 'traitements'   && <TraitementsSection/>}
          {section === 'factures'      && <FacturesSection/>}
          {section === 'documents'     && <DocumentsSection/>}
          {section === 'teleconsult'   && <TeleconsultSection/>}
          {section === 'profile'       && <ProfileSection/>}
        </main>
      </div>
    </div>
  );
}

// ── Export ────────────────────────────────────────────────────────────────────

export default function Portal() {
  return (
    <PatientAuthProvider>
      <PortalContent/>
    </PatientAuthProvider>
  );
}
