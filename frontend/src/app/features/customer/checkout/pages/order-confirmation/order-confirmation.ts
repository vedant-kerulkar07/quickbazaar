import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { finalize } from 'rxjs';

import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import {
  CustomerOrderDetails,
  OrderConfirmationNavigationState,
} from '../../models/checkout.model';
import {
  OrderCancellationResult,
} from '../../../orders/models/order.model';
import { CustomerOrderStatusComponent } from '../../../orders/components/order-status/order-status';
import { CustomerCheckoutService } from '../../services/customer-checkout.service';
import { CustomerPaymentFlowService } from '../../services/customer-payment-flow.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-order-confirmation',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    CustomerOrderStatusComponent,
  ],
  templateUrl: './order-confirmation.html',
})
export class CustomerOrderConfirmationComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly checkoutService = inject(CustomerCheckoutService);
  private readonly paymentFlow = inject(CustomerPaymentFlowService);
  private readonly toast = inject(ToastService);

  readonly order = signal<CustomerOrderDetails | null>(null);
  readonly isLoading = signal(true);
  readonly isPaymentBusy = signal(false);
  readonly errorMessage = signal('');
  readonly paymentMessage = signal('');
  readonly canRetryPayment = signal(false);
  readonly detailsView = signal(false);
  readonly isCancelling = signal(false);
  readonly showCancelConfirmation = signal(false);
  readonly cancellationMessage = signal('');
  readonly cancellationError = signal('');
  readonly cancellationResult = signal<OrderCancellationResult | null>(null);

  readonly canRetry = computed(
    () =>
      this.canRetryPayment() &&
      this.order()?.payment_method === 'online' &&
      this.order()?.payment_status !== 'paid' &&
      this.order()?.order_status !== 'cancelled' &&
      !this.isLoading() &&
      !this.isPaymentBusy()
  );
  readonly canCancel = computed(() => {
    const order = this.order();
    if (
      !order ||
      this.isLoading() ||
      this.isCancelling() ||
      ['cancelled', 'completed'].includes(order.order_status) ||
      (order.payment_method === 'online' &&
        order.payment_status === 'refunded')
    ) {
      return false;
    }

    const activeShopOrders = order.shop_orders.filter(
      (shopOrder) => shopOrder.order_status !== 'cancelled'
    );
    const allowedOrderStatuses = [
      'pending',
      'confirmed',
      'processing',
      'ready_for_pickup',
    ];
    const disallowedDeliveryStatuses = [
      'picked_up',
      'in_transit',
      'delivered',
    ];

    return (
      activeShopOrders.length > 0 &&
      activeShopOrders.every(
        (shopOrder) =>
          allowedOrderStatuses.includes(shopOrder.order_status) &&
          !disallowedDeliveryStatuses.includes(shopOrder.delivery_status)
      )
    );
  });

  private orderId = 0;

  ngOnInit(): void {
    this.readNavigationState();
    this.detailsView.set(this.route.snapshot.data['detailsView'] === true);
    this.orderId = Number(this.route.snapshot.paramMap.get('orderId'));
    if (!Number.isSafeInteger(this.orderId) || this.orderId <= 0) {
      this.errorMessage.set('A valid order could not be identified.');
      this.isLoading.set(false);
      return;
    }
    this.loadOrder();
  }

  requestCancellation(): void {
    if (this.canCancel()) {
      this.showCancelConfirmation.set(true);
    }
  }

  dismissCancellation(): void {
    if (!this.isCancelling()) {
      this.showCancelConfirmation.set(false);
    }
  }

  cancelOrder(): void {
    if (!this.canCancel() || this.isCancelling()) {
      return;
    }

    this.cancellationError.set('');
    this.cancellationMessage.set('');
    this.cancellationResult.set(null);
    this.isCancelling.set(true);
    this.checkoutService
      .cancelOrder(this.orderId)
      .pipe(finalize(() => this.isCancelling.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !response.data) {
            this.cancellationError.set(
              response.message || 'The server did not confirm cancellation.'
            );
            this.loadOrder();
            return;
          }

          this.showCancelConfirmation.set(false);
          this.cancellationMessage.set(response.message);
          this.cancellationResult.set(response.data);
          this.canRetryPayment.set(false);
          this.paymentMessage.set('');
          this.persistNavigationState();
          this.loadOrder();
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.cancellationError.set(
            this.getErrorMessage(
              error,
              'The server rejected the cancellation. Refresh the order status and try again if it is still eligible.'
            )
          );
          this.loadOrder();
        },
      });
  }

  refundStatusMessage(result: OrderCancellationResult): string {
    if (!result.refundRequired) {
      return 'The backend reports that no refund was required.';
    }
    if (!result.refund) {
      return 'A refund is required, but the backend did not include a refund status in this response.';
    }
    return `Refund status: ${result.refund.refundStatus}.`;
  }

  loadOrder(): void {
    if (!this.orderId) {
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.checkoutService
      .getOrderDetails(this.orderId)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success) {
            this.order.set(null);
            this.errorMessage.set(response.message || 'The server did not confirm this order.');
            this.toast.error(response.message || 'The server did not confirm this order.');
            return;
          }
          if (
            !response.data ||
            Number(response.data.order_id) !== this.orderId
          ) {
            this.order.set(null);
            this.errorMessage.set('The server did not return details for this order.');
            this.toast.error('The server did not return details for this order.');
            return;
          }

          this.order.set(response.data);
          if (
            response.data.payment_method === 'online' &&
            response.data.payment_status === 'paid'
          ) {
            this.canRetryPayment.set(false);
            this.paymentMessage.set('');
            this.persistNavigationState();
          }
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.order.set(null);
          const message = this.getErrorMessage(error, 'Unable to confirm the order status. Please try again.');
          this.errorMessage.set(message);
          this.toast.error(this.toast.fromHttpError(error, message));
        },
      });
  }

  retryPayment(): void {
    const order = this.order();
    if (!order || !this.canRetry() || this.isLoading()) {
      return;
    }

    this.isPaymentBusy.set(true);
    this.canRetryPayment.set(false);
    this.paymentFlow
      .attempt(order.order_id, order.order_number)
      .then((result) => {
        this.isPaymentBusy.set(false);
        switch (result.status) {
          case 'paid':
            this.paymentMessage.set('');
            break;
          case 'cancelled':
          case 'failed':
          case 'retryable-error':
            this.canRetryPayment.set(true);
            this.paymentMessage.set(result.message);
            break;
          case 'verification-pending':
            this.paymentMessage.set(result.message);
            break;
        }
        this.persistNavigationState();
        this.loadOrder();
      })
      .catch(() => {
        this.isPaymentBusy.set(false);
        this.paymentMessage.set(
          'Payment status could not be confirmed. Refresh the order status before trying again.'
        );
        this.persistNavigationState();
        this.loadOrder();
      });
  }

  paymentStatusLabel(order: CustomerOrderDetails): string {
    if (
      order.payment_method === 'cod' &&
      order.payment_status !== 'paid'
    ) {
      return `Due on delivery · ${order.payment_status}`;
    }
    return order.payment_status;
  }

  canTrackDelivery(status: string): boolean {
    return ['assigned', 'accepted', 'picked_up', 'in_transit'].includes(
      status.toLowerCase()
    );
  }

  effectiveUnitPrice(
    item: CustomerOrderDetails['shop_orders'][number]['items'][number]
  ): number {
    const originalPrice = Number(item.unit_price);
    const discountPrice =
      item.discount_price === null ? null : Number(item.discount_price);
    return discountPrice !== null &&
      discountPrice > 0 &&
      discountPrice < originalPrice
      ? discountPrice
      : originalPrice;
  }

  private readNavigationState(): void {
    const state = this.location.getState();
    if (!state || typeof state !== 'object') {
      return;
    }

    const navigationState = state as Partial<OrderConfirmationNavigationState>;
    if (typeof navigationState.canRetryPayment === 'boolean') {
      this.canRetryPayment.set(navigationState.canRetryPayment);
    }
    if (typeof navigationState.paymentMessage === 'string') {
      this.paymentMessage.set(navigationState.paymentMessage);
    }
  }

  private persistNavigationState(): void {
    this.location.replaceState(this.router.url, '', {
      canRetryPayment: this.canRetryPayment(),
      paymentMessage: this.paymentMessage(),
    });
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
