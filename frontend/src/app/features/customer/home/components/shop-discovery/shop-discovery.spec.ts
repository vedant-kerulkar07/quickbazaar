import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { AuthUser } from '../../../../auth/models/auth.model';
import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { CustomerShop } from '../../../shops/models/customer-shop.model';
import { CustomerShopService } from '../../../shops/services/customer-shop.service';
import { ShopDiscoveryComponent } from './shop-discovery';

describe('ShopDiscoveryComponent', () => {
  let fixture: ComponentFixture<ShopDiscoveryComponent>;
  let component: ShopDiscoveryComponent;
  let addressList: ReturnType<typeof signal<CustomerAddress[]>>;
  let selectedAddress: ReturnType<typeof signal<CustomerAddress | null>>;
  let authUser: ReturnType<typeof signal<AuthUser | null>>;
  let addressService: {
    addresses: ReturnType<typeof addressList.asReadonly>;
    selectedAddress: ReturnType<typeof selectedAddress.asReadonly>;
    getAddresses: ReturnType<typeof vi.fn>;
    ensureAddressesLoaded: ReturnType<typeof vi.fn>;
    selectAddress: ReturnType<typeof vi.fn>;
    invalidateSelectedAddress: ReturnType<typeof vi.fn>;
  };
  let shopService: {
    getShops: ReturnType<typeof vi.fn>;
  };

  const firstAddress: CustomerAddress = {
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
    is_default: true,
    created_at: '',
    updated_at: '',
  };
  const secondAddress: CustomerAddress = {
    ...firstAddress,
    id: 12,
    address_line: 'Office Park',
    is_default: false,
  };

  const response = (data: CustomerShop[]) => ({
    success: true,
    message: 'Shops fetched.',
    data,
  });

  const shop = (
    shopId: number,
    overrides: Partial<CustomerShop> = {}
  ): CustomerShop => ({
    shop_id: shopId,
    shop_name: `Shop ${shopId}`,
    slug: `shop-${shopId}`,
    description: null,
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
    coverage_evaluated: true,
    serviceable: true,
    open: true,
    can_order_instantly: true,
    distance_meters: 800,
    ...overrides,
  });

  beforeEach(async () => {
    addressList = signal<CustomerAddress[]>([]);
    selectedAddress = signal<CustomerAddress | null>(null);
    authUser = signal<AuthUser | null>({
      user_id: 7,
      full_name: 'Customer',
      email: 'customer@example.test',
      phone: '9876543210',
      role: 'customer',
    });

    const loadAddresses = () => {
      const addresses = [firstAddress, secondAddress];
      addressList.set(addresses);
      const current = selectedAddress();
      const defaultAddress = addresses.find(
        (address) =>
          address.is_default === true ||
          Number(address.is_default) === 1
      ) ?? null;
      if (!current) {
        selectedAddress.set(defaultAddress);
      }
      return of({
        success: true,
        message: 'Addresses loaded.',
        data: addresses,
      });
    };

    addressService = {
      addresses: addressList.asReadonly(),
      selectedAddress: selectedAddress.asReadonly(),
      getAddresses: vi.fn(loadAddresses),
      ensureAddressesLoaded: vi.fn(loadAddresses),
      selectAddress: vi.fn((addressId: number) => {
        const address = addressList().find(
          (item) => item.id === addressId
        );
        if (!address) {
          return false;
        }
        selectedAddress.set(address);
        return true;
      }),
      invalidateSelectedAddress: vi.fn((addressId: number) => {
        if (selectedAddress()?.id === addressId) {
          selectedAddress.set(null);
          addressList.update((addresses) =>
            addresses.filter((address) => address.id !== addressId)
          );
        }
      }),
    };

    shopService = {
      getShops: vi.fn(() => of(response([shop(1)]))),
    };

    await TestBed.configureTestingModule({
      imports: [ShopDiscoveryComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { user: authUser.asReadonly() },
        },
        {
          provide: CustomerAddressService,
          useValue: addressService,
        },
        {
          provide: CustomerShopService,
          useValue: shopService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ShopDiscoveryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads shops with the default address and reloads when the address changes', () => {
    expect(shopService.getShops).toHaveBeenNthCalledWith(1, firstAddress.id);

    const select = fixture.nativeElement.querySelector(
      '#shop-discovery-address'
    ) as HTMLSelectElement;
    select.value = String(secondAddress.id);
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(addressService.selectAddress).toHaveBeenCalledWith(
      secondAddress.id
    );
    expect(shopService.getShops).toHaveBeenNthCalledWith(
      2,
      secondAddress.id
    );
    expect(selectedAddress()?.id).toBe(secondAddress.id);
  });

  it('keeps closed and non-accepting shops visible and explains instant-order unavailability', () => {
    shopService.getShops.mockReturnValue(of(response([
      shop(1, {
        shop_name: 'Closed shop',
        open: false,
        accepting_orders: true,
        can_order_instantly: false,
      }),
      shop(2, {
        shop_name: 'Paused shop',
        open: true,
        accepting_orders: false,
        can_order_instantly: false,
      }),
    ])));
    component.retryShopDiscovery();
    fixture.detectChanges();

    const articles = fixture.nativeElement.querySelectorAll('article');
    expect(articles).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('Closed now');
    expect(fixture.nativeElement.textContent).toContain(
      'Not accepting orders'
    );
    expect(fixture.nativeElement.textContent).toContain(
      'This shop cannot accept an instant order right now.'
    );
    expect(fixture.nativeElement.textContent).not.toContain('Inactive');
  });

  it('does not infer delivery coverage from accepting orders', () => {
    shopService.getShops.mockReturnValue(of(response([
      shop(1, {
        accepting_orders: true,
        serviceable: false,
      }),
    ])));

    component.retryShopDiscovery();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Does not serve this address'
    );
    expect(fixture.nativeElement.textContent).toContain('Accepting orders');
    expect(fixture.nativeElement.textContent).not.toContain(
      'Serves this address'
    );
  });

  it('shows opening status as unavailable when the backend has no schedule result', () => {
    shopService.getShops.mockReturnValue(of(response([
      shop(1, { open: null }),
    ])));

    component.retryShopDiscovery();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Opening status unavailable'
    );
    expect(fixture.nativeElement.textContent).not.toContain('Closed now');
  });

  it('shows the selected address, address actions, and only explicit coverage statuses', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Delivering to home: 11 Market Road, Pune 411001'
    );
    expect(fixture.nativeElement.querySelector(
      'a[routerLink="/customer/addresses"]'
    )).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Serves this address');
    expect(fixture.nativeElement.textContent).not.toContain(
      'have not been confirmed to serve the selected address'
    );
  });

  it('does not show address coverage claims when browsing without a selected address', () => {
    authUser.set(null);
    selectedAddress.set(null);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain(
      'Serves this address'
    );
    expect(fixture.nativeElement.textContent).not.toContain(
      'Does not serve this address'
    );
  });

  it('does not let an older address response overwrite the latest address result', () => {
    const firstResponse = new Subject<ReturnType<typeof response>>();
    const secondResponse = new Subject<ReturnType<typeof response>>();
    shopService.getShops
      .mockReturnValueOnce(firstResponse)
      .mockReturnValueOnce(secondResponse);

    component.retryShopDiscovery();
    component.changeAddress({
      target: { value: String(secondAddress.id) },
    } as unknown as Event);

    firstResponse.next(response([shop(101, { shop_name: 'Stale shop' })]));
    firstResponse.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Stale shop');

    secondResponse.next(response([shop(202, { shop_name: 'Latest shop' })]));
    secondResponse.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Latest shop');
    expect(fixture.nativeElement.textContent).not.toContain('Stale shop');
  });

  it('prompts customers with no saved addresses and does not request shops', () => {
    addressList.set([]);
    selectedAddress.set(null);
    shopService.getShops.mockClear();
    addressService.ensureAddressesLoaded.mockReturnValue(of({
      success: true,
      message: 'No addresses.',
      data: [],
    }));

    component.loadAddresses();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Add a delivery address'
    );
    expect(shopService.getShops).not.toHaveBeenCalled();
  });

  it('shows loading, supports retry after an error, and renders an empty result', () => {
    const pending = new Subject<ReturnType<typeof response>>();
    shopService.getShops
      .mockReturnValueOnce(throwError(() => new Error('Temporary error')))
      .mockReturnValueOnce(pending);

    component.retryShopDiscovery();
    fixture.detectChanges();
    expect(component.shopError()).toContain('Unable to load shops');

    component.retryShopDiscovery();
    fixture.detectChanges();
    expect(component.isLoadingShops()).toBe(true);
    expect(fixture.nativeElement.querySelector(
      '[aria-label="Loading nearby shops"]'
    )).not.toBeNull();

    pending.next(response([]));
    pending.complete();
    fixture.detectChanges();
    expect(component.isLoadingShops()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'No shops were returned for the selected address.'
    );
  });

  it('does not claim address filtering when the backend returns the legacy shop shape', () => {
    shopService.getShops.mockReturnValue(of(response([
      shop(1, {
        coverage_evaluated: undefined,
        serviceable: undefined,
        open: undefined,
        can_order_instantly: undefined,
      }),
    ])));

    component.retryShopDiscovery();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Explore nearby shops and discover products available in your area.'
    );
    expect(fixture.nativeElement.textContent).not.toContain(
      'Serves this address'
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Opening status unavailable'
    );
  });

  it('clears a selected address that the backend says is no longer available without falling back', () => {
    shopService.getShops.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 }))
    );

    component.retryShopDiscovery();
    fixture.detectChanges();

    expect(addressService.invalidateSelectedAddress).toHaveBeenCalledWith(
      firstAddress.id
    );
    expect(selectedAddress()).toBeNull();
    expect(shopService.getShops).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain(
      'we have not switched addresses automatically'
    );
  });
});
