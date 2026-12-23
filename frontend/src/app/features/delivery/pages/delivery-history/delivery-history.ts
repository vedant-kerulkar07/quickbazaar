import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryHistoryItem } from '../../models/delivery.model';

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './delivery-history.html',
})
export class DeliveryHistoryComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  readonly items = signal<DeliveryHistoryItem[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly page = signal(1);
  readonly limit = 20;
  readonly totalPages = signal(1);
  readonly status = signal('');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.delivery.getHistory({
      page: this.page(),
      limit: this.limit,
      status: this.status(),
      date_from: this.dateFrom(),
      date_to: this.dateTo(),
    }).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.items.set(response.data.items || []);
        this.totalPages.set(response.data.pagination?.total_pages || 1);
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to load delivery history.'),
    });
  }
  setStatus(value: string): void { this.status.set(value); this.page.set(1); this.load(); }
  previous(): void { if (this.page() > 1) { this.page.update(value => value - 1); this.load(); } }
  next(): void { if (this.page() < this.totalPages()) { this.page.update(value => value + 1); this.load(); } }
}
