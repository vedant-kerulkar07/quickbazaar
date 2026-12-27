import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_CONFIG } from '../../../core/config/api.config';
import { SUPPRESS_API_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ApiResponse,
  DeliveryHistoryItem,
  DeliveryNotification,
  DeliveryOrder,
  DeliveryProfile,
  EarningsSummary,
} from '../models/delivery.model';

@Injectable({ providedIn: 'root' })
export class DeliveryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = API_CONFIG.baseUrl;

  getProfile(): Observable<ApiResponse<DeliveryProfile>> {
    return this.http.get<ApiResponse<DeliveryProfile>>(
      `${this.baseUrl}/delivery-boy/profile`
    );
  }

  updateProfile(payload: Partial<DeliveryProfile>): Observable<ApiResponse<DeliveryProfile>> {
    return this.http.put<ApiResponse<DeliveryProfile>>(
      `${this.baseUrl}/delivery-boy/profile`,
      payload
    );
  }

  getOrders(): Observable<ApiResponse<DeliveryOrder[]>> {
    return this.http.get<ApiResponse<DeliveryOrder[]>>(
      `${this.baseUrl}/delivery-boy/orders`
    );
  }

  getOrder(orderId: number): Observable<ApiResponse<DeliveryOrder>> {
    return this.http.get<ApiResponse<DeliveryOrder>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}`
    );
  }

  acceptOrder(orderId: number): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/accept`,
      {}
    );
  }

  rejectOrder(orderId: number, reason?: string): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/reject`,
      reason ? { reason } : {}
    );
  }

  pickupOrder(orderId: number): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/pickup`,
      {}
    );
  }

  inTransitOrder(orderId: number): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/in-transit`,
      {}
    );
  }

  deliverOrder(orderId: number): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/delivered`,
      {}
    );
  }

  failOrder(orderId: number, failureReason: string): Observable<ApiResponse<never>> {
    return this.http.patch<ApiResponse<never>>(
      `${this.baseUrl}/delivery-boy/orders/${orderId}/failed`,
      { failure_reason: failureReason }
    );
  }

  updateLocation(payload: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    timestamp?: number;
  }): Observable<ApiResponse<unknown>> {
    return this.http.put<ApiResponse<unknown>>(
      `${this.baseUrl}/delivery-boy/location`,
      payload,
      { context: new HttpContext().set(SUPPRESS_API_TOAST, true) }
    );
  }

  updateAvailability(
    isAvailable: boolean,
    location?: {
      latitude: number;
      longitude: number;
      accuracy?: number;
      timestamp?: number;
    },
  ): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(
      `${this.baseUrl}/delivery-boy/location/availability`,
      { is_available: isAvailable, ...location }
    );
  }

  getHistory(params: Record<string, string | number>): Observable<ApiResponse<{
    items: DeliveryHistoryItem[];
    pagination: { page: number; limit: number; total: number; total_pages: number };
  }>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<ApiResponse<{
      items: DeliveryHistoryItem[];
      pagination: { page: number; limit: number; total: number; total_pages: number };
    }>>(`${this.baseUrl}/delivery-boy/history`, { params: httpParams });
  }

  getEarningsSummary(params: Record<string, string> = {}): Observable<ApiResponse<EarningsSummary>> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) httpParams = httpParams.set(key, value);
    });
    return this.http.get<ApiResponse<EarningsSummary>>(
      `${this.baseUrl}/delivery-boy-earnings/my/summary`,
      { params: httpParams }
    );
  }

  getEarningsHistory(params: Record<string, string | number>): Observable<{
    success: boolean;
    data: {
      items: any[];
      pagination: { page: number; limit: number; total: number; total_pages: number };
    };
  }> {
    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== '' && value !== null && value !== undefined) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<{
      success: boolean;
      data: {
        items: any[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      };
    }>(`${this.baseUrl}/delivery-boy-earnings/my/history`, { params: httpParams });
  }

  getPendingPayments(): Observable<{ success: boolean; count: number; payments: any[] }> {
    return this.http.get<{ success: boolean; count: number; payments: any[] }>(
      `${this.baseUrl}/delivery-boy-payments/my/pending`
    );
  }

  getPaymentHistory(): Observable<{ success: boolean; count: number; payments: any[] }> {
    return this.http.get<{ success: boolean; count: number; payments: any[] }>(
      `${this.baseUrl}/delivery-boy-payments/my/history`
    );
  }

  getNotifications(page = 1, limit = 20): Observable<ApiResponse<{
    items: DeliveryNotification[];
    pagination: { page: number; limit: number; total: number; total_pages: number };
  }>> {
    return this.http.get<ApiResponse<{
      items: DeliveryNotification[];
      pagination: { page: number; limit: number; total: number; total_pages: number };
    }>>(`${this.baseUrl}/delivery-boy/notifications`, {
      params: new HttpParams().set('page', page).set('limit', limit),
    });
  }
}
