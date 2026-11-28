import request from 'supertest';
import app from '../src/app';
import { LeaveRequest } from '../src/models/leave-request.model';
import { Shift } from '../src/models/shift.model';
import { Department } from '../src/models/department.model';
import { invalidateAccessCache } from '../src/middlewares/access.middleware';
import { createUser } from './helpers/factories';

/**
 * Ressources humaines : congés et planning des gardes.
 *
 * Deux calculs qui se trompent sans bruit : le nombre de jours d'un congé
 * (une erreur d'un jour ne se voit pas) et le chevauchement de deux gardes
 * (comparaison de chaînes « HH:MM », où `09:00 < 18:00` mais `9:00` n'est pas
 * comparable). Un agent compté deux fois sur le même créneau, ou en garde
 * pendant son congé, c'est un service non couvert.
 */

const API = '/api/v1';

let admin = '';
let agent = '';
let agentId = '';
let departmentId = '';

/** Le quota annuel de congés payés, tel que posé par le contrôleur. */
const QUOTA = 30;

beforeEach(async () => {
  invalidateAccessCache();

  const a = await createUser('admin');
  admin = a.auth;

  const s = await createUser('staff');
  agent   = s.auth;
  agentId = String(s.user._id);

  departmentId = String((await Department.create({
    name: 'Médecine générale', code: `mg-${Date.now()}`, capacity: 20,
  }))._id);
});

const asAdmin = (m: 'post' | 'patch' | 'get', p: string, body?: unknown) =>
  request(app)[m](`${API}${p}`).set('Authorization', admin).send(body as never);

const asAgent = (m: 'post' | 'patch' | 'get', p: string, body?: unknown) =>
  request(app)[m](`${API}${p}`).set('Authorization', agent).send(body as never);

/** Une date de l'année en cours, pour que le solde annuel la prenne en compte. */
const thisYear = (month: number, day: number) =>
  new Date(new Date().getFullYear(), month - 1, day, 12).toISOString().slice(0, 10);

// ══ Congés : décompte des jours ══════════════════════════════════════════════

describe('Congés — décompte des jours', () => {
  /**
   * Le décompte est en jours calendaires, bornes incluses : du 1er au 5, c'est
   * cinq jours, pas quatre. C'est cette inclusion qui se perd le plus souvent.
   */
  it('compte les deux bornes incluses', async () => {
    const res = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(3, 1), endDate: thisYear(3, 5),
    });

    expect(res.status).toBe(201);
    expect(res.body.request.days).toBe(5);
  });

  it('compte un jour pour un congé d\'une seule journée', async () => {
    const res = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(3, 10), endDate: thisYear(3, 10),
    });

    expect(res.status).toBe(201);
    expect(res.body.request.days).toBe(1);
  });

  it('compte correctement à cheval sur deux mois', async () => {
    const res = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(3, 28), endDate: thisYear(4, 3),
    });

    // 28, 29, 30, 31 mars + 1, 2, 3 avril
    expect(res.body.request.days).toBe(7);
  });

  it('refuse une date de fin antérieure à la date de début', async () => {
    const res = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(5, 20), endDate: thisYear(5, 10),
    });

    expect(res.status).toBe(400);
    expect(await LeaveRequest.countDocuments()).toBe(0);
  });

  /** Le congé naît en attente : l'agent ne s'approuve pas lui-même. */
  it('crée la demande en attente', async () => {
    const res = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(6, 1), endDate: thisYear(6, 10),
    });

    expect(res.body.request.status).toBe('en_attente');
  });
});

// ══ Congés : solde annuel ════════════════════════════════════════════════════

