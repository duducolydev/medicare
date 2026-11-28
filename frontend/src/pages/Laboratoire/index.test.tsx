import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser } from '../../test/harness';

/**
 * Écran Laboratoire — filet posé avant le découpage du fichier.
 *
 * Ce que l'écran doit faire : lister les demandes, les filtrer, ouvrir le
 * détail d'une demande avec ses analyses et ses résultats, signaler les
 * valeurs anormales, et afficher le catalogue. Ces tests doivent rester verts
 * à l'identique après extraction des sous-composants : s'ils cassent, c'est le
 * comportement qui a changé.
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

const lab = vi.hoisted(() => ({
  getLabTests:             vi.fn(),
  getLabRequests:          vi.fn(),
  createLabRequest:        vi.fn(),
  updateLabRequestStatus:  vi.fn(),
  saveTestResults:         vi.fn(),
  cancelLabRequest:        vi.fn(),
  createLabTest:           vi.fn(),
  updateLabTest:           vi.fn(),
}));
vi.mock('../../services/laboratory', () => lab);
vi.mock('../../services/patients', () => ({ adminGetAllPatients: vi.fn(async () => ({ patients: [] })) }));
vi.mock('../../services/api', () => ({ api: { get: vi.fn(async () => ({ data: { doctors: [] } })) } }));
vi.mock('../../lib/confirm', () => ({ confirmAction: vi.fn(async () => true) }));

import Laboratoire from './index';

// ── Jeux de données ───────────────────────────────────────────────────────────

const test = (over: Record<string, unknown> = {}) => ({
  _id: 't-1', name: 'Hémogramme', code: 'NFS', category: 'hematologie',
  unit: 'g/dL', normalRange: { min: 12, max: 16 },
  price: 8_000, turnaroundHours: 24, isActive: true, ...over,
});

const request = (over: Record<string, unknown> = {}) => ({
  _id: 'r-1', requestNumber: 'LAB-2026-0001',
  patient: { _id: 'p-1', patientId: 'PAT-2026-0001', user: { firstName: 'Awa', lastName: 'Sarr' } },
  doctor:  { _id: 'd-1', specialty: 'Cardiologie', user: { firstName: 'Aminata', lastName: 'Diallo' } },
  urgency: 'routine', status: 'requested',
  clinicalInfo: 'Fatigue persistante',
  tests: [{ test: test(), status: 'pending' }],
  requestedBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test', role: 'staff' },
  createdAt: '2026-11-20T09:00:00.000Z',
  ...over,
});

beforeEach(() => {
  authState.user = mockUser();
  lab.getLabRequests.mockResolvedValue({ requests: [request()], total: 1, page: 1, totalPages: 1 });
  lab.getLabTests.mockResolvedValue({ tests: [test()] });
});

describe('Écran Laboratoire', () => {
  it('liste les demandes avec leur patient et leur numéro', async () => {
    renderPage(<Laboratoire />);

    expect(await screen.findByText('Awa Sarr')).toBeInTheDocument();
    expect(screen.getByText(/LAB-2026-0001/)).toBeInTheDocument();
    expect(screen.getByText(/1 demande/)).toBeInTheDocument();
  });

  it('affiche un état vide quand il n\'y a aucune demande', async () => {
    lab.getLabRequests.mockResolvedValue({ requests: [], total: 0, page: 1, totalPages: 1 });

    renderPage(<Laboratoire />);

    await waitFor(() => expect(lab.getLabRequests).toHaveBeenCalled());
    expect(await screen.findByText('Aucune demande')).toBeInTheDocument();
  });

  /** Le détail est le cœur de l'écran : il porte les analyses et leurs résultats. */
  it('ouvre le détail d\'une demande au clic', async () => {
    renderPage(<Laboratoire />);
    await userEvent.click(await screen.findByText('Awa Sarr'));

    expect(await screen.findByText('Hémogramme')).toBeInTheDocument();
    expect(screen.getByText(/Fatigue persistante/)).toBeInTheDocument();
  });

  it('signale les résultats anormaux dans la liste', async () => {
    lab.getLabRequests.mockResolvedValue({
      requests: [request({
        status: 'completed',
        tests: [
          { test: test(), status: 'completed', result: { value: '9.2', numericValue: 9.2, isAbnormal: true, flag: 'L' } },
          { test: test({ _id: 't-2', name: 'Glycémie', code: 'GLY' }), status: 'completed', result: { value: '0.9', isAbnormal: false } },
        ],
      })],
      total: 1, page: 1, totalPages: 1,
    });

    renderPage(<Laboratoire />);

    expect(await screen.findByText(/1 anormaux/)).toBeInTheDocument();
    expect(screen.getByText(/1 avec résultats anormaux/)).toBeInTheDocument();
  });

  it('filtre les demandes par recherche sur le patient', async () => {
    lab.getLabRequests.mockResolvedValue({
      requests: [
        request(),
        request({
          _id: 'r-2', requestNumber: 'LAB-2026-0002',
          patient: { _id: 'p-2', patientId: 'PAT-2026-0002', user: { firstName: 'Modou', lastName: 'Fall' } },
        }),
      ],
      total: 2, page: 1, totalPages: 1,
    });

    renderPage(<Laboratoire />);
    await screen.findByText('Awa Sarr');
    expect(screen.getByText('Modou Fall')).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText(/Rechercher patient/), 'Modou');

    expect(screen.getByText('Modou Fall')).toBeInTheDocument();
    expect(screen.queryByText('Awa Sarr')).not.toBeInTheDocument();
  });

  it('filtre les demandes par statut', async () => {
    lab.getLabRequests.mockResolvedValue({
      requests: [
        request(),
        request({ _id: 'r-2', status: 'completed',
          patient: { _id: 'p-2', patientId: 'PAT-2', user: { firstName: 'Modou', lastName: 'Fall' } } }),
      ],
      total: 2, page: 1, totalPages: 1,
    });

    renderPage(<Laboratoire />);
    await screen.findByText('Awa Sarr');

    // Les filtres de statut sont des boutons dans l'en-tête de la liste
    await userEvent.click(screen.getByRole('button', { name: 'Terminées' }));

    expect(screen.getByText('Modou Fall')).toBeInTheDocument();
    expect(screen.queryByText('Awa Sarr')).not.toBeInTheDocument();
  });

  it('affiche le catalogue des analyses dans son onglet', async () => {
    renderPage(<Laboratoire />);
    await screen.findByText('Awa Sarr');

    await userEvent.click(screen.getByRole('button', { name: /Catalogue/ }));

    // « Hématologie » figure aussi dans le filtre déroulant : on cible la ligne
    expect(await screen.findByText('NFS')).toBeInTheDocument();
    expect(screen.getByText('Hémogramme')).toBeInTheDocument();
    expect(screen.getByText('24h')).toBeInTheDocument();
  });

  it('ouvre le formulaire de nouvelle demande', async () => {
    renderPage(<Laboratoire />);
    await screen.findByText('Awa Sarr');

    await userEvent.click(screen.getAllByRole('button', { name: /Nouvelle demande/ })[0]);

    expect(await screen.findByText('Nouvelle demande d\'analyses')).toBeInTheDocument();
  });
});
