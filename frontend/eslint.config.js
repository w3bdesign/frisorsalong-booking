import pluginVue from 'eslint-plugin-vue'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVitest from '@vitest/eslint-plugin'
import sonarjs from 'eslint-plugin-sonarjs'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

export default defineConfigWithVueTs(
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}'],
  },

  {
    name: 'app/files-to-ignore',
    ignores: ['**/dist/**', '**/dist-ssr/**', '**/coverage/**', '*.config.{js,ts,mjs}', 'vitest.setup.ts'],
  },

  pluginVue.configs['flat/essential'],
  // The strict and stylistic type-aware sets cover what Codacy and SonarCloud
  // report (unnecessary conditions, `??` over `||`, `T[]`, non-null assertions...).
  vueTsConfigs.strictTypeChecked,
  vueTsConfigs.stylisticTypeChecked,
  // SonarSource rules (what SonarCloud reports), run locally and in CI.
  sonarjs.configs.recommended,
  {
    rules: {
      // Numbers in messages are safe; other types must be converted explicitly.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `env.VAR || 'default'` deliberately treats an empty string as unset.
      '@typescript-eslint/prefer-nullish-coalescing': ['error', { ignorePrimitives: { string: true } }],
    },
  },

  {
    ...pluginVitest.configs.recommended,
    files: ['src/**/__tests__/*'],
    rules: {
      ...pluginVitest.configs.recommended.rules,
      // `expect(store.action).toHaveBeenCalled()` only reads the mock; it never calls it unbound.
      '@typescript-eslint/unbound-method': 'off',
      // Fixed test credentials are the point of these fixtures.
      'sonarjs/no-hardcoded-passwords': 'off',
    },
  },

  skipFormatting,
)
