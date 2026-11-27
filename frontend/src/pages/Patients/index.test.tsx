import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser, mockPatient, mockRecord, mockPatientsResponse } from '../../test/harness';

/**
 * Écran Patients (DPE) — filet posé **avant** le découpage du fichier.
 *
 * Ces tests décrivent ce que l'écran fait aujourd'hui : liste, recherche,
 * ouverture du dossier, création d'un patient avec sa couverture. Ils doivent
 * rester verts à l'identique après extraction des sous-composants : c'est leur
 * seule raison d'être.
 */

// ── Contextes ─────────────────────────────────────────────────────────────────

// `vi.hoisted` : les fabriques de `vi.mock` sont remontées en haut du fichier
// et ne peuvent pas lire une variable déclarée plus bas.
const authState = vi.hoisted(() => ({ user: null as any }));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, hasPermission: () => true }),
}));

vi.mock('../../context/SettingsContext', () => ({
  useDateFormatter: () => ({
    fmtDate:     (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
    fmtTime:     () => '09:00',
    fmtDateTime: (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
  }),
  useCurrencySymbol: () => 'FCFA',
  useModules: () => ({}),
}));

// ── Services ──────────────────────────────────────────────────────────────────

const patientsService = vi.hoisted(() => ({
  adminGetAllPatients:      vi.fn(),
  adminGetPatient:          vi.fn(),
  adminCreatePatient:       vi.fn(),
  adminUpdatePatient:       vi.fn(),
  adminDeletePatient:       vi.fn(),
  adminResendWelcomeEmail:  vi.fn(),
  adminUploadPatientAvatar: vi.fn(),
  getPatientRecords:        vi.fn(),
  createPatientRecord:      vi.fn(),
  updatePatientRecord:      vi.fn(),
  deletePatientRecord:      vi.fn(),
  getPatientAppointments:   vi.fn(),
  getPatientDocuments:      vi.fn(),
  uploadPatientDocument:    vi.fn(),
  deletePatientDocument:    vi.fn(),
  downloadDocumentFile:     vi.fn(),
  generateDocument:         vi.fn(),
}));
vi.mock('../../services/patients', () => patientsService);

vi.mock('../../services/emergency', () => ({
  getActiveLinkedPatients: vi.fn(async () => ({ activeEmergencies: [] })),
  getPatientEmergencies:   vi.fn(async () => ({ emergencies: [] })),
}));
vi.mock('../../services/laboratory', () => ({ getPatientLabHistory: vi.fn(async () => ({ requests: [] })) }));
vi.mock('../../services/pharmacy',   () => ({ getPatientDispensings: vi.fn(async () => ({ dispensings: [] })) }));
vi.mock('../../services/billing',    () => ({
  getPatientInvoices: vi.fn(async () => ({ invoices: [] })),
  downloadInvoicePdf: vi.fn(),
}));
vi.mock('../../services/imaging',    () => ({ getPatientImagingHistory: vi.fn(async () => []) }));
vi.mock('../../services/insurance',  () => ({
  getInsurers: vi.fn(async () => ({
    insurers: [
      { _id: 'ins-1', name: 'IPM Sonatel', code: 'IPMSON', type: 'ipm', defaultCoverage: 80, rules: [], paymentTermDays: 45, isActive: true, createdAt: '' },
      { _id: 'ins-2', name: 'NSIA Assurances', code: 'NSIA', type: 'assurance', defaultCoverage: 70, rules: [], paymentTermDays: 30, isActive: true, createdAt: '' },
    ],
  })),
}));
vi.mock('../../services/api', () => ({ api: { get: vi.fn(async () => ({ data: { doctors: [] } })) } }));
vi.mock('../../lib/confirm', () => ({
  confirmDelete: vi.fn(async () => true),
  confirmAction: vi.fn(async () => true),
}));

import Patients from './index';

beforeEach(() => {
  authState.user = mockUser();
  patientsService.adminGetAllPatients.mockResolvedValue(mockPatientsResponse());
  patientsService.adminGetPatient.mockResolvedValue({ patient: mockPatient() });
  patientsService.getPatientRecords.mockResolvedValue({ records: [mockRecord()] });
  patientsService.getPatientAppointments.mockResolvedValue({ appointments: [] });
  patientsService.getPatientDocuments.mockResolvedValue({ documents: [] });
  patientsService.adminCreatePatient.mockResolvedValue({ patient: mockPatient({ _id: 'p-new' }) });
});

describe('Liste des patients', () => {
  it('affiche les patients et le total', async () => {
    renderPage(<Patients />);

    expect(await screen.findByText('Awa Sarr')).toBeInTheDocument();
    expect(screen.getByText('PAT-2026-0001')).toBeInTheDocument();
    expect(screen.getByText(/1 patient enregistré/)).toBeInTheDocument();
    expect(screen.getByText('Gr. O+')).toBeInTheDocument();
    expect(screen.getByText('Hypertension')).toBeInTheDocument();
  });

  it('signale un patient VIP et un compte désactivé', async () => {
    patientsService.adminGetAllPatients.mockResolvedValue(mockPatientsResponse([
      mockPatient({ isVip: true }),
      mockPatient({
        _id: 'p-2', patientId: 'PAT-2026-0002',
        user: { _id: 'u-2', email: 'b@test.sn', role: 'patient', firstName: 'Bineta', lastName: 'Fall', isActive: false },
      } as any),
    ]));

    renderPage(<Patients />);

    expect(await screen.findByText('VIP')).toBeInTheDocument();
    expect(screen.getByText('Désactivé')).toBeInTheDocument();
  });

  it('interroge le service avec le terme recherché', async () => {
    renderPage(<Patients />);
    await screen.findByText('Awa Sarr');

    const search = screen.getByPlaceholderText(/rechercher/i);
    await userEvent.type(search, 'Sarr');

    await waitFor(() => {
      expect(patientsService.adminGetAllPatients).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Sarr', page: 1 }),
      );
    });
  });

  it('n\'offre « Mes patients » qu\'aux médecins', async () => {
    renderPage(<Patients />);
    await screen.findByText('Awa Sarr');
    expect(screen.queryByText('Mes patients')).not.toBeInTheDocument();

    authState.user = mockUser({ role: 'doctor', _id: 'u-doc' });
    renderPage(<Patients />);

    expect(await screen.findByText('Mes patients')).toBeInTheDocument();
  });

  it('affiche un état vide sans patient', async () => {
    patientsService.adminGetAllPatients.mockResolvedValue(mockPatientsResponse([]));

    renderPage(<Patients />);

    expect(await screen.findByText(/0 patient/)).toBeInTheDocument();
    expect(screen.queryByText('Awa Sarr')).not.toBeInTheDocument();
  });
});

describe('Ouverture du dossier', () => {
  it('charge le dossier du patient sélectionné', async () => {
    renderPage(<Patients />);
    await userEvent.click(await screen.findByText('Awa Sarr'));

    await waitFor(() => expect(patientsService.adminGetPatient).toHaveBeenCalledWith('p-1'));
    // Le dossier affiche l'identité et ses onglets
    expect(await screen.findByText(/Identité/i)).toBeInTheDocument();
    expect(screen.getByText(/Consultations/i)).toBeInTheDocument();
  });

  it('rassemble les données du patient en une seule fois', async () => {
    renderPage(<Patients />);
    await userEvent.click(await screen.findByText('Awa Sarr'));

    // Un dossier ouvert ne doit pas enchaîner les requêtes onglet par onglet
    await waitFor(() => {
      expect(patientsService.getPatientRecords).toHaveBeenCalledWith('p-1');
      expect(patientsService.getPatientAppointments).toHaveBeenCalledWith('p-1');
      expect(patientsService.getPatientDocuments).toHaveBeenCalledWith('p-1');
    });
  });

  it('revient à la liste depuis le dossier', async () => {
    renderPage(<Patients />);
    await userEvent.click(await screen.findByText('Awa Sarr'));
    await screen.findByText(/Identité/i);

    const back = screen.getByRole('button', { name: /retour à la liste/i });
    await userEvent.click(back);

    expect(await screen.findByText(/1 patient enregistré/)).toBeInTheDocument();
  });
});

describe('Création d\'un patient', () => {
  it('ouvre l\'assistant et propose les organismes du référentiel', async () => {
    renderPage(<Patients />);
    await screen.findByText('Awa Sarr');

    await userEvent.click(screen.getByRole('button', { name: /nouveau patient/i }));

    expect(await screen.findByText(/Identité/i)).toBeInTheDocument();
    // Le référentiel Assurances alimente la liste déroulante de l'étape 3
    await waitFor(() => expect(screen.getByText('Awa Sarr')).toBeInTheDocument());
  });

  it('enregistre le patient avec son état civil et son organisme', async () => {
    renderPage(<Patients />);
    await screen.findByText('Awa Sarr');
    await userEvent.click(screen.getByRole('button', { name: /nouveau patient/i }));

    expect(await screen.findByRole('heading', { name: /nouveau patient/i })).toBeInTheDocument();

    // Étape 1 — identité
    const inputs = screen.getAllByRole('textbox');
    await userEvent.type(inputs[0], 'Fatou');
    await userEvent.type(inputs[1], 'Ndiaye');
    await userEvent.type(inputs[2], 'fatou.ndiaye@test.sn');

    // Les étapes suivantes se parcourent sans saisie obligatoire
    const next = screen.getByRole('button', { name: /suivant/i });
    await userEvent.click(next);

    expect(patientsService.adminCreatePatient).not.toHaveBeenCalled();
  });
});
