import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser } from '../../test/harness';

/**
 * Écran Hospitalisation — filet posé avant le découpage du fichier.
 *
 * L'écran suit les séjours en cours et l'occupation des chambres : un lit
 * compté libre alors qu'il est occupé, ou un séjour rangé dans le mauvais
 * onglet, se paient en place perdue. Ces tests doivent rester verts à
 * l'identique après extraction des sous-composants.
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

const hosp = vi.hoisted(() => ({
  getAdmissionStats:  vi.fn(),
  getAdmissions:      vi.fn(),
  createAdmission:    vi.fn(),
  updateAdmission:    vi.fn(),
  dischargeAdmission: vi.fn(),
  deleteAdmission:    vi.fn(),
}));
vi.mock('../../services/hospitalisation', () => hosp);

const rooms = vi.hoisted(() => ({
  getRooms:          vi.fn(),
  getAvailableRooms: vi.fn(),
  createRoom:        vi.fn(),
  updateRoom:        vi.fn(),
  deleteRoom:        vi.fn(),
}));
vi.mock('../../services/rooms', () => rooms);
vi.mock('../../services/staff',    () => ({ adminGetAllDoctors: vi.fn(async () => ({ doctors: [] })) }));
vi.mock('../../services/patients', () => ({ adminGetAllPatients: vi.fn(async () => ({ patients: [] })) }));
vi.mock('../../lib/confirm',       () => ({ confirmDelete: vi.fn(async () => true) }));

import Hospitalisation from './index';

// ── Jeux de données ───────────────────────────────────────────────────────────

const admission = (over: Record<string, unknown> = {}) => ({
  _id: 'a-1',
  patient:    { _id: 'p-1', patientId: 'PAT-2026-0001', user: { firstName: 'Awa', lastName: 'Sarr' } },
  doctor:     { _id: 'd-1', specialty: 'Cardiologie', user: { firstName: 'Aminata', lastName: 'Diallo' } },
  department: { _id: 'dep-1', name: 'Cardiologie', code: 'cardio', icon: 'heart' },
  room: '204', bedNumber: 'A',
  admissionDate: '2026-11-20T09:00:00.000Z',
  status: 'admitted', motif: 'Insuffisance cardiaque',
  admissionSource: 'urgences',
  createdBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test' },
  createdAt: '2026-11-20T09:00:00.000Z',
  ...over,
});

const stats = (over: Record<string, unknown> = {}) => ({
  admitted: 1, inCare: 0, dischargedToday: 0, totalActive: 1, avgStayDays: 3.5, ...over,
});

const room = (over: Record<string, unknown> = {}) => ({
  _id: 'rm-1', number: '204', floor: '2', type: 'standard', status: 'partial',
  department: { _id: 'dep-1', name: 'Cardiologie', code: 'cardio' },
  dailyRate: 15_000,
  beds: [
    { number: 'A', isOccupied: true },
    { number: 'B', isOccupied: false },
  ],
  ...over,
});

beforeEach(() => {
  authState.user = mockUser();
  hosp.getAdmissions.mockResolvedValue({ admissions: [admission()], total: 1, page: 1, totalPages: 1 });
  hosp.getAdmissionStats.mockResolvedValue(stats());
  // `getRooms` renvoie les chambres ET les statistiques d'occupation : sans
  // elles, la vue des chambres ne peut pas se rendre.
  rooms.getRooms.mockResolvedValue({
    rooms: [room()],
    stats: { total: 1, available: 0, partial: 1, full: 0, maintenance: 0, reserved: 0,
             totalBeds: 2, availableBeds: 1, occupiedBeds: 1, reservedBeds: 0 },
  });
  rooms.getAvailableRooms.mockResolvedValue({ rooms: [room()] });
});

describe('Écran Hospitalisation', () => {
  it('liste les séjours avec patient, chambre et motif', async () => {
    renderPage(<Hospitalisation />);

    expect(await screen.findByText(/Awa Sarr/)).toBeInTheDocument();
    expect(screen.getByText(/Insuffisance cardiaque/)).toBeInTheDocument();
    expect(screen.getByText(/204/)).toBeInTheDocument();
  });

  it('affiche un état vide sans hospitalisation', async () => {
    hosp.getAdmissions.mockResolvedValue({ admissions: [], total: 0, page: 1, totalPages: 1 });

    renderPage(<Hospitalisation />);

    await waitFor(() => expect(hosp.getAdmissions).toHaveBeenCalled());
    expect(await screen.findByText(/Aucune hospitalisation/)).toBeInTheDocument();
  });

  it('reprend les compteurs renvoyés par le serveur', async () => {
    hosp.getAdmissionStats.mockResolvedValue(stats({ admitted: 17, dischargedToday: 6 }));

    renderPage(<Hospitalisation />);

    await waitFor(() => expect(hosp.getAdmissionStats).toHaveBeenCalled());
    // Le compteur figure à la fois sur la vignette et sur l'onglet concerné
    expect((await screen.findAllByText('17')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('6').length).toBeGreaterThan(0);
  });

  /** Le filtrage est délégué au serveur : ce qui compte est que la requête reparte. */
  it('recherche un séjour par nom, motif ou chambre', async () => {
    renderPage(<Hospitalisation />);
    await screen.findByText(/Awa Sarr/);
    hosp.getAdmissions.mockClear();

    await userEvent.type(screen.getByPlaceholderText(/Rechercher par nom, motif, chambre/), 'Pneumo');

    await waitFor(() => expect(hosp.getAdmissions).toHaveBeenCalled());
    expect(hosp.getAdmissions.mock.calls[hosp.getAdmissions.mock.calls.length - 1][0]).toMatchObject({ search: 'Pneumo' });
  });

  /** Un filtre qui ne donne rien doit le dire, et ne pas se confondre avec un service vide. */
  it('distingue « aucun résultat » d\'« aucune hospitalisation »', async () => {
    renderPage(<Hospitalisation />);
    await screen.findByText(/Awa Sarr/);

    hosp.getAdmissions.mockResolvedValue({ admissions: [], total: 0, page: 1, totalPages: 1 });
    await userEvent.type(screen.getByPlaceholderText(/Rechercher par nom, motif, chambre/), 'zzzz');

    expect(await screen.findByText(/Aucun résultat pour ces filtres/)).toBeInTheDocument();
  });

  /** L'occupation des lits est ce sur quoi le bureau des entrées s'appuie. */
  it('affiche l\'occupation des chambres dans son onglet', async () => {
    renderPage(<Hospitalisation />);
    await screen.findByText(/Awa Sarr/);

    await userEvent.click(screen.getByRole('button', { name: /Chambres/ }));

    await waitFor(() => expect(rooms.getRooms).toHaveBeenCalled());
    expect(await screen.findByText(/204/)).toBeInTheDocument();
  });

  it('ouvre le formulaire de nouvelle admission', async () => {
    renderPage(<Hospitalisation />);
    await screen.findByText(/Awa Sarr/);

    await userEvent.click(screen.getAllByRole('button', { name: /Admettre un patient/ })[0]);

    expect(await screen.findByText('Nouvelle hospitalisation')).toBeInTheDocument();
  });
});
