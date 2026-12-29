import { productionConfigProblems } from './production-config';

const secret = 'a'.repeat(32);
const other = 'b'.repeat(32);

describe('productionConfigProblems', () => {
  it('ignores development', () => {
    expect(productionConfigProblems({ NODE_ENV: 'development' })).toEqual([]);
  });

  it('requires distinct long secrets and a database url', () => {
    const problems = productionConfigProblems({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'short',
      JWT_REFRESH_SECRET: 'short',
    });
    expect(problems.join(' ')).toContain('JWT_ACCESS_SECRET');
    expect(problems.join(' ')).toContain('DATABASE_URL');
  });

  it('rejects identical secrets', () => {
    const problems = productionConfigProblems({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: secret,
      JWT_REFRESH_SECRET: secret,
      DATABASE_URL: 'postgresql://localhost/db',
    });
    expect(problems).toEqual(['JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different']);
  });

  it('rejects the secrets from the example file', () => {
    const problems = productionConfigProblems({
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'change-me-access-secret-min-32-chars!!',
      JWT_REFRESH_SECRET: 'change-me-refresh-secret-min-32-chars!',
      DATABASE_URL: 'postgresql://localhost/db',
    });
    expect(problems).toEqual([expect.stringContaining('example value')]);
  });

  it('accepts a complete production env', () => {
    expect(
      productionConfigProblems({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: secret,
        JWT_REFRESH_SECRET: other,
        DATABASE_URL: 'postgresql://localhost/db',
      }),
    ).toEqual([]);
  });
});
