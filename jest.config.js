const { pathsToModuleNameMapper } = require("ts-jest");
const { compilerOptions } = require("./tsconfig");

module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>"],
  modulePaths: ["<rootDir>"],
  moduleNameMapper: pathsToModuleNameMapper(compilerOptions.paths, { prefix: "<rootDir>/" }),
  testMatch: ["**/tests/**/*.spec.ts"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          ...compilerOptions,
          module: "commonjs",
        },
      },
    ],
  },
  reporters: ["default", "jest-junit"],
  coverageReporters: ["lcov", "cobertura", "html"],
  coveragePathIgnorePatterns: ["/node_modules/"],
  testTimeout: 120000,
  detectOpenHandles: true,
  openHandlesTimeout: 2000,
  setupFilesAfterEnv: ["<rootDir>/tests/jest.setup.ts"],
};
