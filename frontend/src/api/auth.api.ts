import type { AuthResponse, LoginPayload, PublicUser, RegisterPayload } from '../types/api';
import { apiRequest } from './client';

export const authApi = {
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const trimmedCode = payload.adminInviteCode?.trim();
    const body: RegisterPayload = {
      name: payload.name,
      email: payload.email,
      password: payload.password,
      ...(trimmedCode ? { adminInviteCode: trimmedCode } : {})
    };

    return apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body
    });
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    return apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: payload
    });
  },

  async me(token: string): Promise<PublicUser> {
    const data = await apiRequest<{ user: PublicUser }>('/auth/me', {
      method: 'GET',
      token
    });
    return data.user;
  }
};
