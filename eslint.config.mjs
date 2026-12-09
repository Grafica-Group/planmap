import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/', 'public/', '.wrangler/', '.tmp/', 'src/generated/', 'playwright-report/', 'test-results/'] },
  ...tseslint.configs.strict,
  {
    rules: {
      // `as X` after a lookup that the surrounding code has just made certain is used on purpose; `!` is not.
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: 'error',
      'no-console': ['error', { allow: ['error', 'log'] }],
    },
  },
);
