import React from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Patient, MedicalRecord, User } from '../types';

/**
 * Harnais de rendu des écrans.
 *
 * Les pages lisent le routeur, l'utilisateur connecté et les paramètres de
 * l'établissement. Le routeur est fourni ici ; les contextes et les services
 * réseau sont simulés par chaque test (`vi.mock`), ce qui garde les tests
 * déterministes et sans appel réseau.
 */

export function renderPage(ui: React.ReactElement, options?: RenderOptions) {
  return render(<MemoryRouter>{ui}</MemoryRouter>, options);
}

// ── Jeux de données ───────────────────────────────────────────────────────────

export const mockUser = (over: Partial<User> = {}): User => ({
  _id:       'u-admin',
  email:     'admin@test.sn',
  role:      'admin',
  firstName: 'Admin',
  lastName:  'Test',
  isActive:  true,
  ...over,
} as User);

export const mockPatient = (over: Partial<Patient> = {}): Patient => ({
  _id:       'p-1',
  patientId: 'PAT-2026-0001',
  user: {
    _id: 'u-1', email: 'awa.sarr@test.sn', role: 'patient',
    firstName: 'Awa', lastName: 'Sarr', phone: '+221770000000', isActive: true,
  },
  dateOfBirth:       '1992-03-14',
  gender:            'F',
  bloodGroup:        'O+',
  allergies:         ['Pénicilline'],
  chronicConditions: ['Hypertension'],
  insurance:         { provider: 'IPM Sonatel', memberId: 'IPM-0012', coverage: 80 },
  address:           { street: 'Rue 10', city: 'Dakar', region: 'Dakar', country: 'Sénégal' },
  emergencyContact:  { name: 'Modou Sarr', phone: '+221771111111', relationship: 'Époux' },
  isVip:             false,
  doctors:           [],
  ...over,
} as unknown as Patient);

export const mockRecord = (over: Partial<MedicalRecord> = {}): MedicalRecord => ({
  _id:            'r-1',
  patient:        'p-1',
  doctor:         { _id: 'd-1', specialty: 'Cardiologie', user: { firstName: 'Aminata', lastName: 'Diallo' } },
  date:           '2026-11-01T09:00:00.000Z',
  type:           'consultation',
  diagnosis:      'Hypertension légère',
  treatment:      'Régime hyposodé',
  prescriptions:  [],
  documents:      [],
  isConfidential: false,
  ...over,
} as unknown as MedicalRecord);

/** Réponse paginée de la liste des patients. */
export const mockPatientsResponse = (patients: Patient[] = [mockPatient()]) => ({
  patients, total: patients.length, page: 1, totalPages: 1,
});
