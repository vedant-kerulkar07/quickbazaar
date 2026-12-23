export interface ActivityPagination {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
  total_pages?: number;
}

export interface CustomerRefund {
  refund_id: number;
  order_id: number;
  payment_id: number;
  razorpay_refund_id: string | null;
  refund_amount: number | string;
  refund_status: string;
  reason: string | null;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
  order_number: string;
}

export interface CustomerRefundDetails extends CustomerRefund {
  order_status: string;
  order_payment_status: string;
  order_total_amount: number | string;
  payment_method: string;
  payment_status: string;
  currency: string;
}

export interface RefundHistoryResponse {
  success: boolean;
  message: string;
  count?: number;
  refunds?: CustomerRefund[];
  pagination?: ActivityPagination;
}

export interface RefundDetailsResponse {
  success: boolean;
  message: string;
  refund?: CustomerRefundDetails;
}

export interface CustomerNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  occurred_at: string;
  resource_id: number;
}

export interface NotificationsResponse {
  success: boolean;
  message?: string;
  items?: CustomerNotification[];
  pagination?: ActivityPagination;
}
