import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';

import { AuthUser } from '../../../../auth/models/auth.model';
import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import {
  Product,
  ProductFilters,
  ProductResponse,
} from '../../../products/models/product.model';
import { ProductService } from '../../../products/services/product.service';
import { ToastService } from '../../../../../core/services/toast.service';
import { ProductShelfComponent } from './product-shelf';

describe('ProductShelfComponent address-aware discovery', () => {
  let fixture: ComponentFixture<ProductShelfComponent>;
  let component: ProductShelfComponent;
  let selectedAddress: ReturnType<typeof signal<CustomerAddress | null>>;
  let productService: { getProducts: ReturnType<typeof vi.fn> };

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
      limit: 8,
      totalPages: products.length ? 1 : 0,
    },
  });

  beforeEach(async () => {
    selectedAddress = signal<CustomerAddress | null>(address(11));
    productService = {
      getProducts: vi.fn((filters: ProductFilters) => {
        void filters;
        return of(response([
          product(1, 21, 'Closed shop product'),
          product(2, 22, 'Non-accepting shop product'),
        ]));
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
      imports: [ProductShelfComponent],
      providers: [
        provideRouter([]),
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

    fixture = TestBed.createComponent(ProductShelfComponent);
    component = fixture.componentInstance;
  });

  it('uses the selected address and keeps returned products visible', () => {
    fixture.detectChanges();

    expect(productService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ addressId: 11, limit: 8 })
    );
    expect(component.products().map((item) => item.shop_id)).toEqual([21, 22]);
  });

  it('reloads the shelf when the selected address changes', () => {
    fixture.detectChanges();
    selectedAddress.set(address(12));
    fixture.detectChanges();

    expect(productService.getProducts).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ addressId: 12 })
    );
  });

  it('cancels a stale home-shelf response', () => {
    const stale = new Subject<ProductResponse>();
    const current = new Subject<ProductResponse>();
    productService.getProducts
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

  it('omits the address parameter when no address is selected', () => {
    selectedAddress.set(null);
    fixture.detectChanges();
    expect(productService.getProducts.mock.calls[0][0].addressId).toBeUndefined();
  });
});
