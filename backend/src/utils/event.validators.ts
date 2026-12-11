import { AppError } from '../errors/AppError';
import type { CreateEventInput, EventSearchFilters, UpdateEventInput } from '../types/models';

const ISO_DATE_TIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/;

function assertPlainObject(raw: unknown, label: string): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new AppError(`${label} must be a JSON object`, 400, 'VALIDATION_ERROR');
  }
  return raw as Record<string, unknown>;
}

function parseRequiredString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldName} is required and must be a non-empty string`, 400, 'VALIDATION_ERROR');
  }
  return value.trim();
}

function parseTicketPrice(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new AppError('ticketPrice must be a non-negative number', 400, 'VALIDATION_ERROR');
  }
  return Math.round(value * 100) / 100;
}

function parseNonNegativeInt(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new AppError(`${fieldName} must be a whole number of at least 0`, 400, 'VALIDATION_ERROR');
  }
  return value;
}

export function normalizeIsoDateTime(
  value: unknown,
  fieldName: string,
  dateOnlyBoundary: 'start' | 'end' = 'start'
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(`${fieldName} must be a valid ISO-8601 date/time string`, 400, 'VALIDATION_ERROR');
  }

  const trimmed = value.trim();
  const match = ISO_DATE_TIME_REGEX.exec(trimmed);
  if (!match) {
    throw new AppError(`${fieldName} must be a valid ISO-8601 date/time string`, 400, 'VALIDATION_ERROR');
  }

  const [, yStr, mStr, dStr, hStr, minStr, sStr, msStr, tzStr] = match;
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  // Verify calendar date does not roll over (e.g. 2026-02-31)
  const calCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calCheck.getUTCFullYear() !== year ||
    calCheck.getUTCMonth() !== month - 1 ||
    calCheck.getUTCDate() !== day
  ) {
    throw new AppError(`${fieldName} is not a valid calendar date`, 400, 'VALIDATION_ERROR');
  }

  if (hStr === undefined) {
    const suffix = dateOnlyBoundary === 'end' ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    return `${yStr}-${mStr}-${dStr}${suffix}`;
  }

  const hour = Number(hStr);
  const minute = Number(minStr);
  const second = sStr !== undefined ? Number(sStr) : 0;
  if (hour > 23 || minute > 59 || second > 59) {
    throw new AppError(`${fieldName} contains an invalid time value`, 400, 'VALIDATION_ERROR');
  }

  if (tzStr && tzStr !== 'Z') {
    const offsetHour = Number(tzStr.slice(1, 3));
    const offsetMin = Number(tzStr.slice(4, 6));
    if (offsetHour > 23 || offsetMin > 59) {
      throw new AppError(`${fieldName} contains an invalid timezone offset`, 400, 'VALIDATION_ERROR');
    }
  }

  const paddedSec = sStr ?? '00';
  const msPart = msStr !== undefined ? `.${msStr.padEnd(3, '0')}` : '.000';
  const tzPart = tzStr ?? 'Z';
  const normalizedInput = `${yStr}-${mStr}-${dStr}T${hStr}:${minStr}:${paddedSec}${msPart}${tzPart}`;
  const parsed = new Date(normalizedInput);

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`${fieldName} must be a valid ISO-8601 date/time string`, 400, 'VALIDATION_ERROR');
  }

  return parsed.toISOString();
}

export function validateCreateEventInput(raw: unknown): CreateEventInput {
  const body = assertPlainObject(raw, 'Event payload');

  return {
    eventCode: parseRequiredString(body.eventCode, 'eventCode').toUpperCase(),
    name: parseRequiredString(body.name, 'name'),
    venue: parseRequiredString(body.venue, 'venue'),
    category: parseRequiredString(body.category, 'category'),
    dateTime: normalizeIsoDateTime(body.dateTime, 'dateTime', 'start'),
    ticketPrice: parseTicketPrice(body.ticketPrice),
    seatsAvailable: parseNonNegativeInt(body.seatsAvailable, 'seatsAvailable')
  };
}

export function validateUpdateEventInput(raw: unknown): UpdateEventInput {
  const body = assertPlainObject(raw, 'Event update payload');
  const patch: UpdateEventInput = {};

  if (body.eventCode !== undefined) {
    patch.eventCode = parseRequiredString(body.eventCode, 'eventCode').toUpperCase();
  }
  if (body.name !== undefined) {
    patch.name = parseRequiredString(body.name, 'name');
  }
  if (body.venue !== undefined) {
    patch.venue = parseRequiredString(body.venue, 'venue');
  }
  if (body.category !== undefined) {
    patch.category = parseRequiredString(body.category, 'category');
  }
  if (body.dateTime !== undefined) {
    patch.dateTime = normalizeIsoDateTime(body.dateTime, 'dateTime', 'start');
  }
  if (body.ticketPrice !== undefined) {
    patch.ticketPrice = parseTicketPrice(body.ticketPrice);
  }
  if (body.seatsAvailable !== undefined) {
    patch.seatsAvailable = parseNonNegativeInt(body.seatsAvailable, 'seatsAvailable');
  }

  if (Object.keys(patch).length === 0) {
    throw new AppError('At least one event field must be provided for update', 400, 'VALIDATION_ERROR');
  }

  return patch;
}

export function validateAddSeatsInput(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1) {
    throw new AppError('seats must be a whole number of at least 1', 400, 'VALIDATION_ERROR');
  }
  return raw;
}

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

export function parseIncludePast(raw: unknown): boolean {
  if (raw === undefined || raw === '') {
    return false;
  }
  if (typeof raw === 'boolean') {
    return raw;
  }
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false' || normalized === '') {
      return false;
    }
  }
  throw new AppError('includePast must be "true" or "false"', 400, 'VALIDATION_ERROR');
}

function parseOptionalQueryString(value: unknown, fieldName: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError(`${fieldName} must be a single string value`, 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseOptionalQueryPrice(value: unknown, fieldName: string): number | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError(`${fieldName} must be a non-negative number`, 400, 'VALIDATION_ERROR');
    }
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new AppError(`${fieldName} must be a non-negative number`, 400, 'VALIDATION_ERROR');
    }
    return Math.round(parsed * 100) / 100;
  }
  throw new AppError(`${fieldName} must be a single non-negative number`, 400, 'VALIDATION_ERROR');
}

export function validateSearchQuery(
  raw: Record<string, unknown> | EventSearchFilters
): EventSearchFilters {
  const input = assertPlainObject(raw ?? {}, 'Search query');

  const name = parseOptionalQueryString(input.name, 'name');
  const venue = parseOptionalQueryString(input.venue, 'venue');
  const category = parseOptionalQueryString(input.category, 'category');

  const rawStart = parseOptionalQueryString(input.startDate, 'startDate');
  const rawEnd = parseOptionalQueryString(input.endDate, 'endDate');
  const startDate =
    rawStart !== undefined ? normalizeIsoDateTime(rawStart, 'startDate', 'start') : undefined;
  const endDate =
    rawEnd !== undefined ? normalizeIsoDateTime(rawEnd, 'endDate', 'end') : undefined;

  if (startDate !== undefined && endDate !== undefined && startDate > endDate) {
    throw new AppError('startDate must be earlier than or equal to endDate', 400, 'VALIDATION_ERROR');
  }

  const minPrice = parseOptionalQueryPrice(input.minPrice, 'minPrice');
  const maxPrice = parseOptionalQueryPrice(input.maxPrice, 'maxPrice');

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new AppError('minPrice must be less than or equal to maxPrice', 400, 'VALIDATION_ERROR');
  }

  const includePast = parseIncludePast(input.includePast);

  return {
    ...(name !== undefined ? { name } : {}),
    ...(venue !== undefined ? { venue } : {}),
    ...(category !== undefined ? { category } : {}),
    ...(startDate !== undefined ? { startDate } : {}),
    ...(endDate !== undefined ? { endDate } : {}),
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    includePast
  };
}
