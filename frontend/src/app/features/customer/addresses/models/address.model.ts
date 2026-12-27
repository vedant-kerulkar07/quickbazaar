export type AddressType = 'home' | 'work' | 'other';

export interface CustomerAddress {
  id: number;
  customer_id: number;
  full_name: string;
  phone: string;
  address_type: AddressType;
  address_line: string;
  landmark: string | null;
  city: string;
  state: string;
  postal_code: string;
  latitude: number | string | null;
  longitude: number | string | null;
  is_default: boolean | number;
  created_at: string;
  updated_at: string;
}

export interface CustomerAddressInput {
  full_name: string;
  phone: string;
  address_type: AddressType;
  address_line: string;
  landmark: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  is_default: boolean;
}

export interface AddressApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}
