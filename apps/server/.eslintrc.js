module.exports = {
  extends: ['@ai-workspace/config/eslint/nestjs.js'],
  parserOptions: {
    project: 'tsconfig.json',
    tsconfigRootDir: __dirname,
    sourceType: 'module',
  },
};
