/** Problems that must block a production boot. Empty outside production. */
export function productionConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if ((env.NODE_ENV ?? 'development') !== 'production') return [];

  const problems: string[] = [];
  const access = env.JWT_ACCESS_SECRET ?? '';
  const refresh = env.JWT_REFRESH_SECRET ?? '';

  if (access.length < 32) problems.push('JWT_ACCESS_SECRET must be at least 32 characters');
  if (refresh.length < 32) problems.push('JWT_REFRESH_SECRET must be at least 32 characters');
  if (access && refresh && access === refresh) {
    problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }
  if (/change-me/i.test(access + refresh)) {
    problems.push('JWT secrets still have the example value; generate new ones');
  }
  if (!env.DATABASE_URL) problems.push('DATABASE_URL is required');

  return problems;
}

export function assertProductionConfig(env: NodeJS.ProcessEnv = process.env) {
  const problems = productionConfigProblems(env);
  if (problems.length === 0) return;
  throw new Error(`Refusing to start in production:\n- ${problems.join('\n- ')}`);
}
