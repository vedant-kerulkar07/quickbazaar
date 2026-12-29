import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { API_CONFIG } from '../../../../core/config/api.config';
import { CustomerShopService } from './customer-shop.service';

describe('CustomerShopService', () => {
  let service: CustomerShopService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(CustomerShopService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests shops with the saved address ID and no client coordinates', () => {
    service.getShops(41).subscribe((response) => {
      expect(response.data[0].serviceable).toBe(true);
      expect(response.data[0].can_order_instantly).toBe(false);
    });

    const request = http.expectOne(
      `${API_CONFIG.baseUrl}/shops?addressId=41`
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('latitude')).toBe(false);
    expect(request.request.params.has('longitude')).toBe(false);
    request.flush({
      success: true,
      message: 'Shops fetched.',
      data: [{
        shop_id: 4,
        shop_name: 'Local Shop',
        slug: 'local-shop',
        description: null,
        phone: null,
        email: null,
        address_line: null,
        city: 'Pune',
        state: 'Maharashtra',
        postal_code: '411001',
        latitude: null,
        longitude: null,
        shop_image: null,
        availability_mode: 'force_open',
        accepting_orders: true,
        temporary_closed_until: null,
        temporary_close_reason: null,
        preparation_time: 20,
        timezone: 'Asia/Kolkata',
        created_at: '',
        active: true,
        serviceable: true,
        open: true,
        can_order_instantly: false,
        distance_meters: 1200,
      }],
    });
  });

  it('can preserve the legacy unfiltered listing request without an address', () => {
    service.getShops().subscribe();
    const request = http.expectOne(`${API_CONFIG.baseUrl}/shops`);

    expect(request.request.params.keys()).toEqual([]);
    request.flush({
      success: true,
      message: 'Shops fetched.',
      data: [],
    });
  });
});
