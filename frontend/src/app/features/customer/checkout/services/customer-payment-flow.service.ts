import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  PaymentAttemptResult,
  RazorpayOrder,
} from '../models/checkout.model';
import { CustomerCheckoutService } from './customer-checkout.service';
import { RazorpayCheckoutService } from './razorpay-checkout.service';
import { ToastService } from '../../../../core/services/toast.service';

@Injectable({
  providedIn: 'root',
})
export class CustomerPaymentFlowService {
  private readonly checkoutService = inject(CustomerCheckoutService);
  private readonly razorpayService = inject(RazorpayCheckoutService);
  private readonly toast = inject(ToastService);

  async attempt(
    orderId: number,
    orderNumber: string
  ): Promise<PaymentAttemptResult> {
    let response;
    try {
      response = await firstValueFrom(
        this.checkoutService.createRazorpayOrder(orderId)
      );
    } catch (error) {
      this.toast.error('Unable to open online payment. Please try again.');
      return {
        status: 'retryable-error',
        message: this.getErrorMessage(
          error,
          'Unable to prepare the online payment. You can try again.'
        ),
      };
    }

    const paymentOrder = response.data;
    if (
      !response.success ||
      !this.isUsablePaymentOrder(paymentOrder, orderId)
    ) {
      return {
        status: 'retryable-error',
        message:
          response.message ||
          'The payment service returned incomplete order details.',
      };
    }

    let checkoutResult;
    try {
      checkoutResult = await this.razorpayService.open({
        ...paymentOrder,
        orderNumber,
      });
    } catch (error) {
      return {
        status: 'retryable-error',
        message: this.getErrorMessage(
          error,
          'Unable to open Razorpay Checkout. You can try again.'
        ),
      };
    }

    if (checkoutResult.status === 'cancelled') {
      this.toast.warning('Payment was cancelled. The order remains unpaid.');
      return {
        status: 'cancelled',
        message: 'Payment was cancelled. The order remains unpaid.',
      };
    }

    if (checkoutResult.status === 'failed') {
      this.toast.error('Payment failed. Please try again or use another payment method.');
      return {
        status: 'failed',
        message: checkoutResult.message,
      };
    }

    if (
      checkoutResult.payment.razorpay_order_id !==
      paymentOrder.razorpayOrderId
    ) {
      return {
        status: 'verification-pending',
        message:
          'The payment response did not match this order. No successful payment is shown.',
      };
    }

    try {
      const verification = await firstValueFrom(
        this.checkoutService.verifyRazorpayPayment(
          orderId,
          checkoutResult.payment
        )
      );

      if (
        verification.success &&
        verification.data?.paymentStatus === 'paid' &&
        Number(verification.data.orderId) === orderId
      ) {
        return { status: 'paid' };
      }

      return {
        status: 'verification-pending',
        message:
          verification.message ||
          'The backend has not confirmed this payment yet.',
      };
    } catch (error) {
      return {
        status: 'verification-pending',
        message: this.getErrorMessage(
          error,
          'Payment verification could not be confirmed. Check the order status before trying another payment.'
        ),
      };
    }
  }

  private isUsablePaymentOrder(
    paymentOrder: RazorpayOrder | undefined,
    orderId: number
  ): paymentOrder is RazorpayOrder {
    return Boolean(
      paymentOrder &&
        Number(paymentOrder.orderId) === orderId &&
        paymentOrder.razorpayOrderId &&
        Number.isSafeInteger(Number(paymentOrder.amount)) &&
        Number(paymentOrder.amount) > 0 &&
        paymentOrder.currency &&
        paymentOrder.keyId
    );
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return fallback;
  }
}
