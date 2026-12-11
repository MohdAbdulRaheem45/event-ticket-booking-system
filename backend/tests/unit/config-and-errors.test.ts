import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/env';
import { AppError } from '../../src/errors/AppError';

describe('loadConfig', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.PORT;
    delete process.env.DB_PATH;
    delete process.env.JWT_SECRET;
    delete process.env.JWT_EXPIRES_IN_SECONDS;
    delete process.env.ADMIN_INVITE_CODE;
    delete process.env.CORS_ORIGIN;
    delete process.env.NODE_ENV;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('returns typed defaults when environment variables are unset', () => {
    const config = loadConfig();

    expect(config.port).toBe(4000);
    expect(config.dbPath).toMatch(/\.db$/);
    expect(config.jwtSecret.length).toBeGreaterThanOrEqual(16);
    expect(config.jwtExpiresInSeconds).toBe(86400);
    expect(config.corsOrigin).toBe('http://localhost:5173');
    expect(config.adminInviteCode).toBeUndefined();
  });

  it('normalizes blank or whitespace-only ADMIN_INVITE_CODE to undefined', () => {
    process.env.ADMIN_INVITE_CODE = '   ';

    const config = loadConfig();

    expect(config.adminInviteCode).toBeUndefined();
  });

  it('throws a clear error when NODE_ENV is production and JWT_SECRET is missing or blank', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = '   ';

    expect(() => loadConfig()).toThrow(/JWT_SECRET/i);
  });

  it('applies explicit overrides cleanly over environment defaults', () => {
    const config = loadConfig({
      port: 5050,
      dbPath: 'custom.sqlite',
      adminInviteCode: 'SECRET-ADMIN'
    });

    expect(config.port).toBe(5050);
    expect(config.dbPath).toBe('custom.sqlite');
    expect(config.adminInviteCode).toBe('SECRET-ADMIN');
  });
});

describe('AppError', () => {
  it('sets message, statusCode, code, name, and Error prototype', () => {
    const err = new AppError('Resource not found', 404, 'NOT_FOUND');

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
    expect(err.name).toBe('AppError');
    expect(err.message).toBe('Resource not found');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });
});
