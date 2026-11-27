import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderPage, mockUser } from '../../test/harness';

/**
 * Écran Pharmacie — filet posé avant le découpage du fichier.
 *
 * Objectif : vérifier que le stock, les alertes et les dispensations
 * s'affichent et que les onglets chargent leurs données. Ces tests doivent
 * rester verts à l'identique après extraction des sous-composants.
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

const pharmacy = vi.hoisted(() => ({
  getStock:                 vi.fn(),
  getDispensings:           vi.fn(),
  getMovements:             vi.fn(),
  addStock:                 vi.fn(),
  createDispensing:         vi.fn(),
  cancelDispensing:         vi.fn(),
  getAlerts:                vi.fn(),
  getPendingPrescriptions:  vi.fn(),
  getDrugs:                 vi.fn(),
}));
vi.mock('../../services/pharmacy', () => pharmacy);
vi.mock('../../services/patients', () => ({ adminGetAllPatients: vi.fn(async () => ({ patients: [] })) }));
vi.mock('../../services/api', () => ({ api: { get: vi.fn(async () => ({ data: {} })) } }));
vi.mock('../../lib/confirm', () => ({ confirmAction: vi.fn(async () => true) }));

import Pharmacie from './index';

const drug = (over: Record<string, unknown> = {}) => ({
  _id: 'd-1', name: 'Amoxicilline', brandName: 'Clamoxyl', form: 'comprimé', dosage: '500 mg',
  unit: 'comprimé', category: 'antibiotique', defaultSalePrice: 150, alertThreshold: 20,
  isActive: true, currentStock: 120, stockStatus: 'ok', batches: [], ...over,
});

beforeEach(() => {
  authState.user = mockUser();
  pharmacy.getStock.mockResolvedValue({ stock: [drug()] });
  pharmacy.getDispensings.mockResolvedValue({ dispensings: [], total: 0, page: 1, totalPages: 1 });
  pharmacy.getMovements.mockResolvedValue({ movements: [] });
  pharmacy.getAlerts.mockResolvedValue({ lowStock: [], expiringBatches: [], alertCount: 0 });
  pharmacy.getPendingPrescriptions.mockResolvedValue({ prescriptions: [] });
  pharmacy.getDrugs.mockResolvedValue({ drugs: [drug()] });
});

describe('Écran Pharmacie', () => {
  it('affiche le stock des médicaments', async () => {
    renderPage(<Pharmacie />);

    expect(await screen.findByText(/Amoxicilline/)).toBeInTheDocument();
    expect(screen.getByText(/Clamoxyl/)).toBeInTheDocument();
    expect(screen.getByText(/Seuil: 20/)).toBeInTheDocument();
  });

  it('signale les alertes de stock et de péremption', async () => {
    pharmacy.getAlerts.mockResolvedValue({
      lowStock: [drug({ _id: 'd-2', name: 'Paracétamol', currentStock: 3, alertThreshold: 20 })],
      expiringBatches: [{
        _id: 'b-1', batchNumber: 'LOT-9', quantity: 40,
        expirationDate: new Date(Date.now() + 10 * 86400_000).toISOString(),
        drug: { name: 'Amoxicilline', form: 'comprimé', dosage: '500 mg' },
      }],
      alertCount: 2,
    });

    renderPage(<Pharmacie />);

    await waitFor(() => expect(pharmacy.getAlerts).toHaveBeenCalled());
    // L'écran affiche le compteur d'alertes et les lots proches de péremption ;
    // le détail des stocks bas est signalé sur la ligne du médicament.
    expect(await screen.findByText(/2 alertes/)).toBeInTheDocument();
    expect(screen.getByText(/Lots à péremption proche/)).toBeInTheDocument();
    expect(screen.getByText(/Lot LOT-9/)).toBeInTheDocument();
  });

  it('charge les dispensations en changeant d\'onglet', async () => {
    pharmacy.getDispensings.mockResolvedValue({
      dispensings: [{
        _id: 'disp-1', dispensingNumber: 'DISP-2026-0001',
        patient: { _id: 'p-1', patientId: 'PAT-1', user: { firstName: 'Awa', lastName: 'Sarr' } },
        dispensedBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test', role: 'staff' },
        items: [], totalAmount: 4_500, status: 'completed',
        dispensedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
      }],
      total: 1, page: 1, totalPages: 1,
    });

    renderPage(<Pharmacie />);
    await screen.findByText(/Amoxicilline/);

    await userEvent.click(screen.getByText(/Dispensations/i));

    expect(await screen.findByText('DISP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Awa Sarr')).toBeInTheDocument();
  });

  it('charge les mouvements de stock', async () => {
    pharmacy.getMovements.mockResolvedValue({
      movements: [{
        _id: 'm-1', drug: drug(), type: 'entry', quantity: 100,
        reason: 'Réception lot LOT-1', reference: 'LOT-1',
        performedBy: { _id: 'u-1', firstName: 'Agent', lastName: 'Test' },
        createdAt: new Date().toISOString(),
      }],
    });

    renderPage(<Pharmacie />);
    await screen.findByText(/Amoxicilline/);

    await userEvent.click(screen.getByText(/Mouvements/i));

    // Le journal montre le médicament, le sens du mouvement et sa référence
    expect(await screen.findByText(/\+100/)).toBeInTheDocument();
    expect(screen.getByText('LOT-1')).toBeInTheDocument();
  });

  it('affiche un état vide sans stock', async () => {
    pharmacy.getStock.mockResolvedValue({ stock: [] });

    renderPage(<Pharmacie />);

    await waitFor(() => expect(pharmacy.getStock).toHaveBeenCalled());
    expect(await screen.findByText(/Aucun médicament trouvé/)).toBeInTheDocument();
  });
});
