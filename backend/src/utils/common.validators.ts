import { AppError } from '../errors/AppError';

export function parsePositiveIntId(raw: unknown): number {
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw > 0) {
      return raw;
    }
    throw new AppError('ID must be a positive whole number', 400, 'INVALID_ID');
  }

  if (typeof raw === 'string' && /^[1-9]\d*$/.test(raw.trim())) {
    const parsed = Number(raw.trim());
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  throw new AppError('ID must be a positive whole number', 400, 'INVALID_ID');
}
