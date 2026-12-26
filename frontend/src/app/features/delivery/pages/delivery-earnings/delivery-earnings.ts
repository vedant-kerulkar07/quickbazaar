import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { EarningsSummary } from '../../models/delivery.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './delivery-earnings.html',
})
export class DeliveryEarningsComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  private readonly toast = inject(ToastService);
  readonly summary = signal<EarningsSummary | null>(null);
  readonly history = signal<any[]>([]);
  readonly pending = signal<any[]>([]);
  readonly paid = signal<any[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  private readFailureNotified = false;

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.readFailureNotified = false;
    this.delivery.getEarningsSummary().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.summary.set(response.data);
        this.delivery.getEarningsHistory({ page: 1, limit: 20 }).subscribe({
          next: (history) => this.history.set(history.data.items || []),
          error: (error) => this.notifyReadFailure(error, 'Unable to load earnings history.'),
        });
        this.delivery.getPendingPayments().subscribe({
          next: (response) => this.pending.set(response.payments || []),
          error: (error) => this.notifyReadFailure(error, 'Unable to load pending payments.'),
        });
        this.delivery.getPaymentHistory().subscribe({
          next: (response) => this.paid.set(response.payments || []),
          error: (error) => this.notifyReadFailure(error, 'Unable to load payment history.'),
        });
      },
      error: (error) => this.notifyReadFailure(error, 'Unable to load earnings.'),
    });
  }

  private notifyReadFailure(error: unknown, fallback: string): void {
    const message = this.toast.fromHttpError(error, fallback);
    this.errorMessage.set(message);
    if (this.readFailureNotified) return;
    this.readFailureNotified = true;
    this.toast.error(message);
  }
}
