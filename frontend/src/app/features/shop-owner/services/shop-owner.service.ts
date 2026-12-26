import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../../core/config/api.config';
import { API_SUPPRESS_SUCCESS_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ApiMessage,
  BusinessHour,
  BusinessHoursResponse,
  CategoryListResponse,
  DeliverySlot,
  DeliverySlotsResponse,
  Holiday,
  HolidayListResponse,
  InventorySummary,
  InventoryProduct,
  Order,
  OrderListResponse,
  Product,
  ProductListResponse,
  ProductRequest,
  Shop,
  ShopListResponse,
  ShopResponse,
  OwnerDashboardSummary,
  OwnerNotification,
} from '../models/shop-owner.model';
import { ShopOwnerReportData } from '../models/shop-owner-report.model';

@Injectable({ providedIn: 'root' })
export class ShopOwnerService {
  private readonly http = inject(HttpClient);
  private readonly shopUrl = `${API_CONFIG.baseUrl}/owner/shops`;
  private readonly productUrl = `${API_CONFIG.baseUrl}/owner/products`;
  private readonly orderUrl = `${API_CONFIG.baseUrl}/owner/orders`;
  private readonly inventoryUrl = `${API_CONFIG.baseUrl}/inventory/owner`;
  private readonly dashboardUrl = `${API_CONFIG.baseUrl}/owner/dashboard`;
  private readonly reportUrl = `${API_CONFIG.baseUrl}/owner/reports`;
  private readonly notificationsUrl = `${API_CONFIG.baseUrl}/owner/notifications`;

