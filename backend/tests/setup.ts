import mongoose from 'mongoose';

/**
 * Environnement commun à toutes les suites.
 *
 * Les variables sont posées avant tout import d'application : `app.ts` lit
 * CORS_ORIGIN, et `authenticate` lit JWT_SECRET au moment de la requête.
 */
process.env.NODE_ENV    = 'test';
process.env.JWT_SECRET  = process.env.JWT_SECRET  ?? 'test-secret-medicare';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
// Les envois d'e-mails sont désactivés faute de SMTP configuré : les
// contrôleurs journalisent et continuent.
delete process.env.SMTP_HOST;

const MONGODB_URI = process.env.MONGODB_URI_TEST ?? 'mongodb://127.0.0.1:27017/medicare_test';

// Les services verbeux (e-mails simulés, planificateur) parlent beaucoup :
// seules les erreurs restent visibles. `DEBUG_TESTS=1` rétablit tout.
if (!process.env.DEBUG_TESTS) {
  global.console.log  = jest.fn();
  global.console.info = jest.fn();
}

beforeAll(async () => {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5_000 });
    await detectTransactions();
  } catch (err) {
    throw new Error(
      `MongoDB injoignable sur ${MONGODB_URI}.\n` +
      'Démarrez une base locale, ou indiquez-en une avec MONGODB_URI_TEST.\n' +
      `Détail : ${(err as Error).message}`,
    );
  }
});

/**
 * Chaque test part d'une base vide : les suites financières comptent des
 * montants globaux (recettes du jour, encours), qu'un reliquat faussserait.
 */
beforeEach(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map(c => c.deleteMany({})));
});

/**
 * La dispensation de pharmacie s'exécute dans une transaction MongoDB, ce qui
 * exige un replica set. Sur une instance simple — le cas d'un poste de
 * développement — les suites concernées se signalent au lieu d'échouer.
 */
let txAvailable = false;

/** Lu par les suites : fonction plutôt que variable, pour rester à jour. */
export const transactionsSupported = (): boolean => txAvailable;

export async function detectTransactions(): Promise<boolean> {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    await mongoose.connection.db!.collection('__tx_probe').insertOne({ at: new Date() }, { session });
    await session.commitTransaction();
    txAvailable = true;
  } catch {
    txAvailable = false;
  } finally {
    await session.endSession();
  }
  if (!txAvailable && !process.env.MONGODB_URI_TEST) {
    console.warn(
      '[tests] MongoDB en instance simple : les tests de dispensation (transactions) seront signalés comme ignorés.\n' +
      '        Pour les exécuter : MONGODB_URI_TEST=mongodb://127.0.0.1:27018/medicare_test?replicaSet=rs0',
    );
  }
  return txAvailable;
}

afterAll(async () => {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db!.dropDatabase();
  }
  await mongoose.disconnect();
});
