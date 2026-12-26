import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { OwnerNotification } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './notifications.html',
})
export class ShopOwnerNotificationsComponent implements OnInit, OnDestroy {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);

  private notificationRequest?: Subscription;

  readonly notifications = signal<OwnerNotification[]>([]);
  readonly isLoading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.notificationRequest?.unsubscribe();
  }

  load(): void {
    if (this.isLoading() && this.notificationRequest) {
      return;
    }

    this.notificationRequest?.unsubscribe();

    this.isLoading.set(true);
    this.error.set('');

    this.notificationRequest = this.owner.getNotifications().pipe(
      finalize(() => {
        this.isLoading.set(false);
        this.notificationRequest = undefined;
      }),
    ).subscribe({
      next: ({ data }) => {
        this.notifications.set(data);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load notifications.'));
        this.error.set(
          error.error?.message || 'Unable to load notifications.',
        );
      },
    });
  }
}