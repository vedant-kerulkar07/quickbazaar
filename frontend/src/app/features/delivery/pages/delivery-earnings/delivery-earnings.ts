import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { EarningsSummary } from '../../models/delivery.model';

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './delivery-earnings.html',
})
export class DeliveryEarningsComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  readonly summary = signal<EarningsSummary | null>(null);
  readonly history = signal<any[]>([]);
  readonly pending = signal<any[]>([]);
  readonly paid = signal<any[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.delivery.getEarningsSummary().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.summary.set(response.data);
        this.delivery.getEarningsHistory({ page: 1, limit: 20 }).subscribe({
          next: (history) => this.history.set(history.data.items || []),
        });
        this.delivery.getPendingPayments().subscribe({
          next: (response) => this.pending.set(response.payments || []),
        });
        this.delivery.getPaymentHistory().subscribe({
          next: (response) => this.paid.set(response.payments || []),
        });
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to load earnings.'),
    });
  }
}
