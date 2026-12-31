module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(@faker-js/faker)/)',
  ],
  collectCoverageFrom: [
    '**/*.(t|j)s',
    '!**/*.spec.ts',
    '!**/*.test.ts',
    '!**/node_modules/**',
    '!**/dist/**',
    '!**/coverage/**',
    // Files with no executable logic: barrel re-exports and type-only interfaces
    '!**/index.ts',
    '!auth/interfaces/auth.interface.ts',
    '!database/seeds/seeder.interface.ts',
    // One-line process entry points; their logic is in bootstrap.ts / run-seeds.ts / run-reset-mfa.ts
    '!main.ts',
    '!database/seeds/seed.ts',
    '!database/scripts/reset-mfa.ts',
  ],
  coverageDirectory: '../coverage',
  coverageReporters: ['text', 'lcov', 'clover'],
  testEnvironment: 'node',
  moduleNameMapper: {
    '^src/(.*)$': '<rootDir>/$1',
  },
  coverageThreshold: {
    // Every file must stay fully covered; CI fails otherwise.
    global: {
      branches: 100,
      functions: 100,
      lines: 100,
      statements: 100,
    },
  }
};
