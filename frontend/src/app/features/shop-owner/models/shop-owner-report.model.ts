export interface ShopOwnerReportData {
  summary: {
    total_orders: number;
    completed_orders: number;
    pending_orders: number;
    cancelled_orders: number;
    total_revenue: number;
    average_order_value: number;
  };
  dailySales: Array<{
    period: string;
    orders: number;
    revenue: number;
  }>;
  orderStatusDistribution: Array<{
    status: string;
    count: number;
  }>;
  productPerformance: Array<{
    product_id: number;
    product_name: string;
    quantity: number;
    revenue: number;
  }>;
}
