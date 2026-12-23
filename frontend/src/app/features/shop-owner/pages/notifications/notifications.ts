import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { OwnerNotification } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';

@Component({
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './notifications.html',
})
export class ShopOwnerNotificationsComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  readonly notifications = signal<OwnerNotification[]>([]);
  readonly isLoading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.error.set('');
    this.owner.getNotifications().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ data }) => this.notifications.set(data),
      error: (error) => this.error.set(error.error?.message || 'Unable to load notifications.'),
    });
  }
}
