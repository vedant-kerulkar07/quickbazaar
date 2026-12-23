export interface AdminOrderSummary {
  order_id: number;
  order_number: string;
  customer_id: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  total_amount: number;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  payment_method: string;
  payment_status: string;
  order_status: string;
  created_at: string;
  updated_at: string;
  shop_order_count: number;
}

export interface AdminOrderItem {
  id: number;
  product_id: number;
  product_name: string;
  product_image?: string;
  unit?: string;
  quantity: number;
  unit_price: number;
  discount_price: number | null;
  item_subtotal: number;
  item_discount: number;
  item_total: number;
}

export interface AdminShopOrder {
  id: number;
  shop_id: number;
  shop_name: string;
  shop_phone?: string;
  shop_email?: string;
  shop_address?: string;
  shop_city?: string;
  shop_state?: string;
  shop_postal_code?: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  total_amount: number;
  order_status: string;
  delivery_status: string;
  delivery_partner_name?: string;
  delivery_partner_phone?: string;
  items: AdminOrderItem[];
  created_at: string;
  updated_at: string;
}

export interface AdminOrderDetails extends AdminOrderSummary {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_full_name: string;
  delivery_phone: string;
  delivery_address_line: string;
  delivery_landmark?: string;
  delivery_city: string;
  delivery_state: string;
  delivery_postal_code: string;
  notes?: string;
  shop_orders: AdminShopOrder[];
  payments: Array<{
    payment_id: number;
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    amount: number;
    currency: string;
    payment_status: string;
    payment_method: string;
    failure_reason?: string;
    created_at: string;
  }>;
  refunds: Array<{
    refund_id: number;
    razorpay_refund_id?: string;
    refund_amount: number;
    refund_status: string;
    reason?: string;
    failure_reason?: string;
    created_at: string;
  }>;
  status_history: Array<{
    status: string;
    created_at: string;
    updated_at: string;
  }>;
}

export interface AdminOrdersQuery {
  search?: string;
  status?: string;
  payment_status?: string;
  date_from?: string;
  date_to?: string;
  sort?: string;
  page?: number;
  limit?: number;
}
