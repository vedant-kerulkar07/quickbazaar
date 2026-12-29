import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { API_CONFIG } from '../../../../core/config/api.config';
import { ProductService } from './product.service';

describe('ProductService address-aware discovery', () => {
  let service: ProductService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the selected saved address ID for product listing', () => {
    service.getProducts({
      addressId: 23,
      page: 2,
      limit: 12,
    }).subscribe();

    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${API_CONFIG.baseUrl}/products` &&
        candidate.params.get('addressId') === '23'
    );
    expect(request.request.params.get('latitude')).toBeNull();
    expect(request.request.params.get('longitude')).toBeNull();
    request.flush({
      success: true,
      message: 'Products fetched.',
      data: [],
      pagination: {
        total: 0,
        page: 2,
        limit: 12,
        totalPages: 0,
      },
    });
  });

  it('sends the selected address for category product listing', () => {
    service.getProductsByCategory(9, { addressId: 23 }).subscribe();

    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${API_CONFIG.baseUrl}/categories/9/products` &&
        candidate.params.get('addressId') === '23'
    );
    request.flush({
      success: true,
      message: 'Products fetched.',
      data: [],
      pagination: {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      },
    });
  });

  it('sends the selected address for product details', () => {
    service.getProductById(42, 23).subscribe();

    const request = http.expectOne(
      (candidate) =>
        candidate.url === `${API_CONFIG.baseUrl}/products/42` &&
        candidate.params.get('addressId') === '23'
    );
    request.flush({
      success: true,
      message: 'Product fetched.',
      data: {
        product_id: 42,
        product_image: null,
        images: [],
      },
    });
  });

  it('omits address parameters when no saved address is selected', () => {
    service.getProducts().subscribe();
    const request = http.expectOne(`${API_CONFIG.baseUrl}/products?page=1&limit=10`);
    expect(request.request.params.has('addressId')).toBe(false);
    request.flush({
      success: true,
      message: 'Products fetched.',
      data: [],
      pagination: {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      },
    });
  });
});
