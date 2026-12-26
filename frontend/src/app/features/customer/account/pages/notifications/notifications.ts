import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import {
  ActivityPagination,
  CustomerNotification,
} from '../../models/customer-activity.model';
import { CustomerActivityService } from '../../services/customer-activity.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-notifications',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
  ],
  templateUrl: './notifications.html',
})
export class CustomerNotificationsComponent implements OnInit {
  private readonly activityService = inject(CustomerActivityService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly items = signal<CustomerNotification[]>([]);
  readonly pagination = signal<ActivityPagination | null>(null);
  readonly page = signal(1);
  readonly isLoading = signal(false);
  readonly errorMessage = signal('');
  readonly limit = 20;

  ngOnInit(): void {
    this.loadNotifications();
  }

  loadNotifications(page = this.page()): void {
    if (this.isLoading() || !Number.isSafeInteger(page) || page < 1) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.activityService
      .getNotifications(page, this.limit)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !Array.isArray(response.items)) {
            this.items.set([]);
            this.pagination.set(null);
            this.toast.error(response.message || 'Unable to load recent updates.');
            this.errorMessage.set(
              response.message || 'Unable to load recent updates.'
            );
            return;
          }
          this.items.set(response.items);
          this.pagination.set(response.pagination ?? null);
          this.page.set(response.pagination?.page ?? page);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.items.set([]);
          this.pagination.set(null);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load recent updates. Please try again.'));
          this.errorMessage.set(
            this.getErrorMessage(
              error,
              'Unable to load recent updates. Please try again.'
            )
          );
        },
      });
  }

  previousPage(): void {
    if (!this.isLoading() && this.page() > 1) {
      this.loadNotifications(this.page() - 1);
    }
  }

  nextPage(): void {
    const pagination = this.pagination();
    const totalPages = pagination?.total_pages ?? pagination?.totalPages ?? 1;
    if (!this.isLoading() && this.page() < totalPages) {
      this.loadNotifications(this.page() + 1);
    }
  }

  totalPages(): number {
    const pagination = this.pagination();
    return pagination?.total_pages ?? pagination?.totalPages ?? 1;
  }

  typeLabel(type: string): string {
    switch (type) {
      case 'order_update':
        return 'Order';
      case 'payment_update':
        return 'Payment';
      case 'refund_update':
        return 'Refund';
      case 'delivery_update':
        return 'Delivery';
      default:
        return 'Account update';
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
