import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';
import type { User } from '../types';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PatientProfile {
  _id: string;
  patientId?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  allergies: string[];
  chronicConditions: string[];
  insurance: { provider: string; memberId: string; coverage: number };
  isVip: boolean;
  user: User;
  address?: { street?: string; city?: string; region?: string; country?: string };
  emergencyContact?: { name?: string; phone?: string; relationship?: string };
}

interface PatientAuthContextType {
  user:            User | null;
  profile:         PatientProfile | null;
  isLoading:       boolean;
  isAuthenticated: boolean; // true uniquement si role === 'patient'
  logout:          () => void;
}

// ── Contexte ──────────────────────────────────────────────────────────────────

const PatientAuthContext = createContext<PatientAuthContextType>({
  user: null, profile: null, isLoading: true, isAuthenticated: false,
  logout: () => {},
});

// ── Provider ──────────────────────────────────────────────────────────────────

export const PatientAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const [profile,     setProfile]     = useState<PatientProfile | null>(null);
  const [profLoading, setProfLoading] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated || user?.role !== 'patient') { setProfile(null); return; }
    setProfLoading(true);
    api.get('/patients/me')
      .then(r => setProfile(r.data.patient))
      .catch(() => setProfile(null))
      .finally(() => setProfLoading(false));
  }, [authLoading, isAuthenticated, user]);

  const isPatient = !authLoading && isAuthenticated && user?.role === 'patient';
  const isLoading = authLoading || (isPatient && profLoading && !profile);

  return (
    <PatientAuthContext.Provider value={{
      user:            isPatient ? user : null,
      profile,
      isLoading,
      isAuthenticated: isPatient,
      logout,
    }}>
      {children}
    </PatientAuthContext.Provider>
  );
};

export const usePatientAuth = () => useContext(PatientAuthContext);
