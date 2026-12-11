import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type Database from 'better-sqlite3';
import { createDatabase } from '../../src/db/database';

export interface TempDbPathHandle {
  dbPath: string;
  cleanup: () => void;
}

export interface TestDbHandle {
  db: Database.Database;
  dbPath: string;
  cleanup: () => void;
}

function removeFileIfExists(filePath: string): void {
  if (fs.existsSync(filePath)) {
    fs.rmSync(filePath, { force: true });
  }
}

export function createTempDbPath(): TempDbPathHandle {
  const uniqueName = `stagepass-test-${Date.now()}-${crypto.randomUUID()}.sqlite`;
  const dbPath = path.join(os.tmpdir(), uniqueName);

  return {
    dbPath,
    cleanup: () => {
      removeFileIfExists(dbPath);
      removeFileIfExists(`${dbPath}-wal`);
      removeFileIfExists(`${dbPath}-shm`);
    }
  };
}

export function createTestDb(): TestDbHandle {
  const { dbPath, cleanup: cleanupFiles } = createTempDbPath();
  const db = createDatabase(dbPath);

  return {
    db,
    dbPath,
    cleanup: () => {
      if (db.open) {
        db.close();
      }
      cleanupFiles();
    }
  };
}
