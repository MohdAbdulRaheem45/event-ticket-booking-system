import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors/AppError';
import type { AuthService } from '../services/auth.service';

export interface AuthMiddleware {
  authenticate: RequestHandler;
}

export function createAuthMiddleware(authService: AuthService): AuthMiddleware {
  const authenticate: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
      return;
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme !== 'Bearer' || !token || token.trim().length === 0) {
      next(new AppError('Invalid Authorization header format', 401, 'INVALID_TOKEN'));
      return;
    }

    try {
      req.user = authService.verifyToken(token.trim());
      next();
    } catch (err) {
      next(err);
    }
  };

  return { authenticate };
}
