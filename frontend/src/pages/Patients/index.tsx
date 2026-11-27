import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import PatientDossier from './PatientDossier';
import PatientsList from './PatientsList';

/**
 * Écran Patients (DPE) : liste et dossier d'un patient.
 *
 * Le fichier unique de ~2 360 lignes a été découpé par responsabilité — liste,
 * dossier, modales, champs partagés — sans changer le comportement : les tests
 * de rendu posés avant le découpage servent de contrôle.
 */

export default function Patients() {
  const [view,       setView]       = useState<'list' | 'dossier'>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const location = useLocation();

  useEffect(() => {
    const state = location.state as { openPatientId?: string } | null;
    if (state?.openPatientId) {
      setSelectedId(state.openPatientId);
      setView('dossier');
      window.history.replaceState({}, '', location.pathname);
    }
  }, [location.state, location.pathname]);

  if (view === 'dossier' && selectedId) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <PatientDossier
          patientId={selectedId}
          onBack={() => { setView('list'); setSelectedId(null); }}
        />
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <PatientsList onSelect={id => { setSelectedId(id); setView('dossier'); }}/>
    </div>
  );
}
