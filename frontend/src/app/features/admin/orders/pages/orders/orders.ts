import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AdminOrderSummary } from '../../../models/admin-order.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  standalone: true,
  selector: 'app-admin-orders',
  imports: [CommonModule, RouterLink],
  templateUrl: './orders.html',
})
export class AdminOrdersComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  readonly orders = signal<AdminOrderSummary[]>([]);
  readonly isLoading = signal(false);
  readonly isAssigning = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly search = signal('');
  readonly orderStatus = signal('');
  readonly paymentStatus = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');
  readonly sort = signal('created_desc');
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly total = signal(0);
  readonly pageSize = 10;

  ngOnInit(): void { this.load(); }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.admin.getOrders({
      search: this.search(), status: this.orderStatus(),
      payment_status: this.paymentStatus(), date_from: this.dateFrom(),
      date_to: this.dateTo(), sort: this.sort(), page: this.page(), limit: this.pageSize
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.orders.set(response.data ?? []);
        this.totalPages.set(response.pagination?.totalPages ?? 1);
        this.total.set(response.pagination?.total ?? 0);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load orders.'));
        this.errorMessage.set(error.error?.message || 'Unable to load orders.');
      }
    });
  }

  onSearch(value: string): void { this.search.set(value); this.page.set(1); this.load(); }
  onOrderStatus(value: string): void { this.orderStatus.set(value); this.page.set(1); this.load(); }
  onPaymentStatus(value: string): void { this.paymentStatus.set(value); this.page.set(1); this.load(); }
  onDateFrom(value: string): void { this.dateFrom.set(value); this.page.set(1); this.load(); }
  onDateTo(value: string): void { this.dateTo.set(value); this.page.set(1); this.load(); }
  onSort(value: string): void { this.sort.set(value); this.page.set(1); this.load(); }
  previous(): void { if (this.page() > 1) { this.page.update(v => v - 1); this.load(); } }
  next(): void { if (this.page() < this.totalPages()) { this.page.update(v => v + 1); this.load(); } }
  resetFilters(): void {
    this.search.set(''); this.orderStatus.set(''); this.paymentStatus.set('');
    this.dateFrom.set(''); this.dateTo.set(''); this.sort.set('created_desc'); this.page.set(1); this.load();
  }
  runAssignment(): void {
    if (this.isAssigning()) return;
    this.isAssigning.set(true); this.errorMessage.set(''); this.successMessage.set('');
    this.admin.runAutomaticAssignment().pipe(finalize(() => this.isAssigning.set(false))).subscribe({
      next: (response) => { this.successMessage.set(response.message || 'Automatic assignment completed'); this.load(); },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to run assignment')
    });
  }
  statusClass(status: string): string {
    if (['completed', 'delivered', 'paid', 'active'].includes(status)) return 'bg-green-50 text-green-700';
    if (['cancelled', 'failed', 'blocked'].includes(status)) return 'bg-red-50 text-red-700';
    if (['pending', 'created', 'processing'].includes(status)) return 'bg-amber-50 text-amber-700';
    return 'bg-blue-50 text-blue-700';
  }
  label(value: string): string { return value ? value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Unknown'; }
}
