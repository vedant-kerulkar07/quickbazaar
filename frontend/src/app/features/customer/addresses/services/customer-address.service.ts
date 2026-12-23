import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import {
  AddressApiResponse,
  CustomerAddress,
  CustomerAddressInput,
} from '../models/address.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerAddressService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/addresses`;

  getAddresses(): Observable<AddressApiResponse<CustomerAddress[]>> {
    return this.http.get<AddressApiResponse<CustomerAddress[]>>(
      this.apiUrl
    );
  }

  getAddress(
    addressId: number
  ): Observable<AddressApiResponse<CustomerAddress>> {
    return this.http.get<AddressApiResponse<CustomerAddress>>(
      `${this.apiUrl}/${addressId}`
    );
  }

  createAddress(
    address: CustomerAddressInput
  ): Observable<AddressApiResponse<CustomerAddress>> {
    return this.http.post<AddressApiResponse<CustomerAddress>>(
      this.apiUrl,
      address
    );
  }

  updateAddress(
    addressId: number,
    address: CustomerAddressInput
  ): Observable<AddressApiResponse<CustomerAddress>> {
    return this.http.put<AddressApiResponse<CustomerAddress>>(
      `${this.apiUrl}/${addressId}`,
      address
    );
  }

  deleteAddress(
    addressId: number
  ): Observable<AddressApiResponse<never>> {
    return this.http.delete<AddressApiResponse<never>>(
      `${this.apiUrl}/${addressId}`
    );
  }

  setDefaultAddress(
    addressId: number
  ): Observable<AddressApiResponse<CustomerAddress>> {
    return this.http.patch<AddressApiResponse<CustomerAddress>>(
      `${this.apiUrl}/${addressId}/default`,
      {}
    );
  }
}
