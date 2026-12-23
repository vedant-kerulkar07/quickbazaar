export interface CreateShopOwnerRequest {
  full_name: string;
  email: string;
  phone: string;
}

export interface CreatedShopOwner {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  role: 'shop_owner';
  status: 'active' | 'inactive' | 'blocked' | 'pending';
  created_at?: string;
}

export interface CreateShopOwnerResponse {
  success: boolean;
  message: string;
  shop_owner: CreatedShopOwner;
}

export interface AdminShopOwner {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  status: 'active' | 'inactive' | 'blocked' | 'pending';
  email_verified: boolean | number;
  created_at: string;
  updated_at?: string;
  assigned_shop_count: number;
  assigned_shops: AdminAssignedShop[];
}

export interface AdminAssignedShop {
  shop_id: number;
  shop_name: string;
}

export interface AdminShopOwnerQuery {
  search?: string;
  status?: AdminShopOwner['status'] | '';
  verification?: 'verified' | 'unverified' | '';
  assignment?: 'assigned' | 'unassigned' | '';
  page?: number;
  limit?: number;
}

export interface AdminShopOwnersResponse {
  success: boolean;
  message: string;
  data: AdminShopOwner[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface EligibleAdminShopOwner {
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  assigned_shop_count: number;
  assigned_shops: AdminAssignedShop[];
}

export interface EligibleAdminShopOwnersResponse {
  success: boolean;
  message: string;
  data: EligibleAdminShopOwner[];
  pagination: AdminShopOwnersResponse['pagination'];
}

export interface AdminShopOwnerDetailsResponse {
  success: boolean;
  message: string;
  data: AdminShopOwner;
}