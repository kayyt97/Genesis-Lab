import type { AppConfig } from '../config.js';
import { forbidden } from '../errors.js';
import type { PublicUser } from '../types/api.js';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isCopilotAdmin(config: AppConfig, user: PublicUser): boolean {
  return config.copilotAdminEmails.includes(normalizeEmail(user.email));
}

export function canUseCopilot(
  config: AppConfig,
  user: PublicUser,
  extraAllowedEmails: string[] = [],
): boolean {
  const email = normalizeEmail(user.email);
  if (isCopilotAdmin(config, user)) return true;
  if (config.copilotAllowedEmails.includes(email)) return true;
  return extraAllowedEmails.map(normalizeEmail).includes(email);
}

export function requireCopilotAccess(
  config: AppConfig,
  user: PublicUser | undefined,
  extraAllowedEmails: string[] = [],
): PublicUser {
  if (!user) {
    throw forbidden('Sign in with an authorised Genesis account to use Research Copilot.');
  }
  if (!canUseCopilot(config, user, extraAllowedEmails)) {
    throw forbidden(
      'Research Copilot is restricted to authorised accounts so the owner’s API credits are not publicly available.',
    );
  }
  return user;
}

export function requireCopilotAdmin(config: AppConfig, user: PublicUser | undefined): PublicUser {
  if (!user) {
    throw forbidden('Administrator authentication required.');
  }
  if (!isCopilotAdmin(config, user)) {
    throw forbidden('Administrator access is required to change Copilot spending limits.');
  }
  return user;
}
