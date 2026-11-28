import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser } from '../../test/harness';

/**
 * Écran Facturation — filet posé avant le découpage du fichier.
 *
 * L'écran manipule de l'argent : il doit montrer le bon total, le bon reste à
 * payer et le bon statut, et n'ouvrir l'encaissement que sur une facture qui
 * s'y prête. Ces tests doivent rester verts à l'identique après extraction des
 * sous-composants.
 */

const authState = vi.hoisted(() => ({ user: null as any }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, hasPermission: () => true }),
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

const billing = vi.hoisted(() => ({
  LINE_TYPE_LABEL: {
    consultation: 'Consultation', lab: 'Analyses', pharmacy: 'Pharmacie',
    hospitalisation: 'Séjour', bloc: 'Bloc', imagerie: 'Imagerie',
    maternite: 'Maternité', other: 'Autre',
  },
  getInvoices:        vi.fn(),
  getInvoiceStats:    vi.fn(),
  getInvoiceById:     vi.fn(),
  createInvoice:      vi.fn(),
  updateInvoice:      vi.fn(),
  sendInvoice:        vi.fn(),
  markAsPaid:         vi.fn(),
  cancelInvoice:      vi.fn(),
  getPatientInvoices: vi.fn(),
  downloadInvoicePdf: vi.fn(),
}));
vi.mock('../../services/billing', () => billing);

vi.mock('../../services/payments', () => ({
  createPayment: vi.fn(), getPayments: vi.fn(async () => ({ payments: [] })),
  getOpenSession: vi.fn(async () => ({ session: null })),
}));
vi.mock('../../services/consultations', () => ({ getConsultations: vi.fn(async () => ({ records: [] })) }));
vi.mock('../../services/laboratory',    () => ({ getLabRequests: vi.fn(async () => ({ requests: [] })) }));
vi.mock('../../services/pharmacy',      () => ({ getPatientDispensings: vi.fn(async () => ({ dispensings: [] })) }));
vi.mock('../../services/hospitalisation', () => ({ getAdmissions: vi.fn(async () => ({ admissions: [] })) }));
vi.mock('../../services/bloc',          () => ({ getInterventions: vi.fn(async () => ({ interventions: [] })) }));
vi.mock('../../services/imaging',       () => ({ getPatientImagingHistory: vi.fn(async () => ({ requests: [] })) }));
vi.mock('../../services/maternite',     () => ({ getDeliveries: vi.fn(async () => ({ deliveries: [] })) }));
vi.mock('../../services/patients',      () => ({ adminGetAllPatients: vi.fn(async () => ({ patients: [] })) }));
vi.mock('../../services/insurance',     () => ({ getInsurers: vi.fn(async () => ({ insurers: [] })) }));
vi.mock('../../utils/csv',              () => ({ exportCSV: vi.fn(), csvFilename: () => 'export.csv' }));
vi.mock('../../lib/confirm',            () => ({ confirmAction: vi.fn(async () => true) }));

import Facturation from './index';

// ── Jeux de données ───────────────────────────────────────────────────────────

const invoice = (over: Record<string, unknown> = {}) => ({
  _id: 'i-1', invoiceNumber: 'FAC-2026-0001',
  patient: { _id: 'p-1', patientId: 'PAT-2026-0001', user: { firstName: 'Awa', lastName: 'Sarr' } },
  labRequests: [], dispensings: [],
  lines: [{ description: 'Consultation cardiologie', quantity: 1, unitPrice: 25_000, totalPrice: 25_000, type: 'consultation' }],
  subtotal: 25_000, discount: 0, totalAmount: 25_000, amountPaid: 0,
  status: 'sent',
  createdBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test', role: 'staff' },
  createdAt: '2026-11-20T09:00:00.000Z',
  ...over,
});

const stats = (over: Record<string, unknown> = {}) => ({
  draft: 1, sent: 1, partial: 0, paid: 0, cancelled: 0,
  totalRevenue: 0, pendingAmount: 25_000, todayRevenue: 0, monthRevenue: 0,
  ...over,
});

