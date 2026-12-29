import { Injectable, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, of, shareReplay, tap } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import { AuthService } from '../../../auth/services/auth.service';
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
  private readonly auth = inject(AuthService);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/addresses`;

  private readonly addressList = signal<CustomerAddress[]>([]);
  private readonly selectedAddressState = signal<CustomerAddress | null>(null);
  private readonly addressesLoadedState = signal(false);
  readonly addresses = this.addressList.asReadonly();
  readonly selectedAddress = this.selectedAddressState.asReadonly();
  readonly addressesLoaded = this.addressesLoadedState.asReadonly();

  private customerId: number | null = this.authenticatedCustomerId();
  private selectedAddressId: number | null = null;
  private selectionIsExplicit = false;
  private addressLoadVersion = 0;
  private addressRequest: {
    customerId: number | null;
    request: Observable<AddressApiResponse<CustomerAddress[]>>;
  } | null = null;

  constructor() {
    effect(() => {
      this.resetForCustomerChange(this.authenticatedCustomerId());
    });
  }

  getAddresses(): Observable<AddressApiResponse<CustomerAddress[]>> {
    this.syncCustomerContext();
    const customerId = this.customerId;
    if (this.addressRequest?.customerId === customerId) {
      return this.addressRequest.request;
    }

    const loadVersion = ++this.addressLoadVersion;

    let request: Observable<AddressApiResponse<CustomerAddress[]>>;
    request = this.http.get<AddressApiResponse<CustomerAddress[]>>(
      this.apiUrl
    ).pipe(
      tap((response) => {
        this.syncCustomerContext();
        if (
          this.customerId !== customerId ||
          this.addressLoadVersion !== loadVersion
        ) {
          return;
        }
        if (response.success && Array.isArray(response.data)) {
          this.syncAddresses(response.data);
          this.addressesLoadedState.set(true);
        }
      }),
      finalize(() => {
        if (this.addressRequest?.request === request) {
          this.addressRequest = null;
        }
      }),
      shareReplay({ bufferSize: 1, refCount: true })
    );
    this.addressRequest = { customerId, request };
    return request;
  }

  ensureAddressesLoaded(): Observable<AddressApiResponse<CustomerAddress[]>> {
    this.syncCustomerContext();
    if (this.addressesLoadedState()) {
      return of({
        success: true,
        message: 'Addresses loaded.',
        data: this.addressList(),
      });
    }

    return this.getAddresses();
  }

  selectAddress(addressId: number): boolean {
    this.syncCustomerContext();

    const address = this.addressList().find(
      (item) => item.id === addressId
    );
    if (!address || this.customerId === null) {
      return false;
    }

    this.selectedAddressId = address.id;
    this.selectionIsExplicit = true;
    this.selectedAddressState.set(address);
    return true;
  }

  invalidateSelectedAddress(addressId: number): void {
    this.syncCustomerContext();

    if (this.selectedAddressId !== addressId) {
      return;
    }

    this.addressList.update((addresses) =>
      addresses.filter((address) => address.id !== addressId)
    );
    this.selectedAddressId = null;
    this.selectionIsExplicit = true;
    this.selectedAddressState.set(null);
  }

  private authenticatedCustomerId(): number | null {
    const user = this.auth.user();
    return user?.role === 'customer' ? user.user_id : null;
  }

  private syncCustomerContext(): void {
    this.resetForCustomerChange(this.authenticatedCustomerId());
  }

  private resetForCustomerChange(customerId: number | null): void {
    if (this.customerId === customerId) {
      return;
    }

    this.customerId = customerId;
    this.addressList.set([]);
    this.selectedAddressState.set(null);
    this.addressesLoadedState.set(false);
    this.selectedAddressId = null;
    this.selectionIsExplicit = false;
    this.addressLoadVersion += 1;
    this.addressRequest = null;
  }

  private syncAddresses(addresses: CustomerAddress[]): void {
    this.addressList.set(addresses);

    if (this.selectionIsExplicit) {
      const selected = this.selectedAddressId === null
        ? null
        : addresses.find(
            (address) => address.id === this.selectedAddressId
          ) ?? null;

      if (!selected) {
        this.selectedAddressId = null;
      }
      this.selectedAddressState.set(selected);
      return;
    }

    const defaultAddress = addresses.find(
      (address) =>
        address.is_default === true ||
        Number(address.is_default) === 1
    ) ?? null;
    this.selectedAddressId = defaultAddress?.id ?? null;
    this.selectedAddressState.set(defaultAddress);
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
