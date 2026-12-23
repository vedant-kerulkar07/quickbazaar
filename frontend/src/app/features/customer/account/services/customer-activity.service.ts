import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import {
  NotificationsResponse,
  RefundDetailsResponse,
  RefundHistoryResponse,
} from '../models/customer-activity.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerActivityService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/customer`;

  getRefundHistory(
    page: number,
    limit: number
  ): Observable<RefundHistoryResponse> {
    return this.http.get<RefundHistoryResponse>(
      `${this.apiUrl}/refunds`,
      { params: this.paginationParams(page, limit) }
    );
  }

  getRefundDetails(refundId: number): Observable<RefundDetailsResponse> {
    return this.http.get<RefundDetailsResponse>(
      `${this.apiUrl}/refunds/${refundId}`
    );
  }

  getNotifications(
    page: number,
    limit: number
  ): Observable<NotificationsResponse> {
    return this.http.get<NotificationsResponse>(
      `${this.apiUrl}/notifications`,
      { params: this.paginationParams(page, limit) }
    );
  }

  private paginationParams(page: number, limit: number): HttpParams {
    return new HttpParams()
      .set('page', page)
      .set('limit', limit);
  }
}
