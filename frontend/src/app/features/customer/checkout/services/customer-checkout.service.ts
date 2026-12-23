import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { API_CONFIG } from '../../../../core/config/api.config';
import {
  OrderCancellationApiResponse,
  OrderHistoryApiResponse,
} from '../../orders/models/order.model';
import {
  CheckoutApiResponse,
  CheckoutOrderRequest,
  CreatedCustomerOrder,
  CustomerOrderDetails,
  RazorpayOrder,
  RazorpayPaymentCallback,
  VerifiedPayment,
} from '../models/checkout.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerCheckoutService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_CONFIG.baseUrl;

  getOrderHistory(
    page: number,
    limit: number
  ): Observable<OrderHistoryApiResponse> {
    return this.http.get<OrderHistoryApiResponse>(
      `${this.apiUrl}/customer/orders`,
      { params: { page, limit } }
    );
  }

  createOrder(
    request: CheckoutOrderRequest
  ): Observable<CheckoutApiResponse<CreatedCustomerOrder>> {
    return this.http.post<CheckoutApiResponse<CreatedCustomerOrder>>(
      `${this.apiUrl}/orders`,
      request
    );
  }

  createRazorpayOrder(
    orderId: number
  ): Observable<CheckoutApiResponse<RazorpayOrder>> {
    return this.http.post<CheckoutApiResponse<RazorpayOrder>>(
      `${this.apiUrl}/payments/create-order`,
      { orderId }
    );
  }

  verifyRazorpayPayment(
    orderId: number,
    payment: RazorpayPaymentCallback
  ): Observable<CheckoutApiResponse<VerifiedPayment>> {
    return this.http.post<CheckoutApiResponse<VerifiedPayment>>(
      `${this.apiUrl}/payments/verify`,
      {
        orderId,
        razorpay_order_id: payment.razorpay_order_id,
        razorpay_payment_id: payment.razorpay_payment_id,
        razorpay_signature: payment.razorpay_signature,
      }
    );
  }

  getOrderDetails(
    orderId: number
  ): Observable<CheckoutApiResponse<CustomerOrderDetails>> {
    return this.http.get<CheckoutApiResponse<CustomerOrderDetails>>(
      `${this.apiUrl}/customer/orders/${orderId}`
    );
  }

  cancelOrder(orderId: number): Observable<OrderCancellationApiResponse> {
    return this.http.patch<OrderCancellationApiResponse>(
      `${this.apiUrl}/customer/orders/${orderId}/cancel`,
      {}
    );
  }
}
