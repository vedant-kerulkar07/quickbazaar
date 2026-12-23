import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';

import { AdminService } from '../../../services/admin.service';

import {
  AdminShop,
  AdminShopStatus,
} from '../../../models/admin-shop.model';

@Component({
  selector: 'app-admin-shops',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './shops.html',
  styleUrl: './shops.css',
})
export class ShopsComponent implements OnInit {
  private readonly adminService = inject(AdminService);

  readonly shops = signal<AdminShop[]>([]);
  readonly selectedShop = signal<AdminShop | null>(null);

  readonly isLoading = signal(true);
  readonly isUpdating = signal(false);

  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  readonly searchTerm = signal('');
  readonly selectedStatus = signal<AdminShopStatus | ''>('');

  readonly currentPage = signal(1);
  readonly pageSize = 10;

  ngOnInit(): void {
    this.loadShops();
  }

  loadShops(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.adminService.getShops({
      search: this.searchTerm().trim(),
      status: this.selectedStatus(),
      page: this.currentPage(),
      limit: this.pageSize,
    }).pipe(
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.shops.set(response.shops);
        } else {
          this.errorMessage.set(
            response.message || 'Unable to load shops.'
          );
        }
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message || 'Unable to connect to the server.'
        );
      },
    });
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.loadShops();
  }

  onStatusChange(value: string): void {
    this.selectedStatus.set(value as AdminShopStatus | '');
    this.currentPage.set(1);
    this.loadShops();
  }

  goToPreviousPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update((page) => page - 1);
      this.loadShops();
    }
  }

  goToNextPage(): void {
    if (this.shops().length === this.pageSize) {
      this.currentPage.update((page) => page + 1);
      this.loadShops();
    }
  }

  viewShop(shop: AdminShop): void {
    this.selectedShop.set(null);
    this.errorMessage.set('');

    this.adminService.getShopById(shop.shop_id).subscribe({
      next: (response) => {
        if (response.success) {
          this.selectedShop.set(response.shop);
        } else {
          this.errorMessage.set(
            response.message || 'Unable to load shop details.'
          );
        }
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message || 'Unable to load shop details.'
        );
      },
    });
  }

  updateShopStatus(
    shop: AdminShop,
    status: AdminShopStatus
  ): void {
    if (shop.status === status || this.isUpdating()) {
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.isUpdating.set(true);

    this.adminService.updateShopStatus(
      shop.shop_id,
      { status }
    ).pipe(
      finalize(() => this.isUpdating.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.successMessage.set(
            response.message || 'Shop status updated successfully.'
          );

          this.selectedShop.set(null);
          this.loadShops();
        } else {
          this.errorMessage.set(
            response.message || 'Unable to update shop status.'
          );
        }
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message || 'Unable to update shop status.'
        );
      },
    });
  }

  closeShopDetails(): void {
    this.selectedShop.set(null);
  }

  getStatusClass(status: AdminShopStatus): string {
    const classes: Record<AdminShopStatus, string> = {
      pending: 'bg-amber-50 text-amber-700',
      active: 'bg-green-50 text-green-700',
      inactive: 'bg-gray-100 text-gray-600',
      blocked: 'bg-red-50 text-red-700',
    };

    return classes[status];
  }

  getStatusLabel(status: AdminShopStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }
}