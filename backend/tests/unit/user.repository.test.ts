import fs from 'fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/db/database';
import { AppError } from '../../src/errors/AppError';
import { UserRepository } from '../../src/repositories/user.repository';
import { createTempDbPath, createTestDb } from '../helpers/testDb';

describe('createDatabase and UserRepository', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop();
      cleanup?.();
    }
  });

  it('rejects in-memory SQLite paths to enforce disk persistence', () => {
    expect(() => createDatabase(':memory:')).toThrowError(AppError);

    try {
      createDatabase('  :MEMORY:  ');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(500);
      expect((err as AppError).code).toBe('INVALID_DB_PATH');
    }
  });

  it('creates a SQLite database file on disk, enables foreign_keys, and runs migrations idempotently', () => {
    const temp = createTempDbPath();
    cleanups.push(temp.cleanup);

    const db1 = createDatabase(temp.dbPath);
    const fkPragma = db1.pragma('foreign_keys', { simple: true });
    expect(fs.existsSync(temp.dbPath)).toBe(true);
    expect(fkPragma).toBe(1);
    db1.close();

    // Opening a second time must run migrations idempotently without error
    const db2 = createDatabase(temp.dbPath);
    cleanups.push(() => {
      if (db2.open) db2.close();
    });
    expect(db2.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('inserts a default user with trimmed name, lowercased email, and ISO timestamp', () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const repo = new UserRepository(testDb.db);

    const created = repo.create({
      name: '  Aarav Mehta  ',
      email: '  Aarav.Mehta@Example.COM ',
      passwordHash: '$2a$10$hashedpasswordplaceholder'
    });

    expect(created.id).toBeTypeOf('number');
    expect(created.id).toBeGreaterThan(0);
    expect(created.name).toBe('Aarav Mehta');
    expect(created.email).toBe('aarav.mehta@example.com');
    expect(created.passwordHash).toBe('$2a$10$hashedpasswordplaceholder');
    expect(created.role).toBe('user');
    expect(Number.isNaN(Date.parse(created.createdAt))).toBe(false);
  });

  it('persists admin role when explicitly specified', () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const repo = new UserRepository(testDb.db);

    const admin = repo.create({
      name: 'StagePass Admin',
      email: 'admin@stagepass.dev',
      passwordHash: '$2a$10$hashedadmin',
      role: 'admin'
    });

    expect(admin.role).toBe('admin');
  });

  it('finds users by email case-insensitively and by id (returning null when absent)', () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const repo = new UserRepository(testDb.db);

    const created = repo.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: '$2a$10$hash'
    });

    expect(repo.findByEmail('ALICE@Example.COM')).toEqual(created);
    expect(repo.findByEmail('nobody@example.com')).toBeNull();
    expect(repo.findById(created.id)).toEqual(created);
    expect(repo.findById(999999)).toBeNull();
  });

  it('throws 409 EMAIL_EXISTS on duplicate email regardless of casing', () => {
    const testDb = createTestDb();
    cleanups.push(testDb.cleanup);
    const repo = new UserRepository(testDb.db);

    repo.create({
      name: 'User One',
      email: 'dup@example.com',
      passwordHash: '$2a$10$hash1'
    });

    try {
      repo.create({
        name: 'User Two',
        email: 'DUP@EXAMPLE.COM',
        passwordHash: '$2a$10$hash2'
      });
      expect.fail('Expected duplicate email to throw AppError');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).statusCode).toBe(409);
      expect((err as AppError).code).toBe('EMAIL_EXISTS');
    }
  });

  it('preserves inserted users across database close and reopen on the same file', () => {
    const temp = createTempDbPath();
    cleanups.push(temp.cleanup);

    const db1 = createDatabase(temp.dbPath);
    const repo1 = new UserRepository(db1);
    const created = repo1.create({
      name: 'Persistent User',
      email: 'persist@example.com',
      passwordHash: '$2a$10$hashpersist'
    });
    db1.close();

    const db2 = createDatabase(temp.dbPath);
    cleanups.push(() => {
      if (db2.open) db2.close();
    });
    const repo2 = new UserRepository(db2);
    const loaded = repo2.findById(created.id);

    expect(loaded).toEqual(created);
  });
});
