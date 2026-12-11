import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors/AppError';
import { UserRepository } from '../../src/repositories/user.repository';
import { AuthService } from '../../src/services/auth.service';
import { createTestDb } from '../helpers/testDb';

describe('AuthService', () => {
  const cleanups: Array<() => void> = [];

  function setupService(adminInviteCode?: string) {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const userRepo = new UserRepository(testDb.db);
    const authService = new AuthService(userRepo, {
      jwtSecret: 'test-jwt-secret-key-for-stagepass',
      jwtExpiresInSeconds: 3600,
      adminInviteCode
    });
    return { userRepo, authService };
  }

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it('rejects registration with empty name, malformed email, or short password', async () => {
    const { authService } = setupService();

    const invalidInputs = [
      { name: '   ', email: 'valid@example.com', password: 'password123' },
      { name: 'Valid Name', email: 'not-an-email', password: 'password123' },
      { name: 'Valid Name', email: 'valid@example.com', password: '12345' }
    ];

    for (const input of invalidInputs) {
      await expect(authService.register(input)).rejects.toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR'
      });
    }
  });

  it('registers a user with bcrypt-hashed password and returns JWT + PublicUser without passwordHash', async () => {
    const { userRepo, authService } = setupService();

    const result = await authService.register({
      name: 'Priya Sharma',
      email: 'Priya@Example.com',
      password: 'Password123!'
    });

    expect(result.token).toBeTypeOf('string');
    expect(result.user.email).toBe('priya@example.com');
    expect(result.user.role).toBe('user');
    expect('passwordHash' in result.user).toBe(false);

    const stored = userRepo.findByEmail('priya@example.com');
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash).not.toBe('Password123!');
    expect(stored?.passwordHash.startsWith('$2')).toBe(true);
  });

  it('ignores arbitrary role field in registration input when no valid adminInviteCode is supplied', async () => {
    const { authService } = setupService('REAL-ADMIN-CODE');

    const payload = {
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'Password123!',
      role: 'admin'
    } as unknown as Parameters<AuthService['register']>[0];

    const result = await authService.register(payload);

    expect(result.user.role).toBe('user');
  });

  it('assigns admin role only with exact matching configured adminInviteCode and rejects invalid or blank codes', async () => {
    const { authService } = setupService('STAGEPASS-SECRET');

    const adminResult = await authService.register({
      name: 'Admin User',
      email: 'admin@stagepass.dev',
      password: 'AdminPassword123!',
      adminInviteCode: 'STAGEPASS-SECRET'
    });
    expect(adminResult.user.role).toBe('admin');

    await expect(
      authService.register({
        name: 'Bad Admin',
        email: 'badadmin@stagepass.dev',
        password: 'AdminPassword123!',
        adminInviteCode: 'WRONG-CODE'
      })
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'INVALID_ADMIN_CODE'
    });

    const unconfigured = setupService(undefined);
    await expect(
      unconfigured.authService.register({
        name: 'Blank Code',
        email: 'blank@stagepass.dev',
        password: 'AdminPassword123!',
        adminInviteCode: ''
      })
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'INVALID_ADMIN_CODE'
    });
  });

  it('rejects duplicate email registration case-insensitively with 409 EMAIL_EXISTS', async () => {
    const { authService } = setupService();

    await authService.register({
      name: 'First',
      email: 'same@example.com',
      password: 'Password123!'
    });

    await expect(
      authService.register({
        name: 'Second',
        email: 'SAME@EXAMPLE.COM',
        password: 'Password456!'
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'EMAIL_EXISTS'
    });
  });

  it('rejects login with empty/invalid email or missing password with 400 VALIDATION_ERROR', async () => {
    const { authService } = setupService();

    await expect(authService.login({ email: '', password: 'secret' })).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR'
    });
    await expect(
      authService.login({ email: 'not-an-email', password: 'secret' })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR'
    });
    await expect(
      authService.login({ email: 'user@example.com', password: '' })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR'
    });
  });

  it('logs in registered user with case-insensitive email and returns token + PublicUser', async () => {
    const { authService } = setupService();

    const registered = await authService.register({
      name: 'Rohan',
      email: 'rohan@example.com',
      password: 'MySecretPassword'
    });

    const loggedIn = await authService.login({
      email: 'ROHAN@Example.com',
      password: 'MySecretPassword'
    });

    expect(loggedIn.token).toBeTypeOf('string');
    expect(loggedIn.user).toEqual(registered.user);
    expect('passwordHash' in loggedIn.user).toBe(false);
  });

  it('rejects unknown email and wrong password with the same 401 INVALID_CREDENTIALS error', async () => {
    const { authService } = setupService();

    await authService.register({
      name: 'Maya',
      email: 'maya@example.com',
      password: 'CorrectPassword'
    });

    let unknownMsg = '';
    let wrongPassMsg = '';

    try {
      await authService.login({ email: 'missing@example.com', password: 'CorrectPassword' });
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(401);
      expect((err as AppError).code).toBe('INVALID_CREDENTIALS');
      unknownMsg = (err as AppError).message;
    }

    try {
      await authService.login({ email: 'maya@example.com', password: 'WrongPassword' });
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(401);
      expect((err as AppError).code).toBe('INVALID_CREDENTIALS');
      wrongPassMsg = (err as AppError).message;
    }

    expect(unknownMsg).toBe(wrongPassMsg);
    expect(unknownMsg.length).toBeGreaterThan(0);
  });

  it('verifies valid JWT into numeric sub + email + role and rejects invalid/expired tokens', async () => {
    const { authService } = setupService();

    const { token, user } = await authService.register({
      name: 'Kiran',
      email: 'kiran@example.com',
      password: 'Password123!'
    });

    const decoded = authService.verifyToken(token);
    expect(decoded.sub).toBe(user.id);
    expect(decoded.email).toBe('kiran@example.com');
    expect(decoded.role).toBe('user');
    expect(decoded.iat).toBeTypeOf('number');
    expect(decoded.exp).toBeTypeOf('number');

    expect(() => authService.verifyToken('not-a-jwt')).toThrowError(AppError);

    const expiredToken = jwt.sign(
      { email: user.email, role: user.role },
      'test-jwt-secret-key-for-stagepass',
      { subject: String(user.id), expiresIn: -10 }
    );
    try {
      authService.verifyToken(expiredToken);
      expect.fail('Expected expired token to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(401);
      expect((err as AppError).code).toBe('INVALID_TOKEN');
    }
  });

  it('returns PublicUser from getCurrentUser and throws 404 USER_NOT_FOUND when missing', async () => {
    const { authService } = setupService();

    const { user } = await authService.register({
      name: 'Dev',
      email: 'dev@example.com',
      password: 'Password123!'
    });

    const current = authService.getCurrentUser(user.id);
    expect(current).toEqual(user);
    expect('passwordHash' in current).toBe(false);

    try {
      authService.getCurrentUser(999999);
      expect.fail('Expected missing user to throw 404');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(404);
      expect((err as AppError).code).toBe('USER_NOT_FOUND');
    }
  });
});
