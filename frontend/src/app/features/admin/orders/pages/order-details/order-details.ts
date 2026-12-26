import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AdminOrderDetails } from '../../../models/admin-order.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  standalone: true,
  selector: 'app-admin-order-details',
  imports: [CommonModule, RouterLink],
  templateUrl: './order-details.html',
})
export class AdminOrderDetailsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  readonly order = signal<AdminOrderDetails | null>(null);
  readonly isLoading = signal(true);
  readonly isCancelling = signal(false);
  readonly isProcessingRefund = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) this.load(id);
  }

  load(id: number): void {
    this.isLoading.set(true); this.errorMessage.set('');
    this.admin.getOrderById(id).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => this.order.set(response.data),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load order details.'));
        this.errorMessage.set(error.error?.message || 'Unable to load order details');
      }
    });
  }
  cancelOrder(): void {
    const order = this.order();
    if (!order || this.isCancelling()) return;
    const reason = window.prompt('Cancellation reason (optional):') ?? '';
    if (reason === null) return;
    if (!window.confirm('Cancel this order and start any required refund?')) return;
    this.isCancelling.set(true); this.errorMessage.set(''); this.successMessage.set('');
    this.admin.cancelOrder(order.order_id, reason).pipe(finalize(() => this.isCancelling.set(false))).subscribe({
      next: (response) => { this.successMessage.set(response.message); this.load(order.order_id); },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to cancel order')
    });
  }
  processRefund(refundId: number): void {
    if (!window.confirm('Submit this refund to the payment provider now?')) return;
    this.isProcessingRefund.set(true); this.errorMessage.set(''); this.successMessage.set('');
    this.admin.processRefund(refundId).pipe(finalize(() => this.isProcessingRefund.set(false))).subscribe({
      next: (response) => { this.successMessage.set(response.message || 'Refund status updated'); const order = this.order(); if (order) this.load(order.order_id); },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to process refund')
    });
  }
  canCancel(): boolean {
    const order = this.order();
    return !!order && !['cancelled', 'completed'].includes(order.order_status);
  }
  label(value: string): string { return value ? value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Unknown'; }
  statusClass(status: string): string {
    if (['completed', 'delivered', 'paid', 'processed', 'active'].includes(status)) return 'bg-green-50 text-green-700';
    if (['cancelled', 'failed', 'blocked'].includes(status)) return 'bg-red-50 text-red-700';
    if (['pending', 'created', 'processing'].includes(status)) return 'bg-amber-50 text-amber-700';
    return 'bg-blue-50 text-blue-700';
  }
}
