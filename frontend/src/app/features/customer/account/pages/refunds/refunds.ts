import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { CustomerOrderStatusComponent } from '../../../orders/components/order-status/order-status';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import {
  ActivityPagination,
  CustomerRefund,
  CustomerRefundDetails,
} from '../../models/customer-activity.model';
import { CustomerActivityService } from '../../services/customer-activity.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-refunds',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    CustomerOrderStatusComponent,
    ErrorStateComponent,
    EmptyStateComponent,
    LoadingStateComponent,
  ],
  templateUrl: './refunds.html',
})
export class CustomerRefundsComponent implements OnInit {
  private readonly activityService = inject(CustomerActivityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly refunds = signal<CustomerRefund[]>([]);
  readonly refund = signal<CustomerRefundDetails | null>(null);
  readonly pagination = signal<ActivityPagination | null>(null);
  readonly page = signal(1);
  readonly isLoading = signal(false);
  readonly isDetailsView = signal(false);
  readonly errorMessage = signal('');
  readonly limit = 20;

  private refundId = 0;

  ngOnInit(): void {
    const refundIdParam = this.route.snapshot.paramMap.get('refundId');
    if (refundIdParam !== null) {
      this.isDetailsView.set(true);
      this.refundId = Number(refundIdParam);
      this.loadRefundDetails();
      return;
    }
    this.loadHistory();
  }

  load(): void {
    if (this.isDetailsView()) {
      this.loadRefundDetails();
    } else {
      this.loadHistory();
    }
  }

  loadHistory(page = this.page()): void {
    if (this.isLoading() || !Number.isSafeInteger(page) || page < 1) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.activityService
      .getRefundHistory(page, this.limit)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !Array.isArray(response.refunds)) {
            this.refunds.set([]);
            this.pagination.set(null);
            this.toast.error(response.message || 'Unable to load refund history.');
            this.errorMessage.set(
              response.message || 'Unable to load refund history.'
            );
            return;
          }
          this.refunds.set(response.refunds);
          this.pagination.set(response.pagination ?? null);
          this.page.set(response.pagination?.page ?? page);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.refunds.set([]);
          this.pagination.set(null);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load refund history. Please try again.'));
          this.errorMessage.set(
            this.getErrorMessage(
              error,
              'Unable to load refund history. Please try again.'
            )
          );
        },
      });
  }

  loadRefundDetails(): void {
    if (this.isLoading()) {
      return;
    }
    if (!Number.isSafeInteger(this.refundId) || this.refundId <= 0) {
      this.errorMessage.set('A valid refund could not be identified.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.activityService
      .getRefundDetails(this.refundId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (
            !response.success ||
            !response.refund ||
            Number(response.refund.refund_id) !== this.refundId
          ) {
            this.refund.set(null);
            this.errorMessage.set(
              response.message || 'The server did not return this refund.'
            );
            this.toast.error(response.message || 'The server did not return this refund.');
            return;
          }
          this.refund.set(response.refund);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.refund.set(null);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load refund details. Please try again.'));
          this.errorMessage.set(
            this.getErrorMessage(
              error,
              'Unable to load refund details. Please try again.'
            )
          );
        },
      });
  }

  previousPage(): void {
    if ((this.pagination()?.page ?? 1) > 1 && !this.isLoading()) {
      this.loadHistory((this.pagination()?.page ?? 1) - 1);
    }
  }

  nextPage(): void {
    const pagination = this.pagination();
    if (
      pagination &&
      pagination.page < (pagination.totalPages ?? 1) &&
      !this.isLoading()
    ) {
      this.loadHistory(pagination.page + 1);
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
