import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import {
  CustomerDeliveryLocationHistory,
  CustomerDeliveryTracking,
  DeliveryTrackingApiResponse,
} from '../models/delivery-tracking.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerDeliveryTrackingService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/customer/delivery-tracking`;

  getTracking(
    shopOrderId: number
  ): Observable<DeliveryTrackingApiResponse<CustomerDeliveryTracking>> {
    return this.http.get<
      DeliveryTrackingApiResponse<CustomerDeliveryTracking>
    >(`${this.apiUrl}/${shopOrderId}`);
  }

  getLocationHistory(
    shopOrderId: number
  ): Observable<DeliveryTrackingApiResponse<CustomerDeliveryLocationHistory>> {
    return this.http.get<
      DeliveryTrackingApiResponse<CustomerDeliveryLocationHistory>
    >(`${this.apiUrl}/${shopOrderId}/location-history`);
  }
}
