import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import type { AuthService } from '../services/auth.service';

export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    this.authService = authService;
  }

  public register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { name, email, password, adminInviteCode } = req.body ?? {};
      const result = await this.authService.register({
        name,
        email,
        password,
        adminInviteCode
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = req.body ?? {};
      const result = await this.authService.login({ email, password });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  public me = (req: Request, res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401, 'AUTH_REQUIRED');
      }
      const user = this.authService.getCurrentUser(req.user.sub);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  };
}
