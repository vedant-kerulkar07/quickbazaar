import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { AuthUser } from '../../../../auth/models/auth.model';
import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { CustomerShop } from '../../../shops/models/customer-shop.model';
import { CustomerShopService } from '../../../shops/services/customer-shop.service';
import { CategoryService } from '../../../home/services/category.service';
import { Product, ProductFilters, ProductResponse } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { ProductSearchComponent } from './product-search';

describe('ProductSearchComponent address-aware discovery', () => {
  let fixture: ComponentFixture<ProductSearchComponent>;
  let component: ProductSearchComponent;
  let routeQuery: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let selectedAddress: ReturnType<typeof signal<CustomerAddress | null>>;
  let savedAddresses: ReturnType<typeof signal<CustomerAddress[]>>;
  let productService: { getProducts: ReturnType<typeof vi.fn> };
  let shopService: { getShops: ReturnType<typeof vi.fn> };
  let productRequests: ProductFilters[];

  const address = (id: number): CustomerAddress => ({
    id,
    customer_id: 7,
    full_name: 'Customer',
    phone: '9876543210',
    address_type: 'home',
    address_line: 'Market Road',
    landmark: null,
    city: 'Pune',
    state: 'Maharashtra',
    postal_code: '411001',
    latitude: 18.52,
    longitude: 73.85,
    is_default: id === 11,
    created_at: '',
    updated_at: '',
  });

  const product = (id: number, name: string): Product => ({
    product_id: id,
    shop_id: 4,
    shop_name: 'Local shop',
    shop_slug: 'local-shop',
    category_id: 2,
    category_name: 'Pantry',
    product_name: name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    description: null,
    price: 10,
    discount_price: null,
    selling_price: 10,
    stock_quantity: 4,
    unit: 'pack',
    product_image: null,
    created_at: '',
  });

  const response = (products: Product[] = []): ProductResponse => ({
    success: true,
    message: 'Products fetched.',
    data: products,
    pagination: {
      total: products.length,
      page: 1,
      limit: 12,
      totalPages: products.length ? 1 : 0,
    },
  });

  const shop = (): CustomerShop => ({
    shop_id: 4,
    shop_name: 'Local shop',
    slug: 'local-shop',
    description: 'Everyday essentials',
    phone: null,
    email: null,
    address_line: 'Market Road',
    city: 'Pune',
    state: 'Maharashtra',
    postal_code: '411001',
    latitude: 18.52,
    longitude: 73.85,
    shop_image: null,
    availability_mode: 'auto',
    accepting_orders: true,
    temporary_closed_until: null,
    temporary_close_reason: null,
    preparation_time: 20,
    timezone: 'Asia/Kolkata',
    created_at: '',
    active: true,
    serviceable: true,
    open: true,
    can_order_instantly: true,
    distance_meters: 800,
  });

  beforeEach(async () => {
    routeQuery = new BehaviorSubject(
      convertToParamMap({ q: 'tea', categoryId: '2' })
    );
    selectedAddress = signal<CustomerAddress | null>(address(11));
    savedAddresses = signal<CustomerAddress[]>([address(11)]);
    productRequests = [];
    productService = {
      getProducts: vi.fn((filters: ProductFilters) => {
        productRequests.push(filters);
        return of(response([product(1, 'Tea')]));
      }),
    };
    shopService = {
      getShops: vi.fn(() => of({
        success: true,
        message: 'Shops fetched.',
        data: [shop()],
      })),
    };

    const authUser = signal<AuthUser | null>({
      user_id: 7,
      full_name: 'Customer',
      email: 'customer@example.test',
      phone: '9876543210',
      role: 'customer',
    });

    await TestBed.configureTestingModule({
      imports: [ProductSearchComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: routeQuery.asObservable() },
        },
        {
          provide: AuthService,
          useValue: { user: authUser.asReadonly() },
        },
        {
          provide: CustomerAddressService,
          useValue: {
            addresses: savedAddresses.asReadonly(),
            selectedAddress: selectedAddress.asReadonly(),
            ensureAddressesLoaded: vi.fn(() => of({
              success: true,
              message: 'Addresses loaded.',
              data: savedAddresses(),
            })),
            selectAddress: vi.fn((id: number) => {
              const found = savedAddresses().find((item) => item.id === id);
              if (!found) return false;
              selectedAddress.set(found);
              return true;
            }),
            getAddresses: vi.fn(() => of({
              success: true,
              message: 'Addresses loaded.',
              data: savedAddresses(),
            })),
            invalidateSelectedAddress: (id: number) => {
              if (selectedAddress()?.id === id) selectedAddress.set(null);
            },
          },
        },
        { provide: CustomerShopService, useValue: shopService },
        {
          provide: CategoryService,
          useValue: {
            getCategories: () => of({
              success: true,
              message: 'Categories fetched.',
              data: [],
              pagination: {
                total: 0,
                page: 1,
                limit: 50,
                totalPages: 0,
              },
            }),
          },
        },
        { provide: ProductService, useValue: productService },
        {
          provide: ToastService,
          useValue: {
            error: vi.fn(),
            fromHttpError: () => 'Unable to load products.',
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductSearchComponent);
    component = fixture.componentInstance;
  });

  it('sends the selected address while preserving search and category filters', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nearby Shops');
    expect(productRequests).toHaveLength(1);
    expect(productRequests[0]).toMatchObject({
      addressId: 11,
      search: 'tea',
      categoryId: 2,
      page: 1,
    });
  });

  it('renders the selected address and shop discovery before search filters', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Delivering to home: Market Road, Pune 411001'
    );
    expect(fixture.nativeElement.querySelector(
      'a[routerLink="/customer/addresses"]'
    )).not.toBeNull();
    const shopSection = fixture.nativeElement.querySelector(
      'app-shop-discovery'
    );
    const filters = fixture.nativeElement.querySelector(
      '[aria-label="Search and filter products"]'
    );
    expect(shopSection.compareDocumentPosition(filters) &
      Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reloads and resets pagination after an address change', () => {
    fixture.detectChanges();
    component.currentPage.set(3);

    selectedAddress.set(address(12));
    fixture.detectChanges();

    expect(productRequests).toHaveLength(2);
    expect(productRequests[1]).toMatchObject({
      addressId: 12,
      search: 'tea',
      categoryId: 2,
      page: 1,
    });
  });

  it('does not let a stale response for the previous address replace current results', () => {
    const stale = new Subject<ProductResponse>();
    const current = new Subject<ProductResponse>();
    productService.getProducts
      .mockReturnValueOnce(stale)
      .mockReturnValueOnce(current);

    fixture.detectChanges();
    selectedAddress.set(address(12));
    fixture.detectChanges();

    stale.next(response([product(2, 'Stale product')]));
    stale.complete();
    expect(component.products()).toEqual([]);

    current.next(response([product(3, 'Current product')]));
    current.complete();
    expect(component.products().map((item) => item.product_name)).toEqual([
      'Current product',
    ]);
  });

  it('keeps the legacy request shape when there is no selected address', () => {
    selectedAddress.set(null);
    fixture.detectChanges();

    expect(productRequests[0].addressId).toBeUndefined();
  });

  it('shows an error and allows retry after a failed request', () => {
    productService.getProducts
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({
        status: 503,
        error: { message: 'Temporary outage.' },
      })))
      .mockReturnValueOnce(of(response()));

    fixture.detectChanges();
    expect(component.errorMessage()).toBe('Temporary outage.');

    component.loadProducts();
    expect(component.errorMessage()).toBe('');
    expect(component.products()).toEqual([]);
  });

  it('keeps sorting and pagination requests compatible with search and category filters', () => {
    fixture.detectChanges();
    component.updateSort({
      target: { value: 'price_low' },
    } as unknown as Event);

    component.pagination.set({
      total: 36,
      page: 1,
      limit: 12,
      totalPages: 3,
    });
    component.nextPage();

    expect(productRequests[productRequests.length - 1]).toMatchObject({
      search: 'tea',
      categoryId: 2,
      sort: 'price_low',
      page: 2,
    });
  });
});
