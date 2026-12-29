import {
  Component,
  DestroyRef,
  OnInit,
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
import { ProductService } from '../../../products/services/product.service';
import { Product } from '../../../products/models/product.model';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { ProductGridComponent } from '../../../shared/components/product-grid/product-grid';
import { ToastService } from '../../../../../core/services/toast.service';

interface ProductShelfRequest {
  filters: { page: number; limit: number; sort: 'newest'; addressId?: number };
  requestId: number;
}

@Component({
  selector: 'app-product-shelf',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    ProductGridComponent,
  ],
  templateUrl: './product-shelf.html',
})
export class ProductShelfComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly addressService = inject(CustomerAddressService);
  private readonly productService = inject(ProductService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productRequests = new Subject<ProductShelfRequest>();

  readonly products = signal<Product[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  private addressContextReady = false;
  private lastAddressId = this.addressService.selectedAddress()?.id ?? null;
  private requestId = 0;
  private ignoreNextAddressChange = false;

  constructor() {
    this.productRequests
      .pipe(
        switchMap(({ filters, requestId }) => {
          this.isLoading.set(true);
          this.errorMessage.set('');

          return this.productService.getProducts(filters).pipe(
            tap((response) => {
              if (!this.isCurrentRequest(requestId)) {
                return;
              }
              if (response.success) {
                this.products.set(response.data);
              } else {
                this.products.set([]);
                this.errorMessage.set(
                  response.message || 'Unable to load products.'
                );
                this.toast.error(
                  response.message || 'Unable to load products.'
                );
              }
            }),
            catchError((error: HttpErrorResponse) => {
              if (!this.isCurrentRequest(requestId)) {
                return EMPTY;
              }
              this.products.set([]);
              this.errorMessage.set(this.productErrorMessage(error));
              this.toast.error(
                this.toast.fromHttpError(
                  error,
                  'Unable to load products. Please try again.'
                )
              );
              if (
                error.error?.message === 'Address not found.' &&
                filters.addressId
              ) {
                this.invalidateUnavailableAddress(filters.addressId);
              }
              return EMPTY;
            }),
            finalize(() => {
              if (this.isCurrentRequest(requestId)) {
                this.isLoading.set(false);
              }
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();

    effect(() => {
      const addressId = this.addressService.selectedAddress()?.id ?? null;
      if (addressId === this.lastAddressId) {
        return;
      }

      this.lastAddressId = addressId;
      if (this.ignoreNextAddressChange) {
        this.ignoreNextAddressChange = false;
        return;
      }

      if (this.addressContextReady) {
        this.loadProducts();
      }
    });
  }

  ngOnInit(): void {
    if (this.auth.user()?.role !== 'customer') {
      this.addressContextReady = true;
      this.loadProducts();
      return;
    }

    this.addressService
      .ensureAddressesLoaded()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.lastAddressId =
            this.addressService.selectedAddress()?.id ?? null;
          this.addressContextReady = true;
          this.loadProducts();
        },
        error: () => {
          this.addressContextReady = true;
          this.loadProducts();
        },
      });
  }

  loadProducts(): void {
    if (!this.addressContextReady) {
      return;
    }

    const filters: ProductShelfRequest['filters'] = {
      page: 1,
      limit: 8,
      sort: 'newest',
    };
    const addressId = this.addressService.selectedAddress()?.id;
    if (addressId !== undefined) {
      filters.addressId = addressId;
    }

    this.productRequests.next({
      filters,
      requestId: ++this.requestId,
    });
  }

  private isCurrentRequest(requestId: number): boolean {
    return requestId === this.requestId;
  }

  private productErrorMessage(error: HttpErrorResponse): string {
    const message = error.error?.message;
    if (
      message === 'A valid addressId is required.' ||
      message === 'An authenticated customer is required.'
    ) {
      return 'Select a saved delivery address to see products available for delivery.';
    }
    if (message === 'Address not found.') {
      return 'The selected delivery address is no longer available. Choose another address and retry.';
    }
    return message || 'Unable to load products. Please try again.';
  }

  private invalidateUnavailableAddress(addressId: number): void {
    if (this.addressService.selectedAddress()?.id !== addressId) {
      return;
    }
    this.ignoreNextAddressChange = true;
    this.addressService.invalidateSelectedAddress(addressId);
  }
}
