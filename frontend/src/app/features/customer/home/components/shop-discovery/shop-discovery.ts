import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  finalize,
  switchMap,
  tap,
} from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerShop } from '../../../shops/models/customer-shop.model';
import { CustomerShopService } from '../../../shops/services/customer-shop.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { QbVelocityTiltDirective } from '../../../../../shared/directives/qb-velocity-tilt.directive';

interface ShopListRequest {
  addressId: number | null;
  allowUnaddressed: boolean;
  requestId: number;
}

@Component({
  selector: 'app-shop-discovery',
  standalone: true,
  imports: [ErrorStateComponent, RouterLink, QbVelocityTiltDirective],
  templateUrl: './shop-discovery.html',
})
export class ShopDiscoveryComponent {
  private readonly auth = inject(AuthService);
  private readonly addressService = inject(CustomerAddressService);
  private readonly shopService = inject(CustomerShopService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly shopRequests = new Subject<ShopListRequest>();

  readonly addresses = this.addressService.addresses;
  readonly selectedAddress = this.addressService.selectedAddress;
  readonly shops = signal<CustomerShop[]>([]);
  readonly isLoadingAddresses = signal(false);
  readonly isLoadingShops = signal(false);
  readonly hasLoadedShops = signal(false);
  readonly addressError = signal('');
  readonly shopError = signal('');
  readonly addressUnavailable = signal(false);
  readonly coverageAwareResponse = signal(false);
  readonly isGuest = signal(false);
  readonly customerRequired = signal(false);
  readonly isCustomer = computed(
    () => this.auth.user()?.role === 'customer'
  );

  private requestId = 0;
  private identity = this.authIdentity();

  constructor() {
    this.shopRequests
      .pipe(
        switchMap((request) => this.fetchShops(request)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    effect(() => {
      const identity = this.authIdentity();
      if (identity === this.identity) {
        return;
      }

      this.identity = identity;
      const user = this.auth.user();
      if (user?.role === 'customer') {
        this.isGuest.set(false);
        this.customerRequired.set(false);
        this.loadAddresses();
      } else {
        this.isGuest.set(user === null);
        this.customerRequired.set(user !== null);
        this.addressError.set('');
        this.requestShops(null, user === null);
      }
    });
  }

  ngOnInit(): void {
    const user = this.auth.user();
    if (user?.role === 'customer') {
      this.loadAddresses();
      return;
    }

    this.isGuest.set(user === null);
    this.customerRequired.set(user !== null);
    if (user === null) {
      this.requestShops(null, true);
    }
  }

  loadAddresses(): void {
    if (this.auth.user()?.role !== 'customer') {
      return;
    }

    this.addressError.set('');
    this.addressUnavailable.set(false);
    this.isLoadingAddresses.set(true);
    this.requestShops(null);

    this.addressService
      .ensureAddressesLoaded()
      .pipe(
        finalize(() => this.isLoadingAddresses.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (response) => {
          if (!response.success || !response.data) {
            this.addressError.set(
              response.message || 'Unable to load saved addresses.'
            );
            return;
          }

          const selected = this.addressService.selectedAddress();
          if (selected) {
            this.requestShops(selected.id);
          }
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 401 || error.status === 403) {
            this.addressError.set(
              'Sign in with your customer account to use a saved delivery address.'
            );
            return;
          }

          this.addressError.set(
            error.error?.message ||
              'Unable to load saved addresses. Please try again.'
          );
        },
      });
  }

  changeAddress(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const addressId = Number(value);
    if (!value || !Number.isSafeInteger(addressId) || addressId < 1) {
      return;
    }

    if (!this.addressService.selectAddress(addressId)) {
      this.loadAddresses();
      this.addressError.set(
        'That saved address is no longer available. Reload your addresses and choose another.'
      );
      return;
    }

    this.addressUnavailable.set(false);
    this.shopError.set('');
    this.requestShops(addressId);
  }

  retryShopDiscovery(): void {
    const selected = this.addressService.selectedAddress();
    if (selected) {
      this.requestShops(selected.id);
    } else if (this.isGuest()) {
      this.requestShops(null, true);
    } else {
      this.loadAddresses();
    }
  }

  addressLabel(address: CustomerAddress): string {
    return `${address.address_type}: ${address.address_line}, ${address.city} ${address.postal_code}`;
  }

  isAcceptingOrders(shop: CustomerShop): boolean {
    return shop.accepting_orders === true ||
      Number(shop.accepting_orders) === 1;
  }

  private authIdentity(): string {
    const user = this.auth.user();
    return user ? `${user.role}:${user.user_id}` : 'guest';
  }

  private requestShops(
    addressId: number | null,
    allowUnaddressed = false
  ): void {
    this.shopRequests.next({
      addressId,
      allowUnaddressed,
      requestId: ++this.requestId,
    });
  }

  private fetchShops(request: ShopListRequest) {
    const { addressId, allowUnaddressed, requestId } = request;

    if (addressId === null && !allowUnaddressed) {
      this.shops.set([]);
      this.hasLoadedShops.set(false);
      this.shopError.set('');
      this.isLoadingShops.set(false);
      return EMPTY;
    }

    this.isLoadingShops.set(true);
    this.shopError.set('');

    return this.shopService.getShops(addressId ?? undefined).pipe(
      tap((response) => {
        if (!this.isCurrentRequest(request)) {
          return;
        }
        if (!response.success) {
          this.shops.set([]);
          this.shopError.set(
            response.message || 'Unable to load shops. Please try again.'
          );
          this.hasLoadedShops.set(false);
          return;
        }

        const shops = Array.isArray(response.data) ? response.data : [];
        this.shops.set(shops);
        this.hasLoadedShops.set(true);
        this.coverageAwareResponse.set(
          shops.length > 0 &&
          shops.every((shop) => shop.coverage_evaluated === true)
        );
      }),
      catchError((error: HttpErrorResponse) => {
        if (!this.isCurrentRequest(request)) {
          return EMPTY;
        }

        this.shops.set([]);
        this.hasLoadedShops.set(false);
        if (addressId !== null && error.status === 404) {
          this.addressService.invalidateSelectedAddress(addressId);
          this.addressUnavailable.set(true);
          this.shopError.set('');
        } else if (error.status === 401 || error.status === 403) {
          this.shopError.set(
            'Sign in with your customer account to check delivery coverage.'
          );
        } else {
          this.shopError.set(
            error.error?.message ||
              'Unable to load shops. Please try again.'
          );
        }
        return EMPTY;
      }),
      finalize(() => {
        if (requestId === this.requestId) {
          this.isLoadingShops.set(false);
        }
      })
    );
  }

  private isCurrentRequest(request: ShopListRequest): boolean {
    if (request.requestId !== this.requestId) {
      return false;
    }

    return request.addressId === null ||
      this.addressService.selectedAddress()?.id === request.addressId;
  }
}
