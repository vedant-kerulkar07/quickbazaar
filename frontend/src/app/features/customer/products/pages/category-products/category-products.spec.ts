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
import { CategoryService } from '../../../home/services/category.service';
import { Product, ProductFilters, ProductResponse } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { CategoryProductsComponent } from './category-products';

describe('CategoryProductsComponent address-aware discovery', () => {
  let fixture: ComponentFixture<CategoryProductsComponent>;
  let component: CategoryProductsComponent;
  let routeParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let selectedAddress: ReturnType<typeof signal<CustomerAddress | null>>;
  let productService: { getProductsByCategory: ReturnType<typeof vi.fn> };
  let productRequests: Array<{ categoryId: number; filters: ProductFilters }>;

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

  const product = (id: number, shopId: number, name: string): Product => ({
    product_id: id,
    shop_id: shopId,
    shop_name: `Shop ${shopId}`,
    shop_slug: `shop-${shopId}`,
    category_id: 3,
    category_name: 'Pantry',
    product_name: name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    description: null,
    price: 10,
    discount_price: null,
    selling_price: 10,
    stock_quantity: 3,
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
      limit: 20,
      totalPages: products.length ? 1 : 0,
    },
  });

  beforeEach(async () => {
    routeParams = new BehaviorSubject(convertToParamMap({ slug: 'pantry' }));
    selectedAddress = signal<CustomerAddress | null>(address(11));
    productRequests = [];
    productService = {
      getProductsByCategory: vi.fn((categoryId: number, filters: ProductFilters) => {
        productRequests.push({ categoryId, filters });
        return of(response([product(1, 21, 'Closed shop rice'), product(2, 22, 'Paused shop tea')]));
      }),
    };

    const authUser = signal<AuthUser | null>({
      user_id: 7,
      full_name: 'Customer',
      email: 'customer@example.test',
      phone: '9876543210',
      role: 'customer',
    });

    await TestBed.configureTestingModule({
      imports: [CategoryProductsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParams.asObservable(),
            snapshot: { paramMap: routeParams.value },
          },
        },
        {
          provide: AuthService,
          useValue: { user: authUser.asReadonly() },
        },
        {
          provide: CustomerAddressService,
          useValue: {
            selectedAddress: selectedAddress.asReadonly(),
            ensureAddressesLoaded: () => of({
              success: true,
              message: 'Addresses loaded.',
              data: [address(11)],
            }),
            invalidateSelectedAddress: (id: number) => {
              if (selectedAddress()?.id === id) selectedAddress.set(null);
            },
          },
        },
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
            getCategoryBySlug: () => of({
              success: true,
              message: 'Category fetched.',
              data: {
                id: 3,
                category_name: 'Pantry',
                slug: 'pantry',
                description: null,
                image: null,
                created_at: '',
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

    fixture = TestBed.createComponent(CategoryProductsComponent);
    component = fixture.componentInstance;
  });

  it('sends the selected address and leaves closed or paused shop products visible', () => {
    fixture.detectChanges();

    expect(productRequests).toHaveLength(1);
    expect(productRequests[0]).toEqual({
      categoryId: 3,
      filters: expect.objectContaining({ addressId: 11, page: 1 }),
    });
    expect(component.products().map((item) => item.shop_id)).toEqual([21, 22]);
  });

  it('refreshes for a changed address and resets the page without losing filters', () => {
    fixture.detectChanges();
    component.activeSearch.set('rice');
    component.sortBy.set('price_high');
    component.currentPage.set(2);

    selectedAddress.set(address(12));
    fixture.detectChanges();

    expect(productRequests[1].filters).toMatchObject({
      addressId: 12,
      page: 1,
      search: 'rice',
      sort: 'price_high',
    });
  });

  it('cancels a stale address response', () => {
    const stale = new Subject<ProductResponse>();
    const current = new Subject<ProductResponse>();
    productService.getProductsByCategory
      .mockReturnValueOnce(stale)
      .mockReturnValueOnce(current);

    fixture.detectChanges();
    selectedAddress.set(address(12));
    fixture.detectChanges();

    stale.next(response([product(3, 30, 'Stale product')]));
    stale.complete();
    expect(component.products()).toEqual([]);

    current.next(response([product(4, 40, 'Current product')]));
    current.complete();
    expect(component.products().map((item) => item.product_name)).toEqual([
      'Current product',
    ]);
  });

  it('supports retry after an error and does not send an address when none is selected', () => {
    productService.getProductsByCategory
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({
        status: 503,
        error: { message: 'Temporary outage.' },
      })))
      .mockReturnValueOnce(of(response()));

    fixture.detectChanges();
    expect(component.errorMessage()).toBe('Temporary outage.');
    component.retryProducts();
    expect(productService.getProductsByCategory).toHaveBeenCalledTimes(2);

    selectedAddress.set(null);
    fixture.detectChanges();
    expect(productRequests[0].filters.addressId).toBeUndefined();
  });
});
