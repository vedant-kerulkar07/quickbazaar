export type AdminUserRole =
  | 'customer'
  | 'shop_owner'
  | 'delivery_boy'
  | 'admin';

export type AdminUserStatus =
  | 'active'
  | 'inactive'
  | 'blocked'
  | 'pending';

export interface AdminUser {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  role: AdminUserRole;
  status: AdminUserStatus;
  email_verified: boolean;
  created_at: string;
}

export interface AdminUsersResponse {
  success: boolean;
  message: string;
  count: number;
  page: number;
  limit: number;
  users: AdminUser[];
}

export interface AdminUsersQuery {
  search?: string;
  role?: AdminUserRole | '';
  status?: AdminUserStatus | '';
  page?: number;
  limit?: number;
}

export interface AdminUserResponse {
  success: boolean;
  message: string;
  user: AdminUser;
}

export interface UpdateAdminUserStatusRequest {
  status: AdminUserStatus;
}

export interface UpdateAdminUserStatusResponse {
  success: boolean;
  message: string;
}