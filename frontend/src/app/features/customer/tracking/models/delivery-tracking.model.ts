export interface CustomerDeliveryTracking {
  shop_order_id: number;
  shop_order_number: string;
  order_status: string;
  delivery_status: string;
  delivery_boy_id: number | null;
  delivery_boy_name: string | null;
  delivery_boy_phone: string | null;
  vehicle_type: string | null;
  vehicle_number: string | null;
  shop_name: string | null;
  shop_address: string | null;
  shop_city: string | null;
  shop_latitude: number | string | null;
  shop_longitude: number | string | null;
  delivery_address_line: string | null;
  delivery_landmark: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_postal_code: string | null;
  delivery_latitude: number | string | null;
  delivery_longitude: number | string | null;
  current_latitude: number | string | null;
  current_longitude: number | string | null;
  location_updated_at: string | null;
  location_status: 'live' | 'stale' | 'not_available' | string;
}

export interface DeliveryAssignmentHistory {
  delivery_boy_id: number | null;
  delivery_boy_name: string | null;
  assignment_status: string;
  failure_reason: string | null;
  assigned_at: string | null;
  completed_at: string | null;
}

export interface DeliveryLocationHistoryEntry {
  delivery_boy_id: number;
  delivery_boy_name: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  recorded_at: string | null;
}

export interface CustomerDeliveryLocationHistory {
  shop_order_id: number;
  shop_order_number: string;
  total_assignments: number;
  assignments: DeliveryAssignmentHistory[];
  total_locations: number;
  locations: DeliveryLocationHistoryEntry[];
}

export interface DeliveryTrackingApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}
