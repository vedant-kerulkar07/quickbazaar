import { Component, inject, OnInit, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  templateUrl: './dashboard.html',
})
export class ShopOwnerDashboardComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly shops = signal<any[]>([]);
  readonly products = signal<any[]>([]);
  readonly orders = signal<any[]>([]);
  readonly inventory = signal<any>(null);

  ngOnInit(): void { this.refresh(); }

  refresh(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.owner.getMyShops().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (shopResponse) => this.shops.set(shopResponse.shops || []),
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to load dashboard.')
    });
    this.owner.getProducts({ page: 1, limit: 5 }).subscribe({
      next: (response) => this.products.set(response.data?.products || [])
    });
    this.owner.getOrders({ page: 1, limit: 5 }).subscribe({
      next: (response) => this.orders.set(response.data || [])
    });
    this.owner.getInventorySummary().subscribe({
      next: (response) => this.inventory.set(response.data || null),
      error: () => this.inventory.set(null)
    });
  }
}
