export type AdminShopStatus =
  | 'pending'
  | 'active'
  | 'inactive'
  | 'blocked';

export interface AdminShop {
  shop_id: number;
  shop_owner_id: number;
  shop_owner_name: string;
  shop_owner_email: string;
  shop_owner_phone: string;
  shop_owner_status: 'active' | 'inactive' | 'blocked' | 'pending';
  shop_owner_email_verified: boolean | number;
  shop_name: string;
  slug: string;
  description: string | null;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number | null;
  longitude: number | null;
  shop_image: string | null;
  status: AdminShopStatus;
  availability_mode: string;
  accepting_orders: boolean;
  temporary_closed_until: string | null;
  temporary_close_reason: string | null;
  preparation_time: number;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface AdminShopsQuery {
  search?: string;
  status?: AdminShopStatus | '';
  page?: number;
  limit?: number;
}

export interface AdminShopsResponse {
  success: boolean;
  message: string;
  count: number;
  total?: number;
  page: number;
  limit: number;
  shops: AdminShop[];
}

export interface AdminShopResponse {
  success: boolean;
  message: string;
  shop: AdminShop;
}

export interface UpdateAdminShopStatusRequest {
  status: AdminShopStatus;
}

export interface UpdateAdminShopStatusResponse {
  success: boolean;
  message: string;
}

export interface AdminShopFormData {
  shop_name: string;
  description: string;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number | null;
  longitude: number | null;
}

export interface CreateAdminShopRequest extends AdminShopFormData {
  shop_owner_id: number;
}

export interface AdminShopActionResponse {
  success: boolean;
  message: string;
  shop: AdminShop;
}

export interface AssignAdminShopOwnerRequest {
  shop_owner_id: number;
}