export type CheckoutPaymentMethod = 'cod' | 'online';

export interface CheckoutOrderRequest {
  address_id: number;
  payment_method: CheckoutPaymentMethod;
  notes?: string;
}

export interface CheckoutApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}

export interface CreatedCustomerOrder {
  order_id: number;
  order_number: string;
  customer_id: number;
  subtotal: number | string;
  delivery_fee: number | string;
  discount_amount: number | string;
  total_amount: number | string;
  payment_method: CheckoutPaymentMethod;
  payment_status: string;
  order_status: string;
  shop_orders: Array<{
    shop_order_id: number;
    shop_id: number;
    shop_name: string;
    shop_order_number: string;
    subtotal: number | string;
    total_amount: number | string;
  }>;
}

export interface RazorpayOrder {
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  orderId: number;
  orderNumber: string;
}

export interface RazorpayPaymentCallback {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifiedPayment {
  success: boolean;
  message: string;
  paymentId: number;
  orderId: number;
  paymentStatus: string;
}

export interface CustomerOrderDetails {
  order_id: number;
  customer_id: number;
  order_number: string;
  delivery_full_name: string;
  delivery_phone: string;
  delivery_address_line: string;
  delivery_landmark: string | null;
  delivery_city: string;
  delivery_state: string;
  delivery_postal_code: string;
  subtotal: number | string;
  delivery_fee: number | string;
  discount_amount: number | string;
  total_amount: number | string;
  payment_method: CheckoutPaymentMethod;
  payment_status: string;
  order_status: string;
  notes: string | null;
  created_at: string;
  shop_orders: Array<{
    shop_order_id: number;
    shop_id: number;
    shop_order_number: string;
    subtotal: number | string;
    delivery_fee: number | string;
    discount_amount: number | string;
    total_amount: number | string;
    order_status: string;
    delivery_status: string;
    shop_name: string;
    items: Array<{
      order_item_id: number;
      product_id: number;
      product_name: string;
      product_image: string | null;
      unit: string;
      quantity: number;
      unit_price: number | string;
      discount_price: number | string | null;
      item_subtotal: number | string;
      item_discount: number | string;
      item_total: number | string;
    }>;
  }>;
}

export type PaymentAttemptResult =
  | { status: 'paid' }
  | { status: 'cancelled'; message: string }
  | { status: 'failed'; message: string }
  | { status: 'retryable-error'; message: string }
  | { status: 'verification-pending'; message: string };

export interface OrderConfirmationNavigationState {
  canRetryPayment: boolean;
  paymentMessage: string;
}