describe('Congés — solde annuel', () => {
  const approve = async (id: string) =>
    asAdmin('patch', `/leaves/${id}/status`, { status: 'approuve' });

  it('part du quota entier quand rien n\'a été pris', async () => {
    const res = await asAgent('get', '/leaves/balance');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ quota: QUOTA, used: 0, remaining: QUOTA });
  });

  it('ne décompte que les congés approuvés', async () => {
    const pending = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(4, 1), endDate: thisYear(4, 10),
    });

    expect((await asAgent('get', '/leaves/balance')).body.used).toBe(0);

    await approve(pending.body.request._id);

    expect((await asAgent('get', '/leaves/balance')).body.used).toBe(10);
    expect((await asAgent('get', '/leaves/balance')).body.remaining).toBe(QUOTA - 10);
  });

  /** Maladie, formation ou sans solde ne grèvent pas le quota de congés payés. */
  it('ignore les absences qui ne sont pas des congés payés', async () => {
    const sick = await asAgent('post', '/leaves', {
      type: 'maladie', startDate: thisYear(4, 1), endDate: thisYear(4, 10),
    });
    await approve(sick.body.request._id);

    expect((await asAgent('get', '/leaves/balance')).body.used).toBe(0);
  });

  it('cumule plusieurs congés approuvés', async () => {
    for (const [from, to] of [[2, 1, 2, 5], [7, 1, 7, 10]].map(d => [thisYear(d[0], d[1]), thisYear(d[2], d[3])])) {
      const r = await asAgent('post', '/leaves', { type: 'conge_paye', startDate: from, endDate: to });
      await approve(r.body.request._id);
    }

    expect((await asAgent('get', '/leaves/balance')).body.used).toBe(15);  // 5 + 10
  });

  it('ne descend pas sous zéro quand le quota est dépassé', async () => {
    const long = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(1, 10), endDate: thisYear(3, 10),
    });
    await approve(long.body.request._id);

    const balance = (await asAgent('get', '/leaves/balance')).body;
    expect(balance.used).toBeGreaterThan(QUOTA);
    expect(balance.remaining).toBe(0);
  });

  /**
   * Un congé à cheval sur deux années civiles n'impute à chacune que les jours
   * qui y tombent. Auparavant la somme portait sur la durée totale du congé,
   * comptée dans les deux années : l'agent y perdait des droits.
   */
  it('n\'impute à l\'année que les jours qui y tombent', async () => {
    const year = new Date().getFullYear();

    // Du 28 décembre de l'an dernier au 5 janvier : 9 jours, dont 5 cette année
    await LeaveRequest.create({
      staff: agentId, staffRole: 'staff', type: 'conge_paye',
      startDate: new Date(year - 1, 11, 28),
      endDate:   new Date(year, 0, 5),
      days: 9, status: 'approuve', requestedBy: agentId,
    });

    const balance = (await asAgent('get', '/leaves/balance')).body;
    expect(balance.used).toBe(5);
    expect(balance.remaining).toBe(QUOTA - 5);
  });

  it('impute à l\'année les jours d\'un congé qui déborde sur la suivante', async () => {
    const year = new Date().getFullYear();

    // Du 28 au 31 décembre de cette année, puis 5 jours sur l'année suivante
    await LeaveRequest.create({
      staff: agentId, staffRole: 'staff', type: 'conge_paye',
      startDate: new Date(year, 11, 28),
      endDate:   new Date(year + 1, 0, 5),
      days: 9, status: 'approuve', requestedBy: agentId,
    });

    // 28, 29, 30, 31 décembre
    expect((await asAgent('get', '/leaves/balance')).body.used).toBe(4);
  });

  it('reporte le solde dans le tableau collectif de la même façon', async () => {
    const year = new Date().getFullYear();

    await LeaveRequest.create({
      staff: agentId, staffRole: 'staff', type: 'conge_paye',
      startDate: new Date(year - 1, 11, 28),
      endDate:   new Date(year, 0, 5),
      days: 9, status: 'approuve', requestedBy: agentId,
    });

    const res = await asAdmin('get', '/leaves/balances');
    const mine = res.body.balances.find((b: { staff: { _id: string } }) => b.staff._id === agentId);

    expect(mine.used).toBe(5);
  });

  it('refuse une décision autre qu\'approuver ou refuser', async () => {
    const r = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(8, 1), endDate: thisYear(8, 5),
    });

    expect((await asAdmin('patch', `/leaves/${r.body.request._id}/status`, { status: 'en_attente' })).status)
      .toBe(400);
  });
});

// ══ Planning : conflits de gardes ════════════════════════════════════════════

