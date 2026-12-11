import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { AppError } from '../errors/AppError';
import { runMigrations } from './migrations';

export function createDatabase(dbPath: string): Database.Database {
  const trimmedPath = dbPath.trim();
  if (!trimmedPath || trimmedPath.toLowerCase() === ':memory:') {
    throw new AppError('In-memory SQLite databases are not allowed', 500, 'INVALID_DB_PATH');
  }

  const resolvedPath = path.resolve(trimmedPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new Database(resolvedPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  runMigrations(db);

  return db;
}
