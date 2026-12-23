import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../../core/config/api.config';

@Injectable({ providedIn: 'root' })
export class ShopOwnerService {
  private readonly http = inject(HttpClient);
  private readonly shopUrl = `${API_CONFIG.baseUrl}/owner/shops`;
  private readonly productUrl = `${API_CONFIG.baseUrl}/owner/products`;
  private readonly orderUrl = `${API_CONFIG.baseUrl}/owner/orders`;
  private readonly inventoryUrl = `${API_CONFIG.baseUrl}/inventory/owner`;

  getMyShops(): Observable<any> {
    return this.http.get<any>(`${this.shopUrl}/my-shops`);
  }
  getShop(id: number): Observable<any> {
    return this.http.get<any>(`${this.shopUrl}/${id}`);
  }
  updateShop(id: number, data: any): Observable<any> {
    return this.http.put<any>(`${this.shopUrl}/${id}`, data);
  }
  updateAvailability(id: number, data: any): Observable<any> {
    return this.http.patch<any>(`${this.shopUrl}/${id}/availability`, data);
  }
  getBusinessHours(id: number): Observable<any> {
    return this.http.get<any>(`${this.shopUrl}/${id}/business-hours`);
  }
  updateBusinessHours(id: number, hours: any[]): Observable<any> {
    return this.http.put<any>(`${this.shopUrl}/${id}/business-hours`, { hours });
  }
  getHolidays(id: number): Observable<any> {
    return this.http.get<any>(`${this.shopUrl}/${id}/holidays`);
  }
  createHoliday(id: number, data: any): Observable<any> {
    return this.http.post<any>(`${this.shopUrl}/${id}/holidays`, data);
  }
  deleteHoliday(id: number, holidayId: number): Observable<any> {
    return this.http.delete<any>(`${this.shopUrl}/${id}/holidays/${holidayId}`);
  }
  getProducts(query: any = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<any>(this.productUrl, { params });
  }
  createProduct(data: any): Observable<any> {
    return this.http.post<any>(this.productUrl, data);
  }
  updateProduct(id: number, data: any): Observable<any> {
    return this.http.put<any>(`${this.productUrl}/${id}`, data);
  }
  updateStock(id: number, stock_quantity: number): Observable<any> {
    return this.http.patch<any>(`${this.productUrl}/${id}/stock`, { stock_quantity });
  }
  updateProductStatus(id: number, status: string): Observable<any> {
    return this.http.patch<any>(`${this.productUrl}/${id}/status`, { status });
  }
  deleteProduct(id: number): Observable<any> {
    return this.http.delete<any>(`${this.productUrl}/${id}`);
  }
  getOrders(query: any = {}): Observable<any> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<any>(this.orderUrl, { params });
  }
  getOrder(id: number): Observable<any> {
    return this.http.get<any>(`${this.orderUrl}/${id}`);
  }
  updateOrderStatus(id: number, status: string): Observable<any> {
    return this.http.patch<any>(`${this.orderUrl}/${id}/status`, { status });
  }
  getInventorySummary(): Observable<any> {
    return this.http.get<any>(`${this.inventoryUrl}/summary`);
  }
  getLowStock(): Observable<any> {
    return this.http.get<any>(`${this.inventoryUrl}/low-stock`);
  }
}
