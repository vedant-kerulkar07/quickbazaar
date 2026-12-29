export interface CustomerShop {
  shop_id: number;
  shop_name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  shop_image: string | null;
  availability_mode: string | null;
  accepting_orders: boolean | number;
  temporary_closed_until: string | null;
  temporary_close_reason: string | null;
  preparation_time: number | null;
  timezone: string | null;
  created_at: string;
  active?: boolean;
  coverage_evaluated?: boolean;
  serviceable?: boolean;
  open?: boolean | null;
  can_order_instantly?: boolean;
  distance_meters?: number | null;
}

export interface CustomerShopsResponse {
  success: boolean;
  message: string;
  data: CustomerShop[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}
