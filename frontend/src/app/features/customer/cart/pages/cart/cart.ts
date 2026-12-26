import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { CustomerCartService } from '../../services/customer-cart.service';
import { CartItem, CustomerCart } from '../../models/cart.model';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { QuantityStepperComponent } from '../../../shared/components/quantity-stepper/quantity-stepper';
import { ToastService } from '../../../../../core/services/toast.service';

interface ShopCartGroup {
  shopId: number;
  shopName: string;
  items: CartItem[];
}

@Component({
  selector: 'app-customer-cart',
  standalone: true,
  imports: [
    CurrencyPipe,
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    QuantityStepperComponent,
  ],
  templateUrl: './cart.html',
})
export class CustomerCartComponent implements OnInit {
  private readonly cartService = inject(CustomerCartService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly cart = signal<CustomerCart | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly actionError = signal('');
  readonly actionSuccess = signal('');
  readonly busyItemIds = signal<Set<number>>(new Set());
  readonly isClearing = signal(false);
  readonly confirmClear = signal(false);

  readonly shopGroups = computed<ShopCartGroup[]>(() => {
    const groups = new Map<number, ShopCartGroup>();

    for (const item of this.cart()?.items ?? []) {
      let group = groups.get(item.shop_id);

      if (!group) {
        group = {
          shopId: item.shop_id,
          shopName: item.shop_name,
          items: [],
        };
        groups.set(item.shop_id, group);
      }

      group.items.push(item);
    }

    return Array.from(groups.values());
  });

  ngOnInit(): void {
    this.loadCart();
  }

  loadCart(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.cartService
      .getCart()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success && response.data) {
            this.cart.set(response.data);
          } else {
            this.cart.set(null);
            this.toast.error(response.message || 'Unable to load your cart.');
            this.errorMessage.set(
              response.message || 'Unable to load your cart.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.cart.set(null);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load your cart. Please try again.'));
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load your cart. Please try again.'
          );
        },
      });
  }

  updateQuantity(item: CartItem, quantity: number): void {
    if (this.isUnavailable(item)) {
      this.toast.warning('This product is unavailable. Remove it from your cart to continue.');
      return;
    }
    if (
      this.isItemBusy(item.cart_item_id) ||
      this.isClearing() ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1
    ) {
      return;
    }

    this.actionError.set('');
    this.actionSuccess.set('');
    this.setItemBusy(item.cart_item_id, true);

    this.cartService
      .updateItemQuantity(item.cart_item_id, quantity)
      .pipe(
        finalize(() => this.setItemBusy(item.cart_item_id, false))
      )
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.actionSuccess.set(response.message);
            this.loadCart();
          } else {
            this.actionError.set(
              response.message || 'Unable to update this quantity.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.actionError.set(
            error.error?.message ||
              'Unable to update this quantity. Please try again.'
          );

          if (error.status === 409) {
            this.loadCart();
          }
        },
      });
  }

  removeItem(item: CartItem): void {
    if (this.isItemBusy(item.cart_item_id) || this.isClearing()) {
      return;
    }

    this.actionError.set('');
    this.actionSuccess.set('');
    this.setItemBusy(item.cart_item_id, true);

    this.cartService
      .removeItem(item.cart_item_id)
      .pipe(
        finalize(() => this.setItemBusy(item.cart_item_id, false))
      )
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.actionSuccess.set(response.message);
            this.loadCart();
          } else {
            this.actionError.set(
              response.message || 'Unable to remove this product.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.actionError.set(
            error.error?.message ||
              'Unable to remove this product. Please try again.'
          );
          if (error.status === 409) {
            this.loadCart();
          }
        },
      });
  }

  clearCart(): void {
    if (
      this.isClearing() ||
      this.busyItemIds().size > 0 ||
      !this.cart()?.items.length
    ) {
      return;
    }

    this.actionError.set('');
    this.actionSuccess.set('');
    this.isClearing.set(true);

    this.cartService
      .clearCart()
      .pipe(finalize(() => this.isClearing.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.confirmClear.set(false);
            this.actionSuccess.set(response.message);
            this.loadCart();
          } else {
            this.actionError.set(
              response.message || 'Unable to clear your cart.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.actionError.set(
            error.error?.message ||
              'Unable to clear your cart. Please try again.'
          );
        },
      });
  }

  isItemBusy(itemId: number): boolean {
    return this.busyItemIds().has(itemId);
  }

  isUnavailable(item: CartItem): boolean {
    return (
      item.is_available === false ||
      item.is_available === 0 ||
      item.product_status !== 'active' ||
      item.shop_status !== 'active'
    );
  }

  maxQuantity(item: CartItem): number {
    return Math.max(item.stock_quantity, item.quantity);
  }

  onCartImageError(event: Event): void {
    (event.target as HTMLImageElement).style.display = 'none';
  }

  cancelClear(): void {
    if (!this.isClearing()) {
      this.confirmClear.set(false);
    }
  }

  private setItemBusy(itemId: number, busy: boolean): void {
    this.busyItemIds.update((ids) => {
      const next = new Set(ids);
      if (busy) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  }

  private redirectToLogin(error: { status?: number }): boolean {
    if (error.status !== 401 && error.status !== 403) {
      return false;
    }

    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
    });
    return true;
  }
}
