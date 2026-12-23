export interface AdminReportSummary {
  total_orders: number;
  total_sales: number;
  completed_orders: number;
  pending_orders: number;
  cancelled_orders: number;
  successful_payments: number;
  refund_total: number;
  refund_count: number;
}

export interface AdminReportsData {
  summary: AdminReportSummary;
  dailySales: Array<{ period: string; orders: number; revenue: number }>;
  orderStatusDistribution: Array<{ status: string; count: number }>;
  paymentStatusDistribution: Array<{ status: string; count: number }>;
  shopPerformance: Array<{ shop_id: number; shop_name: string; orders: number; revenue: number }>;
  productPerformance: Array<{ product_id: number; product_name: string; quantity: number; revenue: number }>;
}
