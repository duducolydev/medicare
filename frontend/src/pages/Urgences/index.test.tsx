import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser } from '../../test/harness';

/**
 * Écran Urgences — filet posé avant le découpage du fichier.
 *
 * L'écran est un tableau de bord de tri : il range les passages par état
 * (attente, prise en charge, sortie), affiche le niveau de triage et permet
 * de filtrer. Un patient rangé dans la mauvaise colonne, c'est une attente
 * qui ne se voit pas. Ces tests doivent rester verts à l'identique après
 * extraction des sous-composants.
 */

const authState = vi.hoisted(() => ({ user: null as any }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, hasPermission: () => true }),
}));

vi.mock('../../hooks/usePermissions', () => ({
  usePermissions: () => ({
    can: () => true, canView: () => true, canCreate: () => true,
    canEdit: () => true, canDelete: () => true, canExport: () => true, canWrite: () => true,
  }),
}));

vi.mock('../../context/SettingsContext', () => ({
  useCurrencySymbol: () => 'FCFA',
  useDateFormatter: () => ({
    fmtDate:     (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
    fmtTime:     () => '09:00',
    fmtDateTime: (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
  }),
  useModules: () => ({}),
}));

const emergency = vi.hoisted(() => ({
  getEmergencies:           vi.fn(),
  createEmergency:          vi.fn(),
  updateEmergency:          vi.fn(),
  deleteEmergency:          vi.fn(),
  getDepartments:           vi.fn(),
  getActiveLinkedPatients:  vi.fn(),
  promoteToPatient:         vi.fn(),
  getPatientEmergencies:    vi.fn(),
}));
vi.mock('../../services/emergency', () => emergency);
vi.mock('../../services/staff',    () => ({ adminGetAllDoctors: vi.fn(async () => ({ doctors: [] })) }));
vi.mock('../../services/patients', () => ({ adminGetAllPatients: vi.fn(async () => ({ patients: [] })) }));
vi.mock('../../services/hospitalisation', () => ({ createAdmission: vi.fn() }));
vi.mock('../../services/rooms',    () => ({ getAvailableRooms: vi.fn(async () => ({ rooms: [] })) }));
vi.mock('../../services/morgue',   () => ({ admitBody: vi.fn() }));
vi.mock('../../lib/confirm',       () => ({ confirmDelete: vi.fn(async () => true) }));

import Urgences from './index';

// ── Jeux de données ───────────────────────────────────────────────────────────

/** L'écran filtre sur la date du jour : les passages doivent y être datés. */
const today = () => new Date().toISOString();

const passage = (over: Record<string, unknown> = {}) => ({
  _id: 'e-1', patientName: 'Awa Sarr', patientAge: 34, patientGender: 'F',
  triageLevel: 3, status: 'waiting', motif: 'Douleur thoracique',
  arrivalTime: today(),
  vitals: { bloodPressure: '150/95', heartRate: 92, temperature: 37.4 },
  createdBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test', role: 'staff' },
  ...over,
});

beforeEach(() => {
  authState.user = mockUser();
  emergency.getEmergencies.mockResolvedValue({ emergencies: [passage()] });
  emergency.getDepartments.mockResolvedValue({ departments: [{ _id: 'dep-1', name: 'Médecine générale', code: 'mg', icon: 'stethoscope' }] });
});

describe('Écran Urgences', () => {
  it('affiche un passage en attente avec son motif', async () => {
    renderPage(<Urgences />);

    expect(await screen.findByText('Awa Sarr')).toBeInTheDocument();
    expect(screen.getByText(/Douleur thoracique/)).toBeInTheDocument();
  });

  it('affiche les états vides des trois colonnes', async () => {
    emergency.getEmergencies.mockResolvedValue({ emergencies: [] });

    renderPage(<Urgences />);

    await waitFor(() => expect(emergency.getEmergencies).toHaveBeenCalled());
    expect(await screen.findByText('Aucun patient en attente')).toBeInTheDocument();
    expect(screen.getByText('Aucune prise en charge en cours')).toBeInTheDocument();
    expect(screen.getByText('Aucune sortie ce jour')).toBeInTheDocument();
  });

  /**
   * Le rangement par colonne est la fonction même de l'écran : un patient pris
   * en charge ne doit plus apparaître comme en attente.
   */
  it('range les passages selon leur état', async () => {
    emergency.getEmergencies.mockResolvedValue({
      emergencies: [
        passage(),
        passage({ _id: 'e-2', patientName: 'Modou Fall', status: 'in-progress', motif: 'Fracture' }),
        passage({ _id: 'e-3', patientName: 'Bineta Ndiaye', status: 'discharged', motif: 'Fièvre', orientation: 'domicile' }),
      ],
    });

    renderPage(<Urgences />);

    await screen.findByText('Awa Sarr');
    expect(screen.getByText('Modou Fall')).toBeInTheDocument();
    expect(screen.getByText('Bineta Ndiaye')).toBeInTheDocument();
    // Les colonnes vides ont disparu, chacune ayant son occupant
    expect(screen.queryByText('Aucun patient en attente')).not.toBeInTheDocument();
    expect(screen.queryByText('Aucune prise en charge en cours')).not.toBeInTheDocument();
    expect(screen.queryByText('Aucune sortie ce jour')).not.toBeInTheDocument();
  });

  it('recherche un patient par son nom', async () => {
    emergency.getEmergencies.mockResolvedValue({
      emergencies: [passage(), passage({ _id: 'e-2', patientName: 'Modou Fall' })],
    });

    renderPage(<Urgences />);
    await screen.findByText('Awa Sarr');

    await userEvent.type(screen.getByPlaceholderText(/Rechercher un patient/), 'Modou');

    expect(screen.getByText('Modou Fall')).toBeInTheDocument();
    expect(screen.queryByText('Awa Sarr')).not.toBeInTheDocument();
  });

  /** Le niveau de triage commande la priorité : il doit être lisible. */
  it('affiche le niveau de triage du passage', async () => {
    emergency.getEmergencies.mockResolvedValue({
      emergencies: [passage({ triageLevel: 1, motif: 'Arrêt cardiaque' })],
    });

    renderPage(<Urgences />);

    await screen.findByText('Awa Sarr');
    expect(screen.getByText(/Arrêt cardiaque/)).toBeInTheDocument();
    // Le niveau 1 porte son libellé de réanimation
    expect(screen.getAllByText(/Réanimation|Niveau 1|^1$/).length).toBeGreaterThan(0);
  });

  it('recharge les passages en changeant de date', async () => {
    renderPage(<Urgences />);
    await screen.findByText('Awa Sarr');
    emergency.getEmergencies.mockClear();

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    await userEvent.clear(dateInput);
    await userEvent.type(dateInput, '2026-11-01');

    await waitFor(() => expect(emergency.getEmergencies).toHaveBeenCalled());
    expect(emergency.getEmergencies.mock.calls[emergency.getEmergencies.mock.calls.length - 1][0]).toMatchObject({ dateFrom: '2026-11-01' });
  });

  it('ouvre le formulaire de nouveau passage', async () => {
    renderPage(<Urgences />);
    await screen.findByText('Awa Sarr');

    await userEvent.click(screen.getAllByRole('button', { name: /Nouveau patient/ })[0]);

    expect(await screen.findByText('Nouveau patient aux urgences')).toBeInTheDocument();
  });
});
