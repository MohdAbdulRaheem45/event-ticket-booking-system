import { AppError } from '../errors/AppError';
import type { LoginInput, RegisterInput } from '../services/auth.service';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

export function assertValidEmail(email: unknown): string {
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    throw new AppError('A valid email address is required', 400, 'VALIDATION_ERROR');
  }
  return email.trim().toLowerCase();
}

export function validateRegisterInput(input: RegisterInput): {
  name: string;
  email: string;
  password: string;
  adminInviteCode?: string;
} {
  if (!input || typeof input.name !== 'string' || input.name.trim().length === 0) {
    throw new AppError('Name is required', 400, 'VALIDATION_ERROR');
  }
  const email = assertValidEmail(input.email);
  if (typeof input.password !== 'string' || input.password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
      400,
      'VALIDATION_ERROR'
    );
  }

  return {
    name: input.name.trim(),
    email,
    password: input.password,
    adminInviteCode: input.adminInviteCode
  };
}

export function validateLoginInput(input: LoginInput): { email: string; password: string } {
  const email = assertValidEmail(input?.email);
  if (typeof input?.password !== 'string' || input.password.length === 0) {
    throw new AppError('Password is required', 400, 'VALIDATION_ERROR');
  }
  return { email, password: input.password };
}
