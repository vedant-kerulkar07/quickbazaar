import { Component, inject, OnInit, signal } from '@angular/core';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  templateUrl: './orders.html',
})
export class ShopOwnerOrdersComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  readonly isLoading = signal(true);
  readonly error = signal('');
  readonly orders = signal<any[]>([]);
  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.owner.getOrders({ page: 1, limit: 50 }).subscribe({
      next: (response) => { this.orders.set(response.data || []); this.isLoading.set(false); },
      error: (error) => { this.error.set(error.error?.message || 'Unable to load orders.'); this.isLoading.set(false); }
    });
  }
  updateStatus(order: any, status: string): void {
    this.owner.updateOrderStatus(order.shop_order_id, status).subscribe({
      next: () => this.load(),
      error: (error) => this.error.set(error.error?.message || 'Unable to update order.')
    });
  }
}
