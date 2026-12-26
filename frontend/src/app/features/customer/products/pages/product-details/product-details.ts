import { CurrencyPipe } from '@angular/common';
import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import {
  ActivatedRoute,
  Router,
  RouterLink,
} from '@angular/router';
import { finalize } from 'rxjs';

import { ProductService } from
  '../../services/product.service';

import {
  ProductDetails,
} from '../../models/product.model';
import { AuthService } from
  '../../../../auth/services/auth.service';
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
  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CustomerCartService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly user = this.authService.user;
  readonly product = signal<ProductDetails | null>(null);
  readonly selectedImage = signal('');
  readonly quantity = signal(1);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly isAdding = signal(false);
  readonly cartSuccess = signal('');
  readonly cartError = signal('');

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const productId = Number(params.get('id'));

      if (!Number.isInteger(productId) || productId <= 0) {
        this.errorMessage.set('Invalid product.');
        this.isLoading.set(false);
        return;
      }

      this.loadProduct(productId);
    });
  }

  private loadProduct(productId: number): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.cartSuccess.set('');
    this.cartError.set('');
    this.product.set(null);
    this.selectedImage.set('');
    this.quantity.set(1);

    this.productService
      .getProductById(productId)
      .pipe(
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: (response) => {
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
            this.toast.error(response.message || 'Unable to load product.');
          }
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load product. Please try again.'));
          this.errorMessage.set(
            error.error?.message ||
            'Unable to load product. Please try again.'
          );
        },
      });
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