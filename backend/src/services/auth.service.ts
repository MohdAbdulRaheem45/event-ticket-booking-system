import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { AppConfig } from '../config/env';
import { AppError } from '../errors/AppError';
import type { UserRepository } from '../repositories/user.repository';
import type { PublicUser, UserRecord, UserRole } from '../types/models';
import { validateLoginInput, validateRegisterInput } from '../utils/auth.validators';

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

export class AuthService {
  private readonly userRepo: UserRepository;
  private readonly config: AuthConfig;

  constructor(userRepo: UserRepository, config: AuthConfig) {
    this.userRepo = userRepo;
    this.config = config;
  }

  public async register(input: RegisterInput): Promise<AuthResult> {
    const { name, email, password, adminInviteCode } = validateRegisterInput(input);
    const role = this.resolveRegistrationRole(adminInviteCode);

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const created = this.userRepo.create({ name, email, passwordHash, role });

    const user = this.toPublicUser(created);
    return {
      token: this.signToken(user),
      user
    };
  }

  public async login(input: LoginInput): Promise<AuthResult> {
    const { email, password } = validateLoginInput(input);

    const existing = this.userRepo.findByEmail(email);
    if (!existing) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(password, existing.passwordHash);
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

  private resolveRegistrationRole(adminInviteCode: string | undefined): UserRole {
    if (adminInviteCode === undefined) {
      return 'user';
    }
    const configuredCode = this.config.adminInviteCode;
    if (!configuredCode || adminInviteCode !== configuredCode) {
      throw new AppError('Invalid admin invite code', 403, 'INVALID_ADMIN_CODE');
    }
    return 'admin';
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
