import path from 'path';

export interface AppConfig {
  port: number;
  dbPath: string;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  adminInviteCode?: string;
  corsOrigin: string;
}

const DEFAULT_DEV_JWT_SECRET = 'stagepass-dev-only-jwt-secret-change-in-production';

function normalizeOptionalString(value: string | undefined): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const isProduction = process.env.NODE_ENV === 'production';
  const rawJwtSecret = normalizeOptionalString(overrides.jwtSecret ?? process.env.JWT_SECRET);

  if (isProduction && !rawJwtSecret) {
    throw new Error('JWT_SECRET must be set to a non-empty value in production');
  }

  const defaultDbPath = path.resolve(process.cwd(), 'data', 'stagepass.db');
  const rawAdminInviteCode =
    overrides.adminInviteCode !== undefined
      ? normalizeOptionalString(overrides.adminInviteCode)
      : normalizeOptionalString(process.env.ADMIN_INVITE_CODE);

  return {
    port: overrides.port ?? parsePositiveInt(process.env.PORT, 4000),
    dbPath: overrides.dbPath ?? (normalizeOptionalString(process.env.DB_PATH) ?? defaultDbPath),
    jwtSecret: rawJwtSecret ?? DEFAULT_DEV_JWT_SECRET,
    jwtExpiresInSeconds:
      overrides.jwtExpiresInSeconds ??
      parsePositiveInt(process.env.JWT_EXPIRES_IN_SECONDS, 86400),
    adminInviteCode: rawAdminInviteCode,
    corsOrigin:
      overrides.corsOrigin ?? (normalizeOptionalString(process.env.CORS_ORIGIN) ?? 'http://localhost:5173')
  };
}
