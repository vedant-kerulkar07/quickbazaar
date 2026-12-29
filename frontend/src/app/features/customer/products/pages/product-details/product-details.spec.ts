import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { AuthUser } from '../../../../auth/models/auth.model';
import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';
import { ProductDetailsResponse } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { ProductDetailsComponent } from './product-details';

describe('ProductDetailsComponent', () => {
  let component: ProductDetailsComponent;
  let fixture: ComponentFixture<ProductDetailsComponent>;
  let routeParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let authUser: ReturnType<typeof signal<AuthUser | null>>;
  let selectedAddress: ReturnType<typeof signal<CustomerAddress | null>>;
  let requestedProductIds: number[];
  let requestedAddressIds: Array<number | undefined>;
  let addedProducts: Array<{ productId: number; quantity: number }>;

  const productResponse: ProductDetailsResponse = {
    success: true,
    message: 'Product details fetched',
    data: {
      product_id: 42,
      shop_id: 5,
      shop_name: 'Neighbourhood Market',
      shop_slug: 'neighbourhood-market',
      category_id: 3,
      category_name: 'Pantry',
      product_name: 'Everyday Rice',
      slug: 'everyday-rice',
      description: 'Rice for everyday meals.',
      price: 100,
      discount_price: 90,
      selling_price: 90,
      stock_quantity: 8,
      unit: '1 kg',
      product_image: '/uploads/rice.jpg',
      created_at: '2026-01-01T00:00:00.000Z',
      city: 'Pune',
      state: 'Maharashtra',
      images: [
        {
          id: 1,
          image_url: '/uploads/rice-primary.jpg',
          is_primary: true,
          sort_order: 0,
        },
        {
          id: 2,
          image_url: '/uploads/rice-secondary.jpg',
          is_primary: false,
          sort_order: 1,
        },
      ],
    },
  };

  beforeEach(async () => {
    routeParams = new BehaviorSubject(convertToParamMap({ id: '42' }));
    authUser = signal<AuthUser | null>(null);
    selectedAddress = signal<CustomerAddress | null>(null);
    requestedProductIds = [];
    requestedAddressIds = [];
    addedProducts = [];

    await TestBed.configureTestingModule({
      imports: [ProductDetailsComponent],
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
          provide: ProductService,
          useValue: {
            getProductById: (
              productId: number,
              addressId?: number
            ) => {
              requestedProductIds.push(productId);
              requestedAddressIds.push(addressId);
              return of(productResponse);
            },
          },
        },
        {
          provide: CustomerAddressService,
          useValue: {
            selectedAddress: selectedAddress.asReadonly(),
            ensureAddressesLoaded: () => of({
              success: true,
              message: 'Addresses loaded.',
              data: selectedAddress() ? [selectedAddress()!] : [],
            }),
            invalidateSelectedAddress: (id: number) => {
              if (selectedAddress()?.id === id) selectedAddress.set(null);
            },
          },
        },
        {
          provide: AuthService,
          useValue: {
            user: authUser.asReadonly(),
            getCurrentUser: () => authUser(),
          },
        },
        {
          provide: CustomerCartService,
          useValue: {
            addProduct: (productId: number, quantity: number) => {
              addedProducts.push({ productId, quantity });
              return of({ success: true, message: 'Added to cart' });
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProductDetailsComponent);
    component = fixture.componentInstance;
  });

  it('loads the route product and selects its primary image', async () => {
    fixture.detectChanges();
    await fixture.whenStable();

    expect(requestedProductIds).toEqual([42]);
    expect(component.product()?.product_name).toBe('Everyday Rice');
    expect(component.selectedImage()).toBe('/uploads/rice-primary.jpg');
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent)
      .toContain('Everyday Rice');
  });

  it('rejects invalid route IDs without requesting a product', async () => {
    routeParams.next(convertToParamMap({ id: 'not-a-number' }));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(requestedProductIds).toEqual([]);
    expect(component.errorMessage()).toBe('Invalid product.');
  });

  it('requests details using the authenticated customer’s selected address', async () => {
    authUser.set({
      user_id: 7,
      full_name: 'Test Customer',
      email: 'customer@example.test',
      phone: '1234567890',
      role: 'customer',
    });
    selectedAddress.set({
      id: 23,
      customer_id: 7,
      full_name: 'Test Customer',
      phone: '1234567890',
      address_type: 'home',
      address_line: 'Market Road',
      landmark: null,
      city: 'Pune',
      state: 'Maharashtra',
      postal_code: '411001',
      latitude: 18.52,
      longitude: 73.85,
      is_default: true,
      created_at: '',
      updated_at: '',
    });

    fixture.detectChanges();
    await fixture.whenStable();

    expect(requestedProductIds).toEqual([42]);
    expect(requestedAddressIds).toEqual([23]);
  });

  it('reloads product details when the selected address changes', () => {
    authUser.set({
      user_id: 7,
      full_name: 'Test Customer',
      email: 'customer@example.test',
      phone: '1234567890',
      role: 'customer',
    });
    selectedAddress.set({
      id: 11,
      customer_id: 7,
      full_name: 'Test Customer',
      phone: '1234567890',
      address_type: 'home',
      address_line: 'Market Road',
      landmark: null,
      city: 'Pune',
      state: 'Maharashtra',
      postal_code: '411001',
      latitude: 18.52,
      longitude: 73.85,
      is_default: true,
      created_at: '',
      updated_at: '',
    });

    fixture.detectChanges();
    selectedAddress.set({
      ...selectedAddress()!,
      id: 12,
      address_type: 'work',
      is_default: false,
    });
    fixture.detectChanges();

    expect(requestedAddressIds).toEqual([11, 12]);
  });

  it('adds the selected quantity to the cart for an authenticated customer', async () => {
    authUser.set({
      user_id: 7,
      full_name: 'Test Customer',
      email: 'customer@example.test',
      phone: '1234567890',
      role: 'customer',
    });
    fixture.detectChanges();
    await fixture.whenStable();

    component.setQuantity(3);
    component.addToCart();
    await fixture.whenStable();

    expect(addedProducts).toEqual([{ productId: 42, quantity: 3 }]);
    expect(component.cartSuccess()).toBe('Added to cart');
  });
});
