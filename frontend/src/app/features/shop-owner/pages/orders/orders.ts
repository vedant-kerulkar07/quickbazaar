import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Order, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './orders.html',
})
export class ShopOwnerOrdersComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);

  readonly isLoading = signal(true);
  readonly isDetailsLoading = signal(false);
  readonly actionId = signal<number | null>(null);

  readonly error = signal('');
  readonly message = signal('');

  readonly orders = signal<Order[]>([]);
  readonly shops = signal<Shop[]>([]);

  readonly pagination = signal({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
  });

  readonly selectedOrder = signal<Order | null>(null);

  search = '';
  status = '';
  shopId = '';
  dateFrom = '';
  dateTo = '';

  ngOnInit(): void {
    this.owner.getMyShops().subscribe({
      next: ({ shops }) => {
        this.shops.set(shops);
        this.load();
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load shops.'));
        this.error.set(error.error?.message || 'Unable to load shops.');
        this.isLoading.set(false);
      },
    });
  }

  load(page = 1): void {
    this.isLoading.set(true);
    this.error.set('');

    this.owner.getOrders({
      page,
      limit: 10,
      status: this.status || undefined,
      shopId: this.shopId || undefined,
      search: this.search.trim() || undefined,
      dateFrom: this.dateFrom || undefined,
      dateTo: this.dateTo || undefined,
    }).pipe(
      finalize(() => this.isLoading.set(false)),
    ).subscribe({
      next: (response) => {
        this.orders.set(response.data);
        this.pagination.set(response.pagination);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load orders.'));
        this.error.set(error.error?.message || 'Unable to load orders.');
      },
    });
  }

  applyFilters(): void {
    if (this.dateFrom && this.dateTo && this.dateFrom > this.dateTo) {
      this.error.set('The start date cannot be after the end date.');
      return;
    }

    this.load(1);
  }

  clearFilters(): void {
    this.search = '';
    this.status = '';
    this.shopId = '';
    this.dateFrom = '';
    this.dateTo = '';
    this.load(1);
  }

  openDetails(order: Order): void {
    this.selectedOrder.set(order);
    this.isDetailsLoading.set(true);
    this.error.set('');

    this.owner.getOrder(order.shop_order_id).pipe(
      finalize(() => this.isDetailsLoading.set(false)),
    ).subscribe({
      next: ({ data }) => {
        // Ignore a late response if the drawer was closed or another order opened.
        if (this.selectedOrder()?.shop_order_id === order.shop_order_id) {
          this.selectedOrder.set(data);
        }
      },
      error: (error) => {
        if (this.selectedOrder()?.shop_order_id === order.shop_order_id) {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load order details.'));
          this.error.set(error.error?.message || 'Unable to load order details.');
        }
      },
    });
  }

  closeDetails(): void {
    this.selectedOrder.set(null);
    this.isDetailsLoading.set(false);
  }

  updateStatus(order: Order, status: string): void {
    if (this.actionId() !== null) return;
    const action = status === 'cancelled' ? 'Reject/cancel' : 'Update';

    if (!window.confirm(`${action} order ${order.shop_order_number}?`)) {
      return;
    }

    this.error.set('');
    this.message.set('');

    this.actionId.set(order.shop_order_id);
    this.owner.updateOrderStatus(order.shop_order_id, status).subscribe({
      next: ({ message }) => {
        this.message.set(message);
        this.actionId.set(null);
        this.load(this.pagination().page);

        if (this.selectedOrder()?.shop_order_id === order.shop_order_id) {
          this.closeDetails();
        }
      },
      error: (error) => {
        this.error.set(error.error?.message || 'Unable to update order.');
        this.actionId.set(null);
      },
    });
  }

  pageChange(page: number): void {
    if (page >= 1 && page <= this.pagination().totalPages) {
      this.load(page);
    }
  }
}