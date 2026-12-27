import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, finalize } from 'rxjs';

import { CustomerAddress } from '../../../addresses/models/address.model';
import { CustomerAddressService } from '../../../addresses/services/customer-address.service';
import { CustomerCart } from '../../../cart/models/cart.model';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import {
  CheckoutPaymentMethod,
  CreatedCustomerOrder,
} from '../../models/checkout.model';
import { CustomerCheckoutService } from '../../services/customer-checkout.service';
import { CustomerPaymentFlowService } from '../../services/customer-payment-flow.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-checkout',
  standalone: true,
  imports: [
    CurrencyPipe,
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
  ],
  templateUrl: './checkout.html',
})
export class CustomerCheckoutComponent implements OnInit {
  private readonly addressService = inject(CustomerAddressService);
  private readonly cartService = inject(CustomerCartService);
  private readonly checkoutService = inject(CustomerCheckoutService);
  private readonly paymentFlow = inject(CustomerPaymentFlowService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly cart = signal<CustomerCart | null>(null);
  readonly addresses = signal<CustomerAddress[]>([]);
  readonly selectedAddressId = signal<number | null>(null);
  readonly paymentMethod = signal<CheckoutPaymentMethod>('cod');
  readonly notes = signal('');
  readonly isLoading = signal(true);
  readonly isSubmitting = signal(false);
  readonly isPaymentInProgress = signal(false);
  readonly errorMessage = signal('');
  readonly validationMessage = signal('');

  readonly hasUnavailableItems = computed(
    () =>
      this.cart()?.items.some(
        (item) => item.is_available === false || item.is_available === 0
      ) ?? false
  );

  readonly canSubmit = computed(
    () =>
      !this.isLoading() &&
      !this.isSubmitting() &&
      !this.isPaymentInProgress() &&
      !this.hasUnavailableItems() &&
      this.cart() !== null &&
      (this.cart()?.items.length ?? 0) > 0 &&
      this.addresses().length > 0 &&
      this.addresses().some(
        (address) => address.id === this.selectedAddressId()
      )
  );

  ngOnInit(): void {
    this.loadCheckoutData();
  }

  loadCheckoutData(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    forkJoin({
      cart: this.cartService.getCart(),
      addresses: this.addressService.getAddresses(),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: ({ cart, addresses }) => {
          if (!cart.success || !cart.data) {
            const message = cart.message || 'Unable to load your cart for checkout.';
            this.errorMessage.set(message);
            this.toast.error(message);
            return;
          }
          if (!addresses.success || !addresses.data) {
            const message = addresses.message || 'Unable to load your saved addresses.';
            this.errorMessage.set(message);
            this.toast.error(message);
            return;
          }

          this.cart.set(cart.data);
          this.addresses.set(addresses.data);
          const preferredAddress =
            addresses.data.find((address) => Boolean(address.is_default)) ??
            addresses.data[0];
          this.selectedAddressId.set(preferredAddress?.id ?? null);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          const message = this.getErrorMessage(error, 'Unable to load checkout. Please try again.');
          this.errorMessage.set(message);
          this.toast.error(this.toast.fromHttpError(error, message));
        },
      });
  }

  selectAddress(addressId: number): void {
    this.selectedAddressId.set(addressId);
    this.validationMessage.set('');
  }

  selectPaymentMethod(method: CheckoutPaymentMethod): void {
    this.paymentMethod.set(method);
  }

  updateNotes(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
  }

  submitOrder(): void {
    if (this.isSubmitting() || this.isPaymentInProgress()) {
      return;
    }

    if (!this.cart()?.items.length) {
      this.validationMessage.set('Your cart is empty.');
      this.toast.warning('Your cart is empty.');
      return;
    }
    if (this.hasUnavailableItems()) {
      this.validationMessage.set(
        'Remove unavailable products from your cart before placing your order.'
      );
      this.toast.warning('Remove unavailable products from your cart before placing your order.');
      return;
    }
    const addressId = this.selectedAddressId();
    if (
      !addressId ||
      !this.addresses().some(
        (address) => address.id === addressId
      )
    ) {
      this.validationMessage.set('Choose a delivery address to continue.');
      this.toast.warning('Choose a delivery address to continue.');
      return;
    }

    const selectedAddress = this.addresses().find(
      (address) => address.id === addressId
    );
    if (!selectedAddress || !this.hasDeliveryCoordinates(selectedAddress)) {
      this.validationMessage.set(
        'Confirm the map location for this saved address before placing your order.'
      );
      this.toast.warning(
        'Confirm the map location for this saved address before placing your order.'
      );
      return;
    }

    this.errorMessage.set('');
    this.validationMessage.set('');
    this.isSubmitting.set(true);

    const notes = this.notes().trim();
    this.checkoutService
      .createOrder({
        address_id: addressId,
        payment_method: this.paymentMethod(),
        ...(notes ? { notes } : {}),
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (response) => {
          if (!response.success || !response.data) {
            this.errorMessage.set(
              response.message || 'The order was not confirmed by the server.'
            );
            return;
          }

          if (response.data.payment_method === 'cod') {
            this.goToOrderConfirmation(
              response.data.order_id,
              false,
              ''
            );
            return;
          }

          this.startOnlinePayment(response.data);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.errorMessage.set(
            this.getErrorMessage(
              error,
              'Unable to place your order. Please review your cart and try again.'
            )
          );
        },
      });
  }

  hasDeliveryCoordinates(address: {
    latitude: number | string | null;
    longitude: number | string | null;
  }): boolean {
    if (
      address.latitude === null ||
      address.longitude === null ||
      (typeof address.latitude === 'string' && !address.latitude.trim()) ||
      (typeof address.longitude === 'string' && !address.longitude.trim())
    ) {
      return false;
    }
    const latitude = Number(address.latitude);
    const longitude = Number(address.longitude);
    return (
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180
    );
  }

  private startOnlinePayment(order: CreatedCustomerOrder): void {
    this.isPaymentInProgress.set(true);
    this.paymentFlow
      .attempt(order.order_id, order.order_number)
      .then((result) => {
        this.isPaymentInProgress.set(false);
        this.goToOrderConfirmation(
          order.order_id,
          result.status === 'cancelled' ||
            result.status === 'failed' ||
            result.status === 'retryable-error',
          result.status === 'paid' ? '' : result.message
        );
      })
      .catch(() => {
        this.isPaymentInProgress.set(false);
        this.goToOrderConfirmation(
          order.order_id,
          false,
          'Payment status could not be confirmed. Check the order status before trying another payment.'
        );
      });
  }

  private goToOrderConfirmation(
    orderId: number,
    canRetryPayment: boolean,
    paymentMessage: string
  ): void {
    void this.router.navigate(
      ['/customer/order-confirmation', orderId],
      {
        state: { canRetryPayment, paymentMessage },
      }
    );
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
