// Flat config (ESLint 9+/10). Replaces the legacy .eslintrc.js + .eslintignore,
// which ESLint 10 no longer reads. Same rule set as before:
//   eslint:recommended
//   + plugin:@typescript-eslint/recommended
//   + plugin:@typescript-eslint/recommended-requiring-type-checking
//     (= flat/recommended-type-checked in typescript-eslint v8, a superset of
//     flat/recommended, so recommended is not listed twice any more)
//   + the five local overrides, with env node + jest.
import js from '@eslint/js';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import globals from 'globals';

const tsFiles = ['**/*.ts'];

export default [
    {
        // Was .eslintignore (gitignore semantics: a bare name matches at any
        // depth, hence the **/ prefix) plus ignorePatterns: ['.eslintrc.js'].
        ignores: [
            '**/dist',
            '**/logs',
            '**/mysql',
            '**/node_modules',
            '**/other',
            '**/bin',
            'eslint.config.mjs',
            // coverage/ is jest's generated output.
            'coverage',
        ],
    },

    {
        // Flat config defaults this to "warn"; eslintrc had it off. Kept off
        // because `npm run lint` passes --fix, and --fix DELETES every
        // directive it reports as unused.
        linterOptions: {
            reportUnusedDisableDirectives: 'off',
        },
    },

    js.configs.recommended,

    // base (parser + plugin), eslint-recommended (turns off core rules that
    // TypeScript already checks) and recommended-type-checked, scoped to .ts.
    ...tsPlugin.configs['flat/recommended-type-checked'].map((config) => ({
        ...config,
        files: tsFiles,
    })),

    {
        files: tsFiles,
        languageOptions: {
            sourceType: 'module',
            globals: {
                ...globals.node,
                ...globals.jest,
            },
            parserOptions: {
                project: 'tsconfig.json',
                tsconfigRootDir: import.meta.dirname,
            },
        },
        rules: {
            // No longer exists in typescript-eslint v8; kept as a no-op from
            // the old config ("off" on an unknown rule is accepted).
            '@typescript-eslint/interface-name-prefix': 'off',
            '@typescript-eslint/explicit-function-return-type': 'off',
            '@typescript-eslint/explicit-module-boundary-types': 'off',
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unsafe-call': 'off',
        },
    },
];
