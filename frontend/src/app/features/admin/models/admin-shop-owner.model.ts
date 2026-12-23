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