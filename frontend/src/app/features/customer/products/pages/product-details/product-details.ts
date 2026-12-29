import { CurrencyPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  OnInit,
  effect,
  inject,
  signal,
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';
import {
  ActivatedRoute,
  Router,
  RouterLink,
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  finalize,
  switchMap,
  tap,
} from 'rxjs';

import { ProductService } from
  '../../services/product.service';

import {
  ProductDetails,
} from '../../models/product.model';
import { AuthService } from
  '../../../../auth/services/auth.service';
import { CustomerAddressService } from
  '../../../addresses/services/customer-address.service';
import { CustomerCartService } from
  '../../../cart/services/customer-cart.service';
import { ErrorStateComponent } from
  '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from
  '../../../shared/components/loading-state/loading-state';
import { QuantityStepperComponent } from
  '../../../shared/components/quantity-stepper/quantity-stepper';
import { ToastService } from
  '../../../../../core/services/toast.service';

interface ProductDetailsRequest {
  productId: number;
  addressId?: number;
  requestId: number;
}

@Component({
  selector: 'app-product-details',
  standalone: true,
  imports: [
    CurrencyPipe,
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    QuantityStepperComponent,
  ],
  templateUrl: './product-details.html',
  styleUrl: './product-details.css',
})
export class ProductDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly productService = inject(ProductService);
  private readonly addressService = inject(CustomerAddressService);
  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CustomerCartService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productRequests = new Subject<ProductDetailsRequest>();

  readonly user = this.authService.user;
  readonly product = signal<ProductDetails | null>(null);
  readonly selectedImage = signal('');
  readonly quantity = signal(1);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly isAdding = signal(false);
  readonly cartSuccess = signal('');
  readonly cartError = signal('');

  private addressContextReady = false;
  private lastAddressId = this.addressService.selectedAddress()?.id ?? null;
  private currentProductId: number | null = null;
  private requestId = 0;
  private ignoreNextAddressChange = false;

  constructor() {
    this.productRequests
      .pipe(
        switchMap(({ productId, addressId, requestId }) => {
          this.isLoading.set(true);
          this.errorMessage.set('');
          this.cartSuccess.set('');
          this.cartError.set('');
          this.product.set(null);
          this.selectedImage.set('');
          this.quantity.set(1);

          return this.productService
            .getProductById(productId, addressId)
            .pipe(
              tap((response) => {
                if (!this.isCurrentRequest(requestId)) {
                  return;
                }
                if (response.success && response.data) {
                  const product = response.data;
                  this.product.set(product);

                  const primaryImage = product.images?.find(
                    (image) => Boolean(image.is_primary)
                  );
                  this.selectedImage.set(
                    primaryImage?.image_url ||
                    product.images?.[0]?.image_url ||
                    product.product_image ||
                    ''
                  );
                } else {
                  this.errorMessage.set(
                    response.message || 'Unable to load product.'
                  );
                  this.toast.error(
                    response.message || 'Unable to load product.'
                  );
                }
              }),
              catchError((error: HttpErrorResponse) => {
                if (!this.isCurrentRequest(requestId)) {
                  return EMPTY;
                }
                this.errorMessage.set(this.productErrorMessage(error));
                this.toast.error(
                  this.toast.fromHttpError(
                    error,
                    'Unable to load product. Please try again.'
                  )
                );
                if (
                  error.error?.message === 'Address not found.' &&
                  addressId !== undefined
                ) {
                  this.invalidateUnavailableAddress(addressId);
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

      if (this.addressContextReady && this.currentProductId !== null) {
        this.loadProduct(this.currentProductId);
      }
    });
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
      const productId = Number(params.get('id'));

      if (!Number.isInteger(productId) || productId <= 0) {
        this.currentProductId = null;
        this.requestId += 1;
        this.errorMessage.set('Invalid product.');
        this.isLoading.set(false);
        return;
      }

      this.currentProductId = productId;
      if (this.addressContextReady) {
        this.loadProduct(productId);
      }
    });

    this.loadAddressContext();
  }

  private loadProduct(productId: number): void {
    if (!this.addressContextReady) {
      return;
    }

    this.currentProductId = productId;
    this.productRequests.next({
      productId,
      addressId: this.addressService.selectedAddress()?.id,
      requestId: ++this.requestId,
    });
  }

  private loadAddressContext(): void {
    if (this.authService.user()?.role !== 'customer') {
      this.addressContextReady = true;
      if (this.currentProductId !== null) {
        this.loadProduct(this.currentProductId);
      }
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
          if (this.currentProductId !== null) {
            this.loadProduct(this.currentProductId);
          }
        },
        error: () => {
          this.addressContextReady = true;
          if (this.currentProductId !== null) {
            this.loadProduct(this.currentProductId);
          }
        },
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
      return 'Select a saved delivery address to view this product.';
    }
    if (message === 'Address not found.') {
      return 'The selected delivery address is no longer available. Choose another address and retry.';
    }
    return message || 'Unable to load product. Please try again.';
  }

  private invalidateUnavailableAddress(addressId: number): void {
    if (this.addressService.selectedAddress()?.id !== addressId) {
      return;
    }
    this.ignoreNextAddressChange = true;
    this.addressService.invalidateSelectedAddress(addressId);
  }

  selectImage(imageUrl: string): void {
    this.selectedImage.set(imageUrl);
  }

  setQuantity(quantity: number): void {
    this.quantity.set(quantity);
  }

  addToCart(): void {
    const product = this.product();

    if (!product || product.stock_quantity <= 0) {
      if (product) this.toast.warning('This product is out of stock.');
      return;
    }

    if (!this.authService.getCurrentUser()) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    this.cartSuccess.set('');
    this.cartError.set('');
    this.isAdding.set(true);

    this.cartService
      .addProduct(product.product_id, this.quantity())
      .pipe(finalize(() => this.isAdding.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.cartSuccess.set(response.message);
          } else {
            this.cartError.set(
              response.message || 'Unable to add this product to your cart.'
            );
          }
        },
        error: (error) => {
          this.cartError.set(
            error.error?.message ||
              'Unable to add this product to your cart. Please try again.'
          );
        },
      });
  }

  retryLoad(): void {
    const productId = Number(this.route.snapshot.paramMap.get('id'));

    if (Number.isSafeInteger(productId) && productId > 0) {
      this.loadProduct(productId);
    }
  }
}