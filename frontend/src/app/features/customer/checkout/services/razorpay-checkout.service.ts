import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import {
  RazorpayOrder,
  RazorpayPaymentCallback,
} from '../models/checkout.model';

interface RazorpayFailureResponse {
  error?: {
    description?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (response: RazorpayPaymentCallback) => void;
  modal: {
    ondismiss: () => void;
  };
}

interface RazorpayInstance {
  open(): void;
  on(
    event: 'payment.failed',
    handler: (response: RazorpayFailureResponse) => void
  ): void;
}

interface RazorpayConstructor {
  new (options: RazorpayOptions): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

export type RazorpayCheckoutResult =
  | { status: 'success'; payment: RazorpayPaymentCallback }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

@Injectable({
  providedIn: 'root',
})
export class RazorpayCheckoutService {
  private readonly document = inject(DOCUMENT);
  private scriptPromise: Promise<RazorpayConstructor> | null = null;

  async open(
    paymentOrder: RazorpayOrder
  ): Promise<RazorpayCheckoutResult> {
    const Razorpay = await this.loadCheckout();

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: RazorpayCheckoutResult): void => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(result);
      };

      const checkout = new Razorpay({
        key: paymentOrder.keyId,
        amount: paymentOrder.amount,
        currency: paymentOrder.currency,
        name: 'QuickBazaar',
        description: `Order ${paymentOrder.orderNumber}`,
        order_id: paymentOrder.razorpayOrderId,
        handler: (payment) => finish({ status: 'success', payment }),
        modal: {
          ondismiss: () => finish({ status: 'cancelled' }),
        },
      });

      checkout.on('payment.failed', (response) =>
        finish({
          status: 'failed',
          message:
            response.error?.description ||
            'Razorpay could not complete this payment.',
        })
      );

      checkout.open();
    });
  }

  private loadCheckout(): Promise<RazorpayConstructor> {
    const existingConstructor = this.document.defaultView?.Razorpay;
    if (existingConstructor) {
      return Promise.resolve(existingConstructor);
    }

    if (this.scriptPromise) {
      return this.scriptPromise;
    }

    const script = this.document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;

    this.scriptPromise = new Promise((resolve, reject) => {
      script.onload = () => {
        const constructor = this.document.defaultView?.Razorpay;
        if (!constructor) {
          this.scriptPromise = null;
          reject(new Error('Razorpay Checkout did not initialize.'));
          return;
        }
        resolve(constructor);
      };

      script.onerror = () => {
        script.remove();
        this.scriptPromise = null;
        reject(new Error('Unable to load Razorpay Checkout.'));
      };

      this.document.head.appendChild(script);
    });

    return this.scriptPromise;
  }
}
