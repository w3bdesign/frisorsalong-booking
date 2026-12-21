import path from "node:path";
import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import sonarjs from "eslint-plugin-sonarjs";

export default [
  // SonarSource rules (what SonarCloud reports), run locally and in CI.
  { ...sonarjs.configs.recommended, files: ["src/**/*.ts", "test/**/*.ts"] },
  {
    files: ["src/**/*.ts", "test/**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: path.join(import.meta.dirname, "tsconfig.json"),
        sourceType: "module",
      },
    },
    plugins: {
      "@typescript-eslint": tsPlugin,
    },
    rules: {
      // The strict and stylistic sets cover what Codacy and SonarCloud report
      // (unnecessary conditions, `??` over `||`, `T[]`, non-null assertions...).
      ...tsPlugin.configs["strict-type-checked"].rules,
      ...tsPlugin.configs["stylistic-type-checked"].rules,
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/explicit-module-boundary-types": "error",
      // NestJS DTO classes double as types for plain objects and are spread into entities.
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      "@typescript-eslint/no-misused-spread": "off",
      // Covered by @typescript-eslint/no-unused-vars, which honours the `_unused` convention.
      "sonarjs/no-unused-vars": "off",
      // Numbers in messages (`${count} bookings`) are safe; other types must be converted explicitly.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": [
        "error",
        {
          checksVoidReturn: {
            arguments: false,
          },
        },
      ],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          args: "after-used",
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
      // NestJS modules use empty decorated classes as a standard pattern
      "@typescript-eslint/no-extraneous-class": [
        "error",
        {
          allowWithDecorator: true,
        },
      ],
      // Disable redundant type constituent check to allow explicit union types
      "@typescript-eslint/no-redundant-type-constituents": "warn",
    },
  },
  {
    // Relaxed rules for test files
    files: ["src/**/*.spec.ts", "test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-extraneous-class": "off",
      "@typescript-eslint/no-useless-constructor": "off",
      // `expect(mock.method).toHaveBeenCalled()` only reads the mock; it never calls it unbound.
      "@typescript-eslint/unbound-method": "off",
      // Mocks are plain objects standing in for entities and services.
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
      "@typescript-eslint/no-misused-spread": "off",
      // Fixed test credentials and exact money values are the point of these fixtures.
      "sonarjs/no-hardcoded-passwords": "off",
      "sonarjs/no-floating-point-equality": "off",
      // Mocks implement Nest's generic interfaces (getRequest<T>()), and tests feed invalid values on purpose.
      "@typescript-eslint/no-unnecessary-type-parameters": "off",
      "@typescript-eslint/no-unsafe-enum-assignment": "off",
    },
  },
];
