import type Database from 'better-sqlite3';
import { AppError } from '../errors/AppError';
import type { CreateUserInput, UserRecord, UserRole } from '../types/models';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

function isUniqueConstraintError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const code = (err as { code?: string }).code;
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT';
}

function mapRowToUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at
  };
}

export class UserRepository {
  private readonly db: Database.Database;

  constructor(db: Database.Database) {
    this.db = db;
  }

  public create(input: CreateUserInput): UserRecord {
    const trimmedName = input.name.trim();
    const normalizedEmail = input.email.trim().toLowerCase();
    const role: UserRole = input.role ?? 'user';
    const createdAt = new Date().toISOString();

    try {
      const result = this.db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(trimmedName, normalizedEmail, input.passwordHash, role, createdAt);

      return {
        id: Number(result.lastInsertRowid),
        name: trimmedName,
        email: normalizedEmail,
        passwordHash: input.passwordHash,
        role,
        createdAt
      };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
      }
      throw err;
    }
  }

  public findByEmail(email: string): UserRecord | null {
    const normalizedEmail = email.trim().toLowerCase();
    const row = this.db
      .prepare(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE email = ? COLLATE NOCASE`
      )
      .get(normalizedEmail) as UserRow | undefined;

    return row ? mapRowToUser(row) : null;
  }

  public findById(id: number): UserRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE id = ?`
      )
      .get(id) as UserRow | undefined;

    return row ? mapRowToUser(row) : null;
  }
}
