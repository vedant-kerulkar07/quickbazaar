import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import { CustomerShopsResponse } from '../models/customer-shop.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerShopService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/shops`;

  getShops(addressId?: number): Observable<CustomerShopsResponse> {
    let params = new HttpParams();
    if (addressId !== undefined) {
      params = params.set('addressId', addressId);
    }

    return this.http.get<CustomerShopsResponse>(this.apiUrl, { params });
  }
}
