import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryOrder } from '../../models/delivery.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [RouterLink, DatePipe],
  templateUrl: './delivery-list.html',
})
export class DeliveryListComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  private readonly toast = inject(ToastService);
  readonly orders = signal<DeliveryOrder[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly actionId = signal<number | null>(null);
  readonly successMessage = signal('');

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.delivery.getOrders().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => this.orders.set(response.data || []),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load deliveries.'));
        this.errorMessage.set(error.error?.message || 'Unable to load deliveries.');
      },
    });
  }
  accept(order: DeliveryOrder): void {
    if (this.actionId()) return;
    this.actionId.set(order.shop_order_id);
    this.delivery.acceptOrder(order.shop_order_id).subscribe({
      next: () => { this.successMessage.set('Delivery accepted.'); this.actionId.set(null); this.load(); },
      error: (error) => { this.errorMessage.set(error.error?.message || 'Unable to accept delivery.'); this.actionId.set(null); },
    });
  }
  reject(order: DeliveryOrder): void {
    if (this.actionId()) return;
    const confirmed = window.confirm(`Reject delivery ${order.shop_order_number || order.shop_order_id}?`);
    if (!confirmed) return;
    this.actionId.set(order.shop_order_id);
    this.delivery.rejectOrder(order.shop_order_id).subscribe({
      next: () => { this.successMessage.set('Delivery assignment rejected.'); this.actionId.set(null); this.load(); },
      error: (error) => { this.errorMessage.set(error.error?.message || 'Unable to reject delivery.'); this.actionId.set(null); },
    });
  }
  pending(order: DeliveryOrder): boolean { return order.delivery_status === 'assigned'; }
}
