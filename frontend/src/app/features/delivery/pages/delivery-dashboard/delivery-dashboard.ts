
import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryGpsService } from '../../services/delivery-gps.service';
import { DeliveryProfile, DeliveryOrder } from '../../models/delivery.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './delivery-dashboard.html',
})
export class DeliveryDashboardComponent implements OnInit, OnDestroy {
  private readonly delivery = inject(DeliveryService);
  private readonly toast = inject(ToastService);

  readonly gps = inject(DeliveryGpsService);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly profile = signal<DeliveryProfile | null>(null);
  readonly orders = signal<DeliveryOrder[]>([]);
  readonly earnings = signal<any>({});
  readonly history = signal<any[]>([]);
  readonly todayDeliveries = signal(0);
  readonly actionLoading = signal(false);

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    // Do not stop GPS here. The tracking service is shared across the portal.
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    forkJoin({
      profile: this.delivery.getProfile(),
      orders: this.delivery.getOrders(),
      earnings: this.delivery.getEarningsSummary(),
      history: this.delivery.getEarningsHistory({
        page: 1,
        limit: 5,
      }),
      todayHistory: this.delivery.getHistory({
        page: 1,
        limit: 100,
        status: 'delivered',
        date_from: new Date().toISOString().slice(0, 10),
        date_to: new Date().toISOString().slice(0, 10),
      }),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: ({ profile, orders, earnings, history, todayHistory }) => {
          this.profile.set(profile.data);
          this.orders.set(orders.data || []);
          this.earnings.set(earnings.data || {});
          this.history.set(history.data?.items || []);
          this.todayDeliveries.set(
            todayHistory.data.pagination?.total || 0
          );

          // Resume GPS after a dashboard reload if the partner is online.
          if (Number(profile.data?.is_available) === 1) {
            void this.resumeGpsTracking();
          } else {
            void this.gps.synchronizeBackendAvailability(false);
          }
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load dashboard.'));
          this.errorMessage.set(
            error.error?.message || 'Unable to load dashboard.'
          );
        },
      });
  }

  private async resumeGpsTracking(): Promise<void> {
    if (this.actionLoading()) return;

    const success = await this.gps.synchronizeBackendAvailability(true);

    if (!success) {
      // Keep the GPS error visible. Do not pretend tracking is active.
      this.refreshProfile(false);
    }
  }

  async toggleAvailability(): Promise<void> {
    if (this.actionLoading()) return;

    this.actionLoading.set(true);

    try {
      const succeeded = this.isAvailable()
        ? await this.gps.goOffline()
        : await this.gps.goOnline();

      if (succeeded) {
        this.refreshProfile();
      }
    } finally {
      this.actionLoading.set(false);
    }
  }

  refreshProfile(notifyOnError = true): void {
    this.delivery.getProfile().subscribe({
      next: (response) => {
        this.profile.set(response.data);
      },
      error: (error) => {
        if (notifyOnError) {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to refresh delivery profile.'));
        }
        this.errorMessage.set(
          error.error?.message || 'Unable to refresh delivery profile.'
        );
      },
    });
  }

  isAvailable(): boolean {
    return (
      Number(this.profile()?.is_available) === 1 &&
      this.gps.hasFreshLocation()
    );
  }

  completedOrders(): number {
    return Number(this.earnings()?.total_deliveries || 0);
  }

  activeOrder(): DeliveryOrder | null {
    return this.orders().find(order =>
      ['assigned', 'accepted', 'picked_up', 'in_transit'].includes(
        order.delivery_status
      )
    ) || null;
  }

  pendingOrders(): DeliveryOrder[] {
    return this.orders().filter(order =>
      ['assigned'].includes(order.delivery_status)
    );
  }
}