describe('Planning — conflits de gardes', () => {
  const shift = (over: Record<string, unknown> = {}) => ({
    staffId: agentId, staffRole: 'staff', departmentId,
    date: thisYear(9, 15), startTime: '08:00', endTime: '16:00', type: 'garde',
    ...over,
  });

  it('enregistre une garde sans conflit', async () => {
    const res = await asAdmin('post', '/planning/shifts', shift());

    expect(res.status).toBe(201);
    expect(await Shift.countDocuments()).toBe(1);
  });

  it('refuse une garde qui chevauche une garde existante', async () => {
    await asAdmin('post', '/planning/shifts', shift());

    const res = await asAdmin('post', '/planning/shifts', shift({ startTime: '14:00', endTime: '22:00' }));

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/conflit/i);
    expect(await Shift.countDocuments()).toBe(1);
  });

  /**
   * Deux plages qui se touchent ne se chevauchent pas : la relève de 16 h est
   * une pratique normale, pas un conflit.
   */
  it('accepte deux gardes qui se succèdent sans se recouvrir', async () => {
    await asAdmin('post', '/planning/shifts', shift({ startTime: '08:00', endTime: '16:00' }));

    const res = await asAdmin('post', '/planning/shifts', shift({ startTime: '16:00', endTime: '23:00' }));

    expect(res.status).toBe(201);
    expect(await Shift.countDocuments()).toBe(2);
  });

  it('refuse une garde entièrement contenue dans une autre', async () => {
    await asAdmin('post', '/planning/shifts', shift({ startTime: '08:00', endTime: '20:00' }));

    const res = await asAdmin('post', '/planning/shifts', shift({ startTime: '10:00', endTime: '12:00' }));

    expect(res.status).toBe(409);
  });

  it('autorise le même créneau un autre jour', async () => {
    await asAdmin('post', '/planning/shifts', shift());

    const res = await asAdmin('post', '/planning/shifts', shift({ date: thisYear(9, 16) }));

    expect(res.status).toBe(201);
  });

  it('autorise le même créneau pour un autre agent', async () => {
    await asAdmin('post', '/planning/shifts', shift());
    const other = await createUser('staff');

    const res = await asAdmin('post', '/planning/shifts', shift({ staffId: String(other.user._id) }));

    expect(res.status).toBe(201);
  });

  /** Un repos ne tient pas de place : il ne bloque pas et n'est pas bloqué. */
  it('ne compte pas un repos comme un conflit', async () => {
    await asAdmin('post', '/planning/shifts', shift({ type: 'repos', startTime: '00:00', endTime: '23:59' }));

    const res = await asAdmin('post', '/planning/shifts', shift({ startTime: '08:00', endTime: '16:00' }));

    expect(res.status).toBe(201);
  });

  it('refuse une plage dont la fin précède le début', async () => {
    const res = await asAdmin('post', '/planning/shifts', shift({ startTime: '18:00', endTime: '09:00' }));

    expect(res.status).toBe(400);
    expect(await Shift.countDocuments()).toBe(0);
  });

  it('ne se compte pas elle-même en conflit lors d\'un décalage horaire', async () => {
    const created = await asAdmin('post', '/planning/shifts', shift());

    const res = await asAdmin('patch', `/planning/shifts/${created.body.shift._id}`, {
      startTime: '09:00', endTime: '17:00',
    });

    expect(res.status).toBe(200);
    expect(res.body.shift.startTime).toBe('09:00');
  });

  it('refuse un décalage qui fait chevaucher une autre garde', async () => {
    const first = await asAdmin('post', '/planning/shifts', shift({ startTime: '08:00', endTime: '12:00' }));
    await asAdmin('post', '/planning/shifts', shift({ startTime: '14:00', endTime: '20:00' }));

    const res = await asAdmin('patch', `/planning/shifts/${first.body.shift._id}`, { endTime: '15:00' });

    expect(res.status).toBe(409);
    // La garde d'origine n'a pas bougé
    expect((await Shift.findById(first.body.shift._id).lean())?.endTime).toBe('12:00');
  });
});

// ══ Planning et congés : la cohérence entre les deux ═════════════════════════

describe('Planning et congés', () => {
  const shift = (over: Record<string, unknown> = {}) => ({
    staffId: agentId, staffRole: 'staff', departmentId,
    date: thisYear(9, 15), startTime: '08:00', endTime: '16:00', type: 'garde',
    ...over,
  });

  /**
   * Planifier un agent pendant un congé approuvé laisse un service qui se croit
   * couvert et ne l'est pas.
   */
  it('refuse de planifier un agent en congé approuvé', async () => {
    const leave = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(9, 10), endDate: thisYear(9, 20),
    });
    await asAdmin('patch', `/leaves/${leave.body.request._id}/status`, { status: 'approuve' });

    const res = await asAdmin('post', '/planning/shifts', shift());

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/congé approuvé/i);
    expect(await Shift.countDocuments()).toBe(0);
  });

  it('laisse planifier quand le congé n\'est pas encore approuvé', async () => {
    await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(9, 10), endDate: thisYear(9, 20),
    });

    const res = await asAdmin('post', '/planning/shifts', shift());

    expect(res.status).toBe(201);
  });

  it('laisse planifier un jour hors de la période de congé', async () => {
    const leave = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(9, 10), endDate: thisYear(9, 14),
    });
    await asAdmin('patch', `/leaves/${leave.body.request._id}/status`, { status: 'approuve' });

    const res = await asAdmin('post', '/planning/shifts', shift({ date: thisYear(9, 15) }));

    expect(res.status).toBe(201);
  });

  /** Un repos pendant un congé est cohérent : c'est bien l'absence qu'il note. */
  it('autorise un repos pendant un congé approuvé', async () => {
    const leave = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(9, 10), endDate: thisYear(9, 20),
    });
    await asAdmin('patch', `/leaves/${leave.body.request._id}/status`, { status: 'approuve' });

    const res = await asAdmin('post', '/planning/shifts', shift({ type: 'repos' }));

    expect(res.status).toBe(201);
  });

  /**
   * L'approbation d'un congé signale les gardes déjà posées sur la période :
   * elles sont à réaffecter, l'approbation ne les supprime pas d'autorité.
   */
  it('signale les gardes déjà planifiées lors de l\'approbation', async () => {
    await asAdmin('post', '/planning/shifts', shift({ date: thisYear(9, 12) }));

    const leave = await asAgent('post', '/leaves', {
      type: 'conge_paye', startDate: thisYear(9, 10), endDate: thisYear(9, 20),
    });
    const res = await asAdmin('patch', `/leaves/${leave.body.request._id}/status`, { status: 'approuve' });

    expect(res.status).toBe(200);
    expect(res.body.shiftConflicts).toHaveLength(1);
    expect(res.body.shiftConflicts[0]).toMatchObject({ startTime: '08:00', endTime: '16:00' });
  });
});
