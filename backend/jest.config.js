/**
 * Tests du backend MediCare.
 *
 * Les tests d'intégration tapent sur l'application Express réelle (supertest)
 * et sur une vraie base MongoDB : les contrôleurs financiers reposent sur des
 * agrégations et des index, qu'un double en mémoire ne reproduirait pas
 * fidèlement. La base utilisée est jetable et vidée entre chaque test.
 *
 *   MONGODB_URI_TEST=mongodb://127.0.0.1:27017/medicare_test  (défaut)
 *
 * `maxWorkers: 1` : les suites partagent la même base, elles ne doivent pas
 * s'exécuter en parallèle.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  testTimeout: 30_000,
  maxWorkers: 1,
  clearMocks: true,
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.test.json', diagnostics: { warnOnly: true } }],
  },
  collectCoverageFrom: [
    'src/services/payment.service.ts',
    'src/services/insurance.service.ts',
    'src/controllers/invoice.controller.ts',
    'src/controllers/payment.controller.ts',
    'src/controllers/cash-session.controller.ts',
    'src/controllers/claim.controller.ts',
    'src/controllers/admission-request.controller.ts',
    'src/services/report.service.ts',
    'src/controllers/report.controller.ts',
    'src/controllers/pharmacy.controller.ts',
    'src/controllers/lab.controller.ts',
  ],
};
