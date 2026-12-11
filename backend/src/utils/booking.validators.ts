import { AppError } from '../errors/AppError';

export function validateBookTicketsInput(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 1) {
    throw new AppError(
      'tickets must be a whole number of at least 1',
      400,
      'VALIDATION_ERROR'
    );
  }
  return raw;
}
