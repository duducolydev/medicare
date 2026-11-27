import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage } from '../../test/harness';

/**
 * Portail patient — filet posé avant le découpage du fichier.
 *
 * On vérifie la porte d'entrée (non connecté → redirection), la navigation
 * entre les sections et le fait que chaque section charge bien ses données.
 * Ces tests doivent rester verts à l'identique après extraction.
 */

const patientAuth = vi.hoisted(() => ({
  state: { user: null as any, profile: null as any, isLoading: false, isAuthenticated: true, logout: () => {} },
}));

vi.mock('../../context/PatientAuthContext', () => ({
  PatientAuthProvider: ({ children }: { children: React.ReactNode }) => children,
  usePatientAuth: () => patientAuth.state,
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: patientAuth.state.user, hasPermission: () => true }),
}));
vi.mock('../../context/SettingsContext', () => ({
  useSettings: () => ({ settings: { structureName: 'Clinique Test', modules: {} } }),
  useCurrencySymbol: () => 'FCFA',
  useDateFormatter: () => ({
    fmtDate:     (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
    fmtTime:     () => '09:00',
    fmtDateTime: (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—'),
  }),
  useModules: () => ({}),
}));

const portal = vi.hoisted(() => ({
  fetchPortalDepartments:   vi.fn(),
  fetchPortalDoctors:       vi.fn(),
  generateSlots:            vi.fn(() => []),
  getNextAvailableLabel:    vi.fn(() => 'demain'),
  getNextWorkdays:          vi.fn(() => []),
  formatDateLabel:          vi.fn(() => 'lundi 1 décembre'),
  formatDateShort:          vi.fn(() => '01/12'),
  createPatientAppointment: vi.fn(),
  fetchMyAppointments:      vi.fn(),
}));
vi.mock('../../services/portal', () => portal);

const services = vi.hoisted(() => ({
  getPatientDocuments:      vi.fn(),
  downloadDocumentFile:     vi.fn(),
  getConsultations:         vi.fn(),
  getPatientLabHistory:     vi.fn(),
  getPatientDispensings:    vi.fn(),
  getPatientImagingHistory: vi.fn(),
  getPatientInvoices:       vi.fn(),
  downloadInvoicePdf:       vi.fn(),
}));
vi.mock('../../services/patients',     () => ({ getPatientDocuments: services.getPatientDocuments, downloadDocumentFile: services.downloadDocumentFile }));
vi.mock('../../services/consultations',() => ({ getConsultations: services.getConsultations }));
vi.mock('../../services/laboratory',   () => ({ getPatientLabHistory: services.getPatientLabHistory }));
vi.mock('../../services/pharmacy',     () => ({ getPatientDispensings: services.getPatientDispensings }));
vi.mock('../../services/imaging',      () => ({ getPatientImagingHistory: services.getPatientImagingHistory }));
vi.mock('../../services/billing',      () => ({ getPatientInvoices: services.getPatientInvoices, downloadInvoicePdf: services.downloadInvoicePdf }));
vi.mock('../../services/api',          () => ({ api: { get: vi.fn(async () => ({ data: {} })), post: vi.fn(async () => ({ data: {} })), patch: vi.fn(async () => ({ data: {} })) } }));

import Portal from './index';

/** Clique l'entrée de menu portant ce libellé (le menu vient avant les raccourcis). */
async function navTo(label: RegExp) {
  const items = await screen.findAllByRole('button', { name: label });
  await userEvent.click(items[0]);
}

const profile = {
  _id: 'p-1', patientId: 'PAT-2026-0001', dateOfBirth: '1992-03-14', gender: 'F',
  bloodGroup: 'O+', allergies: ['Pénicilline'], chronicConditions: [],
  insurance: { provider: 'IPM Sonatel', memberId: 'IPM-0012', coverage: 80 },
  isVip: false,
  user: { _id: 'u-1', email: 'awa.sarr@test.sn', role: 'patient', firstName: 'Awa', lastName: 'Sarr', isActive: true },
};

beforeEach(() => {
  patientAuth.state = {
    user: profile.user as any, profile: profile as any,
    isLoading: false, isAuthenticated: true, logout: () => {},
  };
  portal.fetchMyAppointments.mockResolvedValue([]);
  portal.fetchPortalDepartments.mockResolvedValue([]);
  portal.fetchPortalDoctors.mockResolvedValue([]);
  services.getPatientDocuments.mockResolvedValue({ documents: [] });
  services.getConsultations.mockResolvedValue({ consultations: [] });
  services.getPatientLabHistory.mockResolvedValue({ requests: [] });
  services.getPatientDispensings.mockResolvedValue({ dispensings: [] });
  services.getPatientImagingHistory.mockResolvedValue([]);
  services.getPatientInvoices.mockResolvedValue({ invoices: [] });
});

describe('Accès au portail', () => {
  it('attend la fin du chargement avant d\'afficher quoi que ce soit', () => {
    patientAuth.state = { ...patientAuth.state, isLoading: true };

    const { container } = renderPage(<Portal />);

    expect(container.querySelector('.skeleton')).toBeTruthy();
  });

  it('renvoie un visiteur non connecté vers la connexion', () => {
    patientAuth.state = { ...patientAuth.state, isAuthenticated: false, isLoading: false };

    renderPage(<Portal />);

    // La redirection vide l'écran du portail
    expect(screen.queryByText(/Mes rendez-vous/i)).not.toBeInTheDocument();
  });

  it('accueille le patient connecté avec son espace', async () => {
    renderPage(<Portal />);

    expect((await screen.findAllByRole('button', { name: /Mes rendez-vous/i })).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Awa/).length).toBeGreaterThan(0);
  });
});

describe('Navigation entre les sections', () => {
  it('ouvre les rendez-vous et charge la liste', async () => {
    portal.fetchMyAppointments.mockResolvedValue([{
      _id: 'a-1', date: new Date(Date.now() + 86400_000).toISOString(),
      startTime: '09:00', endTime: '09:30', status: 'confirmed', type: 'in-person',
      motif: 'Contrôle tensionnel', fee: 15_000,
      doctor: { _id: 'd-1', specialty: 'Cardiologie', user: { firstName: 'Aminata', lastName: 'Diallo' } },
      department: { _id: 'dep-1', name: 'Cardiologie' },
    }]);

    renderPage(<Portal />);
    await navTo(/Mes rendez-vous/i);

    await waitFor(() => expect(portal.fetchMyAppointments).toHaveBeenCalled());
    expect(await screen.findByText(/Contrôle tensionnel/)).toBeInTheDocument();
  });

  it('ouvre les analyses et charge l\'historique', async () => {
    renderPage(<Portal />);
    await navTo(/Mes analyses/i);

    await waitFor(() => expect(services.getPatientLabHistory).toHaveBeenCalledWith('p-1'));
  });

  it('ouvre les factures et charge la liste', async () => {
    renderPage(<Portal />);
    await navTo(/Mes factures/i);

    await waitFor(() => expect(services.getPatientInvoices).toHaveBeenCalledWith('p-1'));
  });

  it('ouvre les documents et charge le dossier', async () => {
    renderPage(<Portal />);
    await navTo(/Mes documents/i);

    await waitFor(() => expect(services.getPatientDocuments).toHaveBeenCalledWith('p-1'));
  });

  it('affiche le profil du patient', async () => {
    renderPage(<Portal />);
    await navTo(/Mon profil/i);

    expect((await screen.findAllByText(/PAT-2026-0001/)).length).toBeGreaterThan(0);
  });

  it("montre la couverture dans l'onglet médical du profil", async () => {
    renderPage(<Portal />);
    await navTo(/Mon profil/i);
    await screen.findAllByText(/PAT-2026-0001/);

    await userEvent.click(screen.getByText(/Médical/i));

    expect(await screen.findByText(/IPM Sonatel/)).toBeInTheDocument();
    expect(screen.getByText(/80%/)).toBeInTheDocument();
  });
});
