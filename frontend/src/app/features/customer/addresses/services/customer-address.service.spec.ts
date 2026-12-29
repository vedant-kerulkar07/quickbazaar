import { signal } from '@angular/core';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../../auth/services/auth.service';
import { AuthUser } from '../../../auth/models/auth.model';
import { CustomerAddress } from '../models/address.model';
import { API_CONFIG } from '../../../../core/config/api.config';
import { CustomerAddressService } from './customer-address.service';

describe('CustomerAddressService selected address', () => {
  let service: CustomerAddressService;
  let http: HttpTestingController;
  let authUser: ReturnType<typeof signal<AuthUser | null>>;

  const defaultAddress: CustomerAddress = {
    id: 11,
    customer_id: 7,
    full_name: 'Customer',
    phone: '9876543210',
    address_type: 'home',
    address_line: '11 Market Road',
    landmark: null,
    city: 'Pune',
    state: 'Maharashtra',
    postal_code: '411001',
    latitude: 18.52,
    longitude: 73.85,
    is_default: 1,
    created_at: '',
    updated_at: '',
  };

  const workAddress: CustomerAddress = {
    ...defaultAddress,
    id: 12,
    address_type: 'work',
    address_line: 'Office Park',
    is_default: false,
  };

  beforeEach(() => {
    authUser = signal<AuthUser | null>({
      user_id: 7,
      full_name: 'Customer',
      email: 'customer@example.test',
      phone: '9876543210',
      role: 'customer',
    });

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { user: authUser.asReadonly() },
        },
      ],
    });
    service = TestBed.inject(CustomerAddressService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const flushAddresses = (data: CustomerAddress[]) => {
    service.getAddresses().subscribe();
    http.expectOne(`${API_CONFIG.baseUrl}/addresses`).flush({
      success: true,
      message: 'Addresses loaded.',
      data,
    });
  };

  it('selects the saved default address when no selection exists', () => {
    flushAddresses([workAddress, defaultAddress]);

    expect(service.selectedAddress()?.id).toBe(defaultAddress.id);
  });

  it('preserves an explicit selection and refreshes its current address data', () => {
    flushAddresses([defaultAddress, workAddress]);
    expect(service.selectAddress(workAddress.id)).toBe(true);

    const updatedWorkAddress = {
      ...workAddress,
      address_line: 'Updated Office Park',
    };
    flushAddresses([defaultAddress, updatedWorkAddress]);

    expect(service.selectedAddress()).toEqual(updatedWorkAddress);
  });

  it('does not select an address that is absent from the owned address list', () => {
    flushAddresses([defaultAddress]);

    expect(service.selectAddress(999)).toBe(false);
    expect(service.selectedAddress()?.id).toBe(defaultAddress.id);
  });

  it('keeps an explicitly selected address cleared after deletion instead of choosing another', () => {
    flushAddresses([defaultAddress, workAddress]);
    service.selectAddress(workAddress.id);
    flushAddresses([defaultAddress]);

    expect(service.selectedAddress()).toBeNull();
    expect(service.addresses().map((address) => address.id)).toEqual([
      defaultAddress.id,
    ]);
  });

  it('resets selection for a different authenticated customer before loading their addresses', () => {
    flushAddresses([defaultAddress, workAddress]);
    service.selectAddress(workAddress.id);
    authUser.set({
      user_id: 8,
      full_name: 'Another Customer',
      email: 'another@example.test',
      phone: '9876543211',
      role: 'customer',
    });

    service.getAddresses().subscribe();
    http.expectOne(`${API_CONFIG.baseUrl}/addresses`).flush({
      success: true,
      message: 'Addresses loaded.',
      data: [{
        ...defaultAddress,
        id: 21,
        customer_id: 8,
        is_default: true,
      }],
    });

    expect(service.selectedAddress()?.id).toBe(21);
  });

  it('leaves selection empty when the customer has no saved addresses', () => {
    flushAddresses([]);

    expect(service.addresses()).toEqual([]);
    expect(service.selectedAddress()).toBeNull();
  });

  it('reuses loaded address state and deduplicates concurrent initial loads', () => {
    const first = service.ensureAddressesLoaded().subscribe();
    const second = service.ensureAddressesLoaded().subscribe();
    const request = http.expectOne(`${API_CONFIG.baseUrl}/addresses`);
    request.flush({
      success: true,
      message: 'Addresses loaded.',
      data: [defaultAddress],
    });
    first.unsubscribe();
    second.unsubscribe();

    expect(service.addressesLoaded()).toBe(true);
    service.ensureAddressesLoaded().subscribe((response) => {
      expect(response.data).toEqual([defaultAddress]);
    });
    http.expectNone(`${API_CONFIG.baseUrl}/addresses`);
  });
});
