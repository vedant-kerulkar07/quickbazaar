export interface Shop {
  id: number;
  shop_name: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  latitude?: number | null;
  longitude?: number | null;
  availability_mode: 'automatic' | 'force_open' | 'force_closed';
  accepting_orders: boolean | 0 | 1;
  status: string;
}

export interface ShopListResponse {
  success: boolean;
  shops: Shop[];
}

export interface ShopResponse {
  success: boolean;
  shop: Shop;
}

export interface ApiMessage {
  success: boolean;
  message: string;
  data?: {
    verification_restarted?: boolean;
    correction_resubmitted?: boolean;
    [key: string]: unknown;
  };
}

export interface BusinessHour {
  id?: number;
  shop_id?: number;
  day_of_week: string;
  opening_time: string | null;
  closing_time: string | null;
  is_closed: boolean | 0 | 1;
}

export interface BusinessHoursResponse {
  success: boolean;
  data: BusinessHour[];
}

export interface Holiday {
  id: number;
  shop_id: number;
  start_date: string;
  end_date: string;
  reason: string | null;
  is_active: boolean | 0 | 1;
  created_at?: string;
}

export interface HolidayListResponse {
  success: boolean;
  data: Holiday[];
}

export interface DeliverySlot {
  id: number;
  shop_id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
  max_orders: number;
  booked_orders: number;
  available_orders: number;
  status: 'active' | 'inactive';
}

export interface DeliverySlotsResponse {
  success: boolean;
  data: DeliverySlot[];
}

export interface Category {
  id: number;
  category_name: string;
  slug: string;
}

export interface CategoryListResponse {
  success: boolean;
  data: Category[];
}

export interface Product {
  id: number;
  shop_id: number;
  category_id: number;
  category_name: string;
  product_name: string;
  slug: string;
  description: string | null;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  unit: string;
  product_image: string | null;
  status: 'active' | 'inactive' | 'out_of_stock';
  verification_status:
    | 'PENDING_AI'
    | 'AI_PROCESSING'
    | 'AUTO_APPROVED'
    | 'NEEDS_ADMIN_REVIEW'
    | 'ADMIN_APPROVED'
    | 'ADMIN_REJECTED'
    | 'CORRECTION_REQUESTED'
    | 'AI_FAILED'
    | null;
  verification_updated_at: string | null;
  verification_reasons: string[] | null;
  verification_warnings: string[] | null;
  verification_suggestions: {
    name_suggestion?: string;
    description_suggestion?: string;
    suggested_category_id?: number;
  } | null;
  verification_instructions: string | null;
  verification_corrections: Array<{
    field: string;
    instruction: string;
  }>;
  marketplace_eligible: boolean;
}

export interface ProductListResponse {
  success: boolean;
  data: {
    products: Product[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}

export interface ProductRequest {
  shop_id: number;
  category_id: number;
  product_name: string;
  slug: string;
  description: string | null;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  unit: string;
  product_image: string | null;
}

export interface InventorySummary {
  total_products: number;
  in_stock_products: number;
  low_stock_products: number;
  out_of_stock_products: number;
  total_stock_quantity: number;
  [key: string]: number;
}

export interface InventoryProduct {
  product_id: number;
  shop_id: number;
  shop_name: string;
  product_name: string;
  stock_quantity: number;
  unit: string;
  status: string;
}

export interface Order {
  shop_order_id: number;
  shop_order_number: string;
  order_status: string;
  total_amount: number;
  subtotal?: number;
  delivery_fee?: number;
  discount_amount?: number;
  payment_status: string;
  delivery_full_name: string;
  created_at: string;
  order_number?: string;
  delivery_phone?: string;
  delivery_address_line?: string;
  delivery_landmark?: string | null;
  delivery_city?: string;
  delivery_state?: string;
  delivery_postal_code?: string;
  payment_method?: string;
  notes?: string | null;
  items?: OrderItem[];
}

export interface OrderItem {
  order_item_id: number;
  product_id: number;
  product_name: string;
  product_image: string | null;
  unit: string;
  quantity: number;
  unit_price: number;
  discount_price: number | null;
  item_subtotal: number;
  item_discount: number;
  item_total: number;
}

export interface OrderListResponse {
  success: boolean;
  data: Order[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface OwnerDashboardSummary {
  total_shops: number;
  today_orders: number;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  today_revenue: number;
  total_revenue: number;
  total_products: number;
  total_stock_quantity: number;
  low_stock_products: number;
  out_of_stock_products: number;
}

export interface OwnerNotification {
  id: string;
  type: 'new_order' | 'order_cancelled' | 'out_of_stock' | 'low_stock' | 'shop_status';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  occurred_at: string | null;
  resource_id: number;
}
