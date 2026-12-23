export interface CustomerOrderHistoryItem {
  order_id: number;
  order_number: string;
  subtotal: number | string;
  delivery_fee: number | string;
  discount_amount: number | string;
  total_amount: number | string;
  payment_method?: string;
  payment_status?: string;
  order_status: string;
  created_at: string;
  total_shop_orders: number;
}

export interface OrderHistoryPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface OrderHistoryApiResponse {
  success: boolean;
  message: string;
  data?: CustomerOrderHistoryItem[];
  pagination?: OrderHistoryPagination;
}

export interface OrderCancellationResult {
  orderId: number;
  orderStatus: string;
  cancelledShopOrders: number;
  refundRequired: boolean;
  refundId: number | null;
  refundAmount: number | null;
  razorpayPaymentId: string | null;
  currency: string | null;
  reason: string | null;
  refund: {
    refundId: number;
    razorpayRefundId?: string;
    refundStatus: string;
    message?: string;
  } | null;
}

export interface OrderCancellationApiResponse {
  success: boolean;
  message: string;
  data?: OrderCancellationResult;
}