  getDashboardSummary(): Observable<{ success: boolean; data: OwnerDashboardSummary }> {
    return this.http.get<{ success: boolean; data: OwnerDashboardSummary }>(`${this.dashboardUrl}/summary`);
  }
  getNotifications(): Observable<{ success: boolean; data: OwnerNotification[] }> {
    return this.http.get<{ success: boolean; data: OwnerNotification[] }>(this.notificationsUrl);
  }
  getReports(dateFrom = '', dateTo = ''): Observable<{ success: boolean; data: ShopOwnerReportData }> {
    let params = new HttpParams();
    if (dateFrom) params = params.set('date_from', dateFrom);
    if (dateTo) params = params.set('date_to', dateTo);
    return this.http.get<{ success: boolean; data: ShopOwnerReportData }>(this.reportUrl, { params });
  }
  exportReports(dateFrom = '', dateTo = ''): Observable<Blob> {
    let params = new HttpParams();
    if (dateFrom) params = params.set('date_from', dateFrom);
    if (dateTo) params = params.set('date_to', dateTo);
    return this.http.get(`${this.reportUrl}/export`, { params, responseType: 'blob' });
  }
  getMyShops(): Observable<ShopListResponse> {
    return this.http.get<ShopListResponse>(`${this.shopUrl}/my-shops`);
  }
  getShop(id: number): Observable<ShopResponse> {
    return this.http.get<ShopResponse>(`${this.shopUrl}/${id}`);
  }
  updateShop(id: number, data: Partial<Shop>): Observable<ApiMessage> {
    return this.http.put<ApiMessage>(`${this.shopUrl}/${id}`, data);
  }
  updateAvailability(
    id: number,
    data: {
      availability_mode: Shop['availability_mode'];
      accepting_orders: boolean;
      temporary_closed_until?: string | null;
      temporary_close_reason?: string | null;
    },
  ): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.shopUrl}/${id}/availability`, data);
  }
  getBusinessHours(id: number): Observable<BusinessHoursResponse> {
    return this.http.get<BusinessHoursResponse>(`${this.shopUrl}/${id}/business-hours`);
  }
  updateBusinessHours(id: number, hours: BusinessHour[]): Observable<BusinessHoursResponse> {
    return this.http.put<BusinessHoursResponse>(`${this.shopUrl}/${id}/business-hours`, { hours });
  }
  getHolidays(id: number): Observable<HolidayListResponse> {
    return this.http.get<HolidayListResponse>(`${this.shopUrl}/${id}/holidays`);
  }
  createHoliday(id: number, data: Pick<Holiday, 'start_date' | 'end_date' | 'reason'>): Observable<ApiMessage> {
    return this.http.post<ApiMessage>(`${this.shopUrl}/${id}/holidays`, data);
  }
  updateHoliday(id: number, holidayId: number, data: Pick<Holiday, 'start_date' | 'end_date' | 'reason'>): Observable<ApiMessage> {
    return this.http.put<ApiMessage>(`${this.shopUrl}/${id}/holidays/${holidayId}`, data);
  }
  updateHolidayStatus(id: number, holidayId: number, is_active: boolean): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.shopUrl}/${id}/holidays/${holidayId}/status`, { is_active });
  }
  deleteHoliday(id: number, holidayId: number): Observable<ApiMessage> {
    return this.http.delete<ApiMessage>(`${this.shopUrl}/${id}/holidays/${holidayId}`);
  }
  getDeliverySlots(id: number, date?: string): Observable<DeliverySlotsResponse> {
    let params = new HttpParams();
    if (date) params = params.set('date', date);
    return this.http.get<DeliverySlotsResponse>(`${this.shopUrl}/${id}/delivery-slots`, { params });
  }
  createDeliverySlot(id: number, slot: Pick<DeliverySlot, 'slot_date' | 'start_time' | 'end_time' | 'max_orders'>): Observable<ApiMessage> {
    return this.http.post<ApiMessage>(`${this.shopUrl}/${id}/delivery-slots`, slot);
  }
  updateDeliverySlot(id: number, slotId: number, slot: Pick<DeliverySlot, 'slot_date' | 'start_time' | 'end_time' | 'max_orders'>): Observable<ApiMessage> {
    return this.http.put<ApiMessage>(`${this.shopUrl}/${id}/delivery-slots/${slotId}`, slot);
  }
  updateDeliverySlotStatus(id: number, slotId: number, status: DeliverySlot['status']): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.shopUrl}/${id}/delivery-slots/${slotId}/status`, { status });
  }
  deleteDeliverySlot(id: number, slotId: number): Observable<ApiMessage> {
    return this.http.delete<ApiMessage>(`${this.shopUrl}/${id}/delivery-slots/${slotId}`);
  }
  getCategories(): Observable<CategoryListResponse> {
    const params = new HttpParams().set('page', 1).set('limit', 50);
    return this.http.get<CategoryListResponse>(`${API_CONFIG.baseUrl}/categories`, { params });
  }
  getProducts(query: Record<string, string | number | undefined> = {}): Observable<ProductListResponse> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<ProductListResponse>(this.productUrl, { params });
  }
  createProduct(data: ProductRequest): Observable<ApiMessage> {
    return this.http.post<ApiMessage>(this.productUrl, data, {
      context: new HttpContext().set(API_SUPPRESS_SUCCESS_TOAST, true),
    });
  }
  updateProduct(id: number, data: ProductRequest): Observable<ApiMessage> {
    return this.http.put<ApiMessage>(`${this.productUrl}/${id}`, data, {
      context: new HttpContext().set(API_SUPPRESS_SUCCESS_TOAST, true),
    });
  }
  uploadProductImage(shopId: number, image: File): Observable<{ success: boolean; data: { image_url: string } }> {
    const body = new FormData();
    body.append('shop_id', String(shopId));
    body.append('image', image);
    return this.http.post<{ success: boolean; data: { image_url: string } }>(
      `${this.productUrl}/upload-image`,
      body,
      {
        context: new HttpContext().set(API_SUPPRESS_SUCCESS_TOAST, true),
      },
    );
  }
  updateStock(id: number, stock_quantity: number): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.productUrl}/${id}/stock`, { stock_quantity });
  }
  updateProductStatus(id: number, status: Product['status']): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.productUrl}/${id}/status`, { status });
  }
  deleteProduct(id: number): Observable<ApiMessage> {
    return this.http.delete<ApiMessage>(`${this.productUrl}/${id}`);
  }
  getOrders(query: Record<string, string | number | undefined> = {}): Observable<OrderListResponse> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<OrderListResponse>(this.orderUrl, { params });
  }
  getOrder(id: number): Observable<{ success: boolean; data: Order }> {
    return this.http.get<{ success: boolean; data: Order }>(`${this.orderUrl}/${id}`);
  }
  updateOrderStatus(id: number, status: string): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.orderUrl}/${id}/status`, { status });
  }
  getInventorySummary(): Observable<{ success: boolean; data: InventorySummary }> {
    return this.http.get<{ success: boolean; data: InventorySummary }>(`${this.inventoryUrl}/summary`);
  }
  getLowStock(): Observable<{ success: boolean; data: InventoryProduct[] }> {
    return this.http.get<{ success: boolean; data: InventoryProduct[] }>(`${this.inventoryUrl}/low-stock`);
  }
  getOutOfStock(): Observable<{ success: boolean; data: InventoryProduct[] }> {
    return this.http.get<{ success: boolean; data: InventoryProduct[] }>(`${this.inventoryUrl}/out-of-stock`);
  }
  adjustStock(productId: number, quantityChange: number): Observable<ApiMessage> {
    return this.http.patch<ApiMessage>(`${this.inventoryUrl}/${productId}/adjust-stock`, { quantityChange });
  }
}
