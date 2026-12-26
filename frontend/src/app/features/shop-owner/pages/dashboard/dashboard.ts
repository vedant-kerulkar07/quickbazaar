import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { finalize, forkJoin } from 'rxjs';

import { Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [DatePipe, DecimalPipe],
  templateUrl: './dashboard.html',
})
export class ShopOwnerDashboardComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  readonly shops = signal<Shop[]>([]);

  readonly products = signal<
    {
      id: number;
      product_name: string;
      status: string;
      stock_quantity: number;
    }[]
  >([]);

  readonly orders = signal<
    {
      shop_order_id: number;
      shop_order_number: string;
      order_status: string;
      total_amount: number;
      created_at: string;
    }[]
  >([]);

  readonly summary = signal<{
    total_shops: number;
    today_orders: number;
    total_orders: number;
    pending_orders: number;
    completed_orders: number;
    cancelled_orders: number;
    today_revenue: number;
    total_revenue: number;
    total_products: number;
    total_stock_quantity: number;
    low_stock_products: number;
    out_of_stock_products: number;
  } | null>(null);

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    forkJoin({
      summary: this.owner.getDashboardSummary(),
      shops: this.owner.getMyShops(),
      products: this.owner.getProducts({ page: 1, limit: 5 }),
      orders: this.owner.getOrders({ page: 1, limit: 5 }),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: ({ summary, shops, products, orders }) => {
          this.summary.set(summary.data);
          this.shops.set(shops.shops);
          this.products.set(products.data.products);
          this.orders.set(orders.data);
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load dashboard.'));
          this.errorMessage.set(
            error.error?.message || 'Unable to load dashboard.'
          );
        },
      });
  }
}