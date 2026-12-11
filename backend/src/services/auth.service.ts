import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { AppConfig } from '../config/env';
import { AppError } from '../errors/AppError';
import type { UserRepository } from '../repositories/user.repository';
import type { PublicUser, UserRecord, UserRole } from '../types/models';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  adminInviteCode?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokenPayload {
  sub: number;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

type AuthConfig = Pick<AppConfig, 'jwtSecret' | 'jwtExpiresInSeconds' | 'adminInviteCode'>;

const BCRYPT_SALT_ROUNDS = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthService {
  private readonly userRepo: UserRepository;
  private readonly config: AuthConfig;

  constructor(userRepo: UserRepository, config: AuthConfig) {
    this.userRepo = userRepo;
    this.config = config;
  }

  public async register(input: RegisterInput): Promise<AuthResult> {
    if (!input || typeof input.name !== 'string' || input.name.trim().length === 0) {
      throw new AppError('Name is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof input.email !== 'string' || !EMAIL_REGEX.test(input.email.trim())) {
      throw new AppError('A valid email address is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof input.password !== 'string' || input.password.length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400, 'VALIDATION_ERROR');
    }

    let role: UserRole = 'user';
    if (input.adminInviteCode !== undefined) {
      const configuredCode = this.config.adminInviteCode;
      if (!configuredCode || input.adminInviteCode !== configuredCode) {
        throw new AppError('Invalid admin invite code', 403, 'INVALID_ADMIN_CODE');
      }
      role = 'admin';
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    const created = this.userRepo.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role
    });

    const user = this.toPublicUser(created);
    return {
      token: this.signToken(user),
      user
    };
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    if (!input || typeof input.email !== 'string' || !EMAIL_REGEX.test(input.email.trim())) {
      throw new AppError('A valid email address is required', 400, 'VALIDATION_ERROR');
    }
    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new AppError('Password is required', 400, 'VALIDATION_ERROR');
    }

    const existing = this.userRepo.findByEmail(input.email);
    if (!existing) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(input.password, existing.passwordHash);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const user = this.toPublicUser(existing);
    return {
      token: this.signToken(user),
      user
    };
  }

  public verifyToken(token: string): AuthTokenPayload {
    try {
      const decoded = jwt.verify(token, this.config.jwtSecret) as JwtPayload;
      const sub = Number(decoded.sub);
      const email = decoded.email;
      const role = decoded.role;

      if (
        !Number.isInteger(sub) ||
        sub <= 0 ||
        typeof email !== 'string' ||
        (role !== 'user' && role !== 'admin')
      ) {
        throw new AppError('Invalid authentication token', 401, 'INVALID_TOKEN');
      }

      return {
        sub,
        email,
        role,
        iat: decoded.iat,
        exp: decoded.exp
      };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
    }
  }

  public getCurrentUser(userId: number): PublicUser {
    const record = this.userRepo.findById(userId);
    if (!record) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    return this.toPublicUser(record);
  }

  private signToken(user: PublicUser): string {
    return jwt.sign({ email: user.email, role: user.role }, this.config.jwtSecret, {
      subject: String(user.id),
      expiresIn: this.config.jwtExpiresInSeconds
    });
  }

  private toPublicUser(record: UserRecord): PublicUser {
    return {
      id: record.id,
      name: record.name,
      email: record.email,
      role: record.role,
      createdAt: record.createdAt
    };
  }
}
