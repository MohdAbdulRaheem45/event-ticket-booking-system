import type Database from 'better-sqlite3';
import cors from 'cors';
import express, { type Express } from 'express';
import { loadConfig, type AppConfig } from './config/env';
import { AuthController } from './controllers/auth.controller';
import { EventController } from './controllers/event.controller';
import { createDatabase } from './db/database';
import { AppError } from './errors/AppError';
import { createAuthMiddleware } from './middleware/auth.middleware';
import { errorMiddleware } from './middleware/error.middleware';
import { EventRepository } from './repositories/event.repository';
import { UserRepository } from './repositories/user.repository';
import { createAuthRouter } from './routes/auth.routes';
import { createEventRouter } from './routes/event.routes';
import { AuthService } from './services/auth.service';
import { EventService } from './services/event.service';

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
}

export interface AppInstance {
  app: Express;
  db: Database.Database;
  config: AppConfig;
  close: () => void;
}

export function createApp(options: CreateAppOptions = {}): AppInstance {
  const config = loadConfig(options.config);
  const db = createDatabase(config.dbPath);

  const userRepo = new UserRepository(db);
  const eventRepo = new EventRepository(db);
  const authService = new AuthService(userRepo, {
    jwtSecret: config.jwtSecret,
    jwtExpiresInSeconds: config.jwtExpiresInSeconds,
    adminInviteCode: config.adminInviteCode
  });
  const eventService = new EventService(eventRepo);
  const { authenticate, requireAdmin } = createAuthMiddleware(authService);
  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);

  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController, authenticate));
  app.use('/api/events', createEventRouter(eventController, authenticate, requireAdmin));

  app.use((_req, _res, next) => {
    next(new AppError('Route not found', 404, 'NOT_FOUND'));
  });

  app.use(errorMiddleware);

  return {
    app,
    db,
    config,
    close: () => {
      if (db.open) {
        db.close();
      }
    }
  };
}
