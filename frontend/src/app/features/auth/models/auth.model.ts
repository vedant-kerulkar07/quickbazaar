export type UserRole =
  | 'customer'
  | 'shop_owner'
  | 'delivery_boy'
  | 'admin';

export interface AuthUser {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  phone: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  user: AuthUser;
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  user: AuthUser;
}