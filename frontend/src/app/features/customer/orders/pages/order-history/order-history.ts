import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { CustomerCheckoutService } from '../../../checkout/services/customer-checkout.service';
import {
  CustomerOrderHistoryItem,
  OrderHistoryPagination,
} from '../../models/order.model';
import { CustomerOrderCardComponent } from '../../components/order-card/order-card';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-order-history',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    CustomerOrderCardComponent,
  ],
  templateUrl: './order-history.html',
})
export class CustomerOrderHistoryComponent implements OnInit {
  private readonly checkoutService = inject(CustomerCheckoutService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly orders = signal<CustomerOrderHistoryItem[]>([]);
  readonly pagination = signal<OrderHistoryPagination | null>(null);
  readonly page = signal(1);
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly limit = 10;

  readonly hasPreviousPage = computed(
    () => !this.isLoading() && (this.pagination()?.page ?? 1) > 1
  );
  readonly hasNextPage = computed(
    () =>
      !this.isLoading() &&
      (this.pagination()?.page ?? 1) <
        (this.pagination()?.totalPages ?? 1)
  );

  ngOnInit(): void {
    this.loadOrders();
  }

  loadOrders(page = this.page()): void {
    if (this.isLoading() || !Number.isSafeInteger(page) || page < 1) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.checkoutService
      .getOrderHistory(page, this.limit)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !Array.isArray(response.data)) {
            this.orders.set([]);
            this.pagination.set(null);
            this.toast.error(response.message || 'Unable to load your order history.');
            this.errorMessage.set(
              response.message || 'Unable to load your order history.'
            );
            return;
          }

          this.orders.set(response.data);
          this.pagination.set(response.pagination ?? null);
          this.page.set(response.pagination?.page ?? page);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.orders.set([]);
          this.pagination.set(null);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load your order history. Please try again.'));
          this.errorMessage.set(
            this.getErrorMessage(
              error,
              'Unable to load your order history. Please try again.'
            )
          );
        },
      });
  }

  previousPage(): void {
    if (this.hasPreviousPage()) {
      this.loadOrders((this.pagination()?.page ?? 1) - 1);
    }
  }

  nextPage(): void {
    if (this.hasNextPage()) {
      this.loadOrders((this.pagination()?.page ?? 1) + 1);
    }
  }

  private redirectToLogin(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || ![401, 403].includes(error.status)) {
      return false;
    }

    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
    });
    return true;
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }
    return fallback;
  }
}
