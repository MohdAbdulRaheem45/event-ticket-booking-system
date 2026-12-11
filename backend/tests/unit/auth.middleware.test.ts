import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { createAuthMiddleware } from '../../src/middleware/auth.middleware';
import { errorMiddleware } from '../../src/middleware/error.middleware';
import type { AuthService, AuthTokenPayload } from '../../src/services/auth.service';

function createMockResponse() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

describe('createAuthMiddleware', () => {
  const mockPayload: AuthTokenPayload = {
    sub: 42,
    email: 'user@example.com',
    role: 'user'
  };

  const mockAuthService = {
    verifyToken: vi.fn((token: string) => {
      if (token === 'valid-jwt') {
        return mockPayload;
      }
      throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
    })
  } as unknown as AuthService;

  it('passes 401 AUTH_REQUIRED when Authorization header is missing', () => {
    const { authenticate } = createAuthMiddleware(mockAuthService);
    const req = { headers: {} } as Request;
    const res = {} as Response;
    const next = vi.fn() as unknown as NextFunction;

    authenticate(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = vi.mocked(next).mock.calls[0][0] as unknown as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('AUTH_REQUIRED');
  });

  it('passes 401 INVALID_TOKEN for non-Bearer scheme or empty Bearer token', () => {
    const { authenticate } = createAuthMiddleware(mockAuthService);

    for (const header of ['Basic abc123', 'Bearer ', 'Bearer']) {
      const req = { headers: { authorization: header } } as Request;
      const next = vi.fn() as unknown as NextFunction;

      authenticate(req, {} as Response, next);

      const err = vi.mocked(next).mock.calls[0][0] as unknown as AppError;
      expect(err).toBeInstanceOf(AppError);
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe('INVALID_TOKEN');
    }
  });

  it('passes 401 INVALID_TOKEN when authService.verifyToken rejects the token', () => {
    const { authenticate } = createAuthMiddleware(mockAuthService);
    const req = { headers: { authorization: 'Bearer tampered-jwt' } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    authenticate(req, {} as Response, next);

    const err = vi.mocked(next).mock.calls[0][0] as unknown as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('INVALID_TOKEN');
  });

  it('attaches req.user and calls next() with no error for a valid Bearer JWT', () => {
    const { authenticate } = createAuthMiddleware(mockAuthService);
    const req = { headers: { authorization: 'Bearer valid-jwt' } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    authenticate(req, {} as Response, next);

    expect(req.user).toEqual(mockPayload);
    expect(next).toHaveBeenCalledTimes(1);
    expect(vi.mocked(next).mock.calls[0]).toEqual([]);
  });
});

describe('requireAdmin', () => {
  const mockAuthService = { verifyToken: vi.fn() } as unknown as AuthService;

  it('passes 401 AUTH_REQUIRED when req.user is missing', () => {
    const { requireAdmin } = createAuthMiddleware(mockAuthService);
    const req = {} as Request;
    const next = vi.fn() as unknown as NextFunction;

    requireAdmin(req, {} as Response, next);

    const err = vi.mocked(next).mock.calls[0][0] as unknown as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('AUTH_REQUIRED');
  });

  it('passes 403 FORBIDDEN when req.user.role is not admin', () => {
    const { requireAdmin } = createAuthMiddleware(mockAuthService);
    const req = { user: { sub: 2, email: 'user@example.com', role: 'user' } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    requireAdmin(req, {} as Response, next);

    const err = vi.mocked(next).mock.calls[0][0] as unknown as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
  });

  it('calls next() with no error when req.user.role is admin', () => {
    const { requireAdmin } = createAuthMiddleware(mockAuthService);
    const req = { user: { sub: 1, email: 'admin@stagepass.dev', role: 'admin' } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    requireAdmin(req, {} as Response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(vi.mocked(next).mock.calls[0]).toEqual([]);
  });
});

describe('errorMiddleware', () => {
  it('formats AppError using its statusCode, message, and machine code', () => {
    const res = createMockResponse();
    const err = new AppError('Duplicate event code', 409, 'DUPLICATE_EVENT_CODE');

    errorMiddleware(err, {} as Request, res as unknown as Response, vi.fn());

    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      error: 'Duplicate event code',
      code: 'DUPLICATE_EVENT_CODE'
    });
  });

  it('formats malformed JSON SyntaxError as 400 INVALID_JSON', () => {
    const res = createMockResponse();
    const syntaxErr = Object.assign(new SyntaxError('Unexpected token'), {
      status: 400,
      body: '{bad json'
    });

    errorMiddleware(syntaxErr, {} as Request, res as unknown as Response, vi.fn());

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      error: 'Malformed JSON request body',
      code: 'INVALID_JSON'
    });
  });

  it('formats unexpected errors as 500 INTERNAL_ERROR without exposing stack or internal message', () => {
    const res = createMockResponse();
    const unexpected = new Error('SQLITE internal secret path leak');

    errorMiddleware(unexpected, {} as Request, res as unknown as Response, vi.fn());

    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR'
    });
  });
});
