export interface DeliveryProfile {
  delivery_boy_id: number;
  full_name: string;
  email: string;
  phone: string;
  status: string;
  email_verified: number | boolean;
  vehicle_type?: string;
  vehicle_number?: string | null;
  driving_license_number?: string | null;
  profile_image?: string | null;
  is_available: number | boolean;
  current_latitude?: number | null;
  current_longitude?: number | null;
  location_updated_at?: string | null;
  location_status?: 'live' | 'stale' | 'not_available';
}

export interface DeliveryOrder {
  shop_order_id: number;
  shop_order_number: string;
  order_number?: string;
  total_amount?: number;
  order_status?: string;
  delivery_status: string;
  shop_name?: string;
  shop_address?: string;
  shop_city?: string;
  shop_phone?: string;
  shop_latitude?: number | string | null;
  shop_longitude?: number | string | null;
  delivery_full_name?: string;
  delivery_phone?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_postal_code?: string;
  delivery_address_line?: string;
  delivery_latitude?: number | string | null;
  delivery_longitude?: number | string | null;
  notes?: string;
  items?: Array<Record<string, unknown>>;
  created_at?: string;
}

export interface DeliveryHistoryItem {
  history_id: number;
  shop_order_id: number;
  shop_order_number: string;
  delivery_status: string;
  order_status: string;
  assignment_status: string;
  failure_reason?: string | null;
  assigned_at: string;
  completed_at?: string | null;
  shop_name?: string;
  shop_address?: string;
  shop_city?: string;
  total_amount?: number;
  payment_status?: string;
}

export interface EarningsSummary {
  total_deliveries: number;
  total_earnings: number;
  pending_earnings: number;
  paid_earnings: number;
  periods?: {
    today: number;
    week: number;
    month: number;
  };
}

export interface DeliveryNotification {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  occurred_at?: string | null;
  resource_id?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}