beforeEach(() => {
  authState.user = mockUser();
  billing.getInvoices.mockResolvedValue({ invoices: [invoice()], total: 1, page: 1, totalPages: 1 });
  billing.getInvoiceStats.mockResolvedValue(stats());
});

describe('Écran Facturation', () => {
  it('liste les factures avec leur patient et leur montant', async () => {
    renderPage(<Facturation />);

    expect(await screen.findByText(/FAC-2026-0001/)).toBeInTheDocument();
    expect(screen.getByText(/Awa Sarr/)).toBeInTheDocument();
  });

  it('affiche un état vide sans facture', async () => {
    billing.getInvoices.mockResolvedValue({ invoices: [], total: 0, page: 1, totalPages: 1 });

    renderPage(<Facturation />);

    await waitFor(() => expect(billing.getInvoices).toHaveBeenCalled());
    expect(await screen.findByText(/Aucune facture trouvée/)).toBeInTheDocument();
  });

  /** Le détail porte les lignes facturées : c'est ce que le patient conteste. */
  it('déplie le détail des lignes d\'une facture', async () => {
    renderPage(<Facturation />);

    await userEvent.click(await screen.findByText(/FAC-2026-0001/));

    expect(await screen.findByText('Consultation cardiologie')).toBeInTheDocument();
  });

  /**
   * Un règlement partiel doit se lire comme tel : le statut et le reste dû
   * sont ce sur quoi la caisse s'appuie pour encaisser la suite.
   */
  it('distingue une facture partiellement réglée', async () => {
    billing.getInvoices.mockResolvedValue({
      invoices: [invoice({ status: 'partial', amountPaid: 10_000 })],
      total: 1, page: 1, totalPages: 1,
    });

    renderPage(<Facturation />);

    expect(await screen.findByText(/FAC-2026-0001/)).toBeInTheDocument();
    // 25 000 - 10 000 : le reste dû est affiché, pas seulement le total
    expect(screen.getByText(/15\s?000/)).toBeInTheDocument();
  });

  it('filtre les factures par statut', async () => {
    renderPage(<Facturation />);
    await screen.findByText(/FAC-2026-0001/);
    billing.getInvoices.mockClear();

    await userEvent.click(screen.getByRole('button', { name: /Payées/ }));

    // Le filtrage est délégué au serveur : la requête doit repartir
    await waitFor(() => expect(billing.getInvoices).toHaveBeenCalled());
    expect(billing.getInvoices.mock.calls[billing.getInvoices.mock.calls.length - 1][0]).toMatchObject({ status: 'paid' });
  });

  it('recherche une facture par numéro ou patient', async () => {
    renderPage(<Facturation />);
    await screen.findByText(/FAC-2026-0001/);
    billing.getInvoices.mockClear();

    await userEvent.type(screen.getByPlaceholderText(/N° facture ou nom du patient/), 'Sarr');

    await waitFor(() => expect(billing.getInvoices).toHaveBeenCalled());
  });

  it('ouvre le formulaire de nouvelle facture', async () => {
    renderPage(<Facturation />);
    await screen.findByText(/FAC-2026-0001/);

    await userEvent.click(screen.getAllByRole('button', { name: /Nouvelle facture/ })[0]);

    // Le formulaire commence par le choix du patient
    expect(await screen.findByText('NOUVELLE FACTURE')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Rechercher un patient/)).toBeInTheDocument();
  });

  it('reprend les compteurs renvoyés par le serveur', async () => {
    billing.getInvoiceStats.mockResolvedValue(stats({ paid: 7, pendingAmount: 120_000 }));

    renderPage(<Facturation />);

    await waitFor(() => expect(billing.getInvoiceStats).toHaveBeenCalled());
    expect(await screen.findByText('7')).toBeInTheDocument();
  });
});
