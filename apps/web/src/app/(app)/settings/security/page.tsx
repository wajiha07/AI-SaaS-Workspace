export default function SecuritySettingsPage() {
  return (
    <div className="rounded-xl border border-border/70 bg-card/70 p-6 shadow-soft backdrop-blur">
      <h2 className="text-lg font-semibold">Security</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Manage 2FA, sessions, and devices via the API today (
        <code className="text-xs">/auth/2fa/*</code>, <code className="text-xs">/auth/sessions</code>
        ). Dedicated UI controls land next with the security settings polish.
      </p>
    </div>
  );
}
