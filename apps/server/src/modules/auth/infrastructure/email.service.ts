import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Transactional email adapter.
 * Uses Resend when RESEND_API_KEY is set; otherwise logs to console (dev).
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(input: SendEmailInput): Promise<{ id: string; mode: 'resend' | 'console' }> {
    const apiKey = this.config.get<string>('resend.apiKey');
    const from = this.config.get<string>('resend.from') ?? 'noreply@aiworkspace.pro';

    if (!apiKey) {
      this.logger.log(`[dev-email] to=${input.to} subject=${input.subject}`);
      this.logger.debug(input.text ?? input.html);
      return { id: `dev-${Date.now()}`, mode: 'console' };
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`Resend failed: ${res.status} ${body}`);
      throw new Error('Failed to send email');
    }

    const data = (await res.json()) as { id: string };
    return { id: data.id, mode: 'resend' };
  }

  get configured(): boolean {
    return Boolean(this.config.get<string>('resend.apiKey'));
  }

  inviteEmail(input: { link: string; workspaceName: string; inviterName: string }) {
    const workspace = escapeHtml(input.workspaceName);
    const inviter = escapeHtml(input.inviterName);
    return {
      subject: `${input.inviterName} invited you to ${input.workspaceName}`,
      html: `<p>${inviter} invited you to join <strong>${workspace}</strong> on AI Workspace Pro.</p><p><a href="${input.link}">Accept invite</a></p><p>This link expires in 7 days.</p>`,
      text: `${input.inviterName} invited you to join ${input.workspaceName}. Accept: ${input.link}`,
    };
  }

  notificationEmail(input: { title: string; body?: string; link: string }) {
    return {
      subject: input.title,
      html: `<p><strong>${escapeHtml(input.title)}</strong></p>${input.body ? `<p>${escapeHtml(input.body)}</p>` : ''}<p><a href="${input.link}">Open AI Workspace Pro</a></p>`,
      text: [input.title, input.body, input.link].filter(Boolean).join('\n\n'),
    };
  }

  verificationEmail(appUrl: string, token: string) {
    const link = `${appUrl}/verify-email?token=${token}`;
    return {
      subject: 'Verify your AI Workspace Pro email',
      html: `<p>Welcome! Verify your email:</p><p><a href="${link}">${link}</a></p><p>This link expires in 24 hours.</p>`,
      text: `Verify your email: ${link}`,
    };
  }

  passwordResetEmail(appUrl: string, token: string) {
    const link = `${appUrl}/reset-password?token=${token}`;
    return {
      subject: 'Reset your AI Workspace Pro password',
      html: `<p>Reset your password:</p><p><a href="${link}">${link}</a></p><p>This link expires in 1 hour. If you did not request this, ignore this email.</p>`,
      text: `Reset your password: ${link}`,
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
