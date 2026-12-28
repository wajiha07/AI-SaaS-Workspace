const { FlatCompat } = require('@eslint/eslintrc');

const compat = new FlatCompat({ baseDirectory: __dirname });

/** @type {import("eslint").Linter.Config[]} */
module.exports = [
  // Next's preset sets its own parser, so the TypeScript one in base must come after it.
  ...compat.extends('next/core-web-vitals'),
  ...require('./base.js'),
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
];
