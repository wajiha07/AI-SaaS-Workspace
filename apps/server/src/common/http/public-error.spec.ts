import { publicErrorDetail } from './public-error';

describe('publicErrorDetail', () => {
  it('hides server failures in production', () => {
    expect(publicErrorDetail(500, 'password hash failed', 'production')).toBe(
      'Something went wrong',
    );
  });

  it('keeps validation messages', () => {
    expect(publicErrorDetail(400, ['email must be an email'], 'production')).toBe(
      'email must be an email',
    );
  });

  it('shows the real message in development', () => {
    expect(publicErrorDetail(500, 'database timeout', 'development')).toBe('database timeout');
  });
});
