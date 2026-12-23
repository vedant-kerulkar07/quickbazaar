import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryNotification } from '../../models/delivery.model';

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './delivery-notifications.html',
})
export class DeliveryNotificationsComponent implements OnInit {
  private readonly delivery = inject(DeliveryService);
  readonly notifications = signal<DeliveryNotification[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly page = signal(1);
  readonly limit = 20;
  readonly totalPages = signal(1);

  ngOnInit(): void { this.load(); }
  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.delivery.getNotifications(this.page(), this.limit).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.notifications.set(response.data.items || []);
        this.totalPages.set(response.data.pagination?.total_pages || 1);
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to load notifications.'),
    });
  }
  previous(): void { if (this.page() > 1) { this.page.update(value => value - 1); this.load(); } }
  next(): void { if (this.page() < this.totalPages()) { this.page.update(value => value + 1); this.load(); } }
}
