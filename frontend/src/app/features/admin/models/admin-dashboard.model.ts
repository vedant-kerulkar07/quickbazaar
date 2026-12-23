export interface AdminDashboardStats {
  total_users: number;
  total_customers: number;
  total_shop_owners: number;
  total_delivery_boys: number;
  total_admins: number;
  active_users: number;
  inactive_users: number;
  blocked_users: number;
  verified_users: number;
  total_orders?: number;
  total_sales?: number;
  completed_orders?: number;
  pending_orders?: number;
  cancelled_orders?: number;
  successful_payments?: number;
  total_shops?: number;
  refund_total?: number;
}

export interface AdminDashboardResponse {
  success: boolean;
  message: string;
  stats: AdminDashboardStats;
}