export type DeliveryPartnerStatus = 'pending' | 'active' | 'inactive' | 'blocked';

export interface DeliveryPartner {
  delivery_boy_id: number;
  full_name: string;
  email: string;
  phone: string;
  status: DeliveryPartnerStatus;
  email_verified: number | boolean;
  profile_id?: number;
  vehicle_type?: string;
  vehicle_number?: string | null;
  driving_license_number?: string | null;
  is_available?: number | boolean;
  created_at: string;
  updated_at?: string;
}

export interface DeliveryPartnerListResponse {
  success: boolean;
  message: string;
  data: DeliveryPartner[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface DeliveryPartnerActionResponse {
  success: boolean;
  message: string;
  data?: DeliveryPartner & { status?: DeliveryPartnerStatus };
}

export interface CreateDeliveryPartnerRequest {
  full_name: string;
  email: string;
  phone: string;
  vehicle_type: 'bicycle' | 'bike' | 'scooter' | 'other';
  vehicle_number?: string;
  driving_license_number?: string;
}
