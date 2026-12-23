import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';

import {
  API_CONFIG,
  getApiAssetUrl,
} from '../../../../core/config/api.config';
import {
  CartAddResponse,
  CartApiResponse,
  CartClearResponse,
  CustomerCart,
  CartQuantityResponse,
} from '../models/cart.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerCartService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_CONFIG.baseUrl}/cart`;
  private readonly cartState = signal<CustomerCart | null>(null);
  private cartLoadInFlight = false;

  readonly cart = this.cartState.asReadonly();
  readonly itemCount = signal(0);

  refreshCart(): void {
    if (this.cartLoadInFlight) return;
    this.cartLoadInFlight = true;
    this.getCart().subscribe({
      next: (response) => {
        if (response.success && response.data) {
          this.setCart(response.data);
        }
        this.cartLoadInFlight = false;
      },
      error: () => {
        this.cartLoadInFlight = false;
      },
    });
  }

  setCart(cart: CustomerCart): void {
    this.cartState.set(cart);
    this.itemCount.set(
      cart.items.reduce((total, item) => total + Number(item.quantity || 0), 0)
    );
  }

  getCart(): Observable<CartApiResponse<CustomerCart>> {
    return this.http
      .get<CartApiResponse<CustomerCart>>(this.apiUrl)
      .pipe(
        map((response) => {
          if (!response.data) {
            return response;
          }

          return {
            ...response,
            data: {
              ...response.data,
              items: response.data.items.map((item) => ({
                ...item,
                product_image: item.product_image
                  ? getApiAssetUrl(item.product_image)
                  : null,
              })),
            },
          };
        }),
        tap((response) => {
          if (response.success && response.data) {
            this.setCart(response.data);
          }
        })
      );
  }

  addProduct(
    productId: number,
    quantity: number
  ): Observable<CartAddResponse> {
    return this.http.post<CartAddResponse>(
      `${this.apiUrl}/items`,
      {
        product_id: productId,
        quantity,
      }
    );
  }

  updateItemQuantity(
    itemId: number,
    quantity: number
  ): Observable<CartQuantityResponse> {
    return this.http.put<CartQuantityResponse>(
      `${this.apiUrl}/items/${itemId}`,
      { quantity }
    );
  }

  removeItem(itemId: number): Observable<CartApiResponse<never>> {
    return this.http.delete<CartApiResponse<never>>(
      `${this.apiUrl}/items/${itemId}`
    );
  }

  clearCart(): Observable<CartClearResponse> {
    return this.http.delete<CartClearResponse>(this.apiUrl);
  }
}
