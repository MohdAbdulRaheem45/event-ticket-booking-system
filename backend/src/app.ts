import type Database from 'better-sqlite3';
import cors from 'cors';
import express, { type Express } from 'express';
import { loadConfig, type AppConfig } from './config/env';
import { AuthController } from './controllers/auth.controller';
import { BookingController } from './controllers/booking.controller';
import { EventController } from './controllers/event.controller';
import { createDatabase } from './db/database';
import { AppError } from './errors/AppError';
import { createAuthMiddleware } from './middleware/auth.middleware';
import { errorMiddleware } from './middleware/error.middleware';
import { BookingRepository } from './repositories/booking.repository';
import { EventRepository } from './repositories/event.repository';
import { UserRepository } from './repositories/user.repository';
import { createAuthRouter } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';
import { AuthService } from './services/auth.service';
import { BookingService } from './services/booking.service';
import { EventService } from './services/event.service';

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
  nowProvider?: () => Date;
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
  const nowProvider = options.nowProvider ?? (() => new Date());

  const userRepo = new UserRepository(db);
  const eventRepo = new EventRepository(db);
  const bookingRepo = new BookingRepository(db);

  const authService = new AuthService(userRepo, {
    jwtSecret: config.jwtSecret,
    jwtExpiresInSeconds: config.jwtExpiresInSeconds,
    adminInviteCode: config.adminInviteCode
  });
  const eventService = new EventService(eventRepo, nowProvider);
  const bookingService = new BookingService(bookingRepo, nowProvider);

  const { authenticate, requireAdmin } = createAuthMiddleware(authService);
  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);
  const bookingController = new BookingController(bookingService);

  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController, authenticate));
  app.use(
    '/api/events',
    createEventRouter(eventController, bookingController, authenticate, requireAdmin)
  );
  app.use('/api/bookings', createBookingRouter(bookingController, authenticate));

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
