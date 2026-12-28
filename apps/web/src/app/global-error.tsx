'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          background: '#0b0d12',
          color: '#f4f4f5',
        }}
      >
        <main style={{ maxWidth: 420, textAlign: 'center', padding: 24 }}>
          <p style={{ letterSpacing: '0.16em', textTransform: 'uppercase', fontSize: 12, opacity: 0.7 }}>
            AI Workspace Pro
          </p>
          <h1 style={{ fontSize: 28, margin: '12px 0' }}>The app needs a refresh</h1>
          <p style={{ opacity: 0.75, fontSize: 14 }}>
            {error.digest ? `Reference ${error.digest}` : 'An unexpected error stopped this page.'}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 20,
              border: 0,
              borderRadius: 8,
              padding: '10px 16px',
              background: '#f4f4f5',
              color: '#0b0d12',
              fontWeight: 600,
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
