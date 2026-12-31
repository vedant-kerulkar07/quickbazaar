import { CurrencyPipe } from '@angular/common';
import { Component, Input, inject, signal, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../../../auth/services/auth.service';
import { Product } from '../../../products/models/product.model';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';
import { QuantityStepperComponent } from '../quantity-stepper/quantity-stepper';
import { QbVelocityTiltDirective } from '../../../../../shared/directives/qb-velocity-tilt.directive';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CurrencyPipe, RouterLink, QuantityStepperComponent, QbVelocityTiltDirective],
  templateUrl: './product-card.html',
})
export class ProductCardComponent {
  private readonly authService = inject(AuthService);
  private readonly cartService = inject(CustomerCartService);
  private readonly router = inject(Router);

  @Input({ required: true }) product!: Product;

  readonly isAdding = signal(false);
  readonly successMessage = signal('');
  readonly errorMessage = signal('');
  readonly imageFailed = signal(false);
  readonly cartItem = computed(() =>
    this.cartService.cart()?.items.find(
      (item) => item.product_id === this.product?.product_id
    ) ?? null
  );

  addToCart(): void {
    if (!this.authService.getCurrentUser()) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url },
      });
      return;
    }

    this.successMessage.set('');
    this.errorMessage.set('');
    this.isAdding.set(true);

    this.cartService
      .addProduct(this.product.product_id, 1)
      .pipe(finalize(() => this.isAdding.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.successMessage.set(response.message);
            this.cartService.refreshCart();
          } else {
            this.errorMessage.set(
              response.message || 'Unable to add this product to your cart.'
            );
          }
        },
        error: (error) => {
          this.errorMessage.set(
            error.error?.message ||
              'Unable to add this product to your cart. Please try again.'
          );
        },
      });
  }

  updateCartQuantity(quantity: number): void {
    const item = this.cartItem();
    if (!item || this.isAdding()) return;
    this.isAdding.set(true);
    this.errorMessage.set('');
    this.cartService.updateItemQuantity(item.cart_item_id, quantity).subscribe({
      next: () => {
        this.isAdding.set(false);
        this.cartService.refreshCart();
      },
      error: (error) => {
        this.isAdding.set(false);
        this.errorMessage.set(error.error?.message || 'Unable to update cart quantity.');
      },
    });
  }

  onImageError(): void {
    this.imageFailed.set(true);
  }
}
