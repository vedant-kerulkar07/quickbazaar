import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize, interval } from 'rxjs';
import { DeliveryMapComponent } from '../../components/delivery-map/delivery-map';

import { CustomerOrderStatusComponent } from '../../../orders/components/order-status/order-status';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import {
  CustomerDeliveryLocationHistory,
  CustomerDeliveryTracking,
  DeliveryLocationHistoryEntry,
} from '../../models/delivery-tracking.model';
import { CustomerDeliveryTrackingService } from '../../services/customer-delivery-tracking.service';
import { ToastService } from '../../../../../core/services/toast.service';

type LocationFreshness = 'live' | 'stale' | 'unavailable';

interface ResolvedDeliveryLocation {
  latitude: number;
  longitude: number;
  updatedAt: string | null;
  freshness: LocationFreshness;
  source: 'current' | 'history';
}

@Component({
  selector: 'app-customer-delivery-tracking',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    CustomerOrderStatusComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    DeliveryMapComponent,
  ],
  templateUrl: './delivery-tracking.html',
})
export class CustomerDeliveryTrackingComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly trackingService = inject(CustomerDeliveryTrackingService);
  private readonly toast = inject(ToastService);

  readonly tracking = signal<CustomerDeliveryTracking | null>(null);
  readonly history = signal<CustomerDeliveryLocationHistory | null>(null);
  readonly isLoadingTracking = signal(false);
  readonly isLoadingHistory = signal(false);
  readonly trackingUnavailable = signal(false);
  readonly trackingError = signal('');
  readonly historyError = signal('');
  readonly locationRows = computed(() =>
    [...(this.history()?.locations ?? [])].reverse()
  );
  readonly latestLocation = computed(() => {
    const tracking = this.tracking();
    if (
      !tracking ||
      !['assigned', 'accepted', 'picked_up', 'in_transit'].includes(tracking.delivery_status)
    ) {
      return null;
    }
    const currentCoordinates = tracking
      ? this.parseCoordinates(
          tracking.current_latitude,
          tracking.current_longitude
        )
      : null;

    if (tracking && currentCoordinates) {
      const freshness = this.getFreshness(
        tracking.location_status,
        tracking.location_updated_at
      );
      if (freshness !== 'unavailable') {
        return {
          ...currentCoordinates,
          updatedAt: this.validTimestamp(tracking.location_updated_at)
            ? tracking.location_updated_at
            : null,
          freshness,
          source: 'current' as const,
        };
      }
    }

    const latestHistory = this.locationRows().find((entry) =>
      this.parseCoordinates(entry.latitude, entry.longitude)
    );
    if (latestHistory) {
      const coordinates = this.parseCoordinates(
        latestHistory.latitude,
        latestHistory.longitude
      );
      if (coordinates) {
        return {
          ...coordinates,
          updatedAt: this.validTimestamp(latestHistory.recorded_at)
            ? latestHistory.recorded_at
            : null,
          freshness: 'stale' as const,
          source: 'history' as const,
        };
      }
    }

    if (tracking && currentCoordinates) {
      return {
        ...currentCoordinates,
        updatedAt: this.validTimestamp(tracking.location_updated_at)
          ? tracking.location_updated_at
          : null,
        freshness: 'unavailable' as const,
        source: 'current' as const,
      };
    }

    return null;
  });
  readonly locationFreshness = computed<LocationFreshness>(
    () => this.latestLocation()?.freshness ?? 'unavailable'
  );

  private shopOrderId = 0;
  private pollingSubscription: Subscription | null = null;
  private readonly visibilityHandler = () => {
    if (document.visibilityState === 'visible') {
      this.startPolling();
      this.loadTracking(false);
    } else {
      this.stopPolling();
    }
  };

  ngOnInit(): void {
    this.shopOrderId = Number(
      this.route.snapshot.paramMap.get('shopOrderId')
    );
    if (!Number.isSafeInteger(this.shopOrderId) || this.shopOrderId <= 0) {
      this.trackingError.set('A valid shop order could not be identified.');
      this.historyError.set('A valid shop order could not be identified.');
      return;
    }
    this.load();
    this.startPolling();
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  ngOnDestroy(): void {
    this.stopPolling();
    document.removeEventListener('visibilitychange', this.visibilityHandler);
  }

  load(): void {
    this.loadTracking();
    this.loadHistory();
  }

  loadTracking(notifyOnError = true): void {
    if (this.isLoadingTracking() || !this.shopOrderId) {
      return;
    }

    this.isLoadingTracking.set(true);
    this.trackingError.set('');
    this.trackingUnavailable.set(false);
    this.trackingService
      .getTracking(this.shopOrderId)
      .pipe(finalize(() => this.isLoadingTracking.set(false)))
      .subscribe({
        next: (response) => {
          if (
            !response.success ||
            !response.data ||
            Number(response.data.shop_order_id) !== this.shopOrderId
          ) {
            this.tracking.set(null);
            this.trackingError.set(
              response.message || 'The server did not return active tracking.'
            );
            if (notifyOnError) {
              this.toast.error(response.message || 'The server did not return active tracking.');
            }
            return;
          }
          this.tracking.set(response.data);
          if (
            this.isTerminalStatus(response.data) ||
            !['picked_up', 'in_transit'].includes(response.data.delivery_status)
          ) {
            if (this.isTerminalStatus(response.data)) this.stopPolling();
          } else if (!this.pollingSubscription && document.visibilityState === 'visible') {
            this.startPolling();
          }
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.tracking.set(null);
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.trackingUnavailable.set(true);
            return;
          }
          this.trackingError.set(
            this.getErrorMessage(
              error,
              'Unable to load current delivery tracking.'
            )
          );
          if (notifyOnError) {
            this.toast.error(this.toast.fromHttpError(error, 'Unable to load current delivery tracking.'));
          }
        },
      });
  }

  loadHistory(): void {
    if (this.isLoadingHistory() || !this.shopOrderId) {
      return;
    }

    this.isLoadingHistory.set(true);
    this.historyError.set('');
    this.trackingService
      .getLocationHistory(this.shopOrderId)
      .pipe(finalize(() => this.isLoadingHistory.set(false)))
      .subscribe({
        next: (response) => {
          if (
            !response.success ||
            !response.data ||
            Number(response.data.shop_order_id) !== this.shopOrderId ||
            !Array.isArray(response.data.assignments) ||
            !Array.isArray(response.data.locations)
          ) {
            this.history.set(null);
            this.historyError.set(
              response.message || 'The server did not return delivery history.'
            );
            this.toast.error(response.message || 'The server did not return delivery history.');
            return;
          }
          this.history.set(response.data);
        },
        error: (error: unknown) => {
          if (this.redirectToLogin(error)) {
            return;
          }
          this.history.set(null);
          this.historyError.set(
            this.getErrorMessage(
              error,
              'Unable to load delivery history.'
            )
          );
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load delivery history.'));
        },
      });
  }

  destinationCoordinates(): { latitude: number; longitude: number } | null {
    const tracking = this.tracking();
    if (!tracking) return null;
    return this.parseCoordinates(
      tracking.delivery_latitude,
      tracking.delivery_longitude
    );
  }

  routeTo(): 'shop' | 'customer' {
    const status = this.tracking()?.delivery_status;
    return status === 'picked_up' || status === 'in_transit'
      ? 'customer'
      : 'shop';
  }

  routeCoordinates(): { latitude: number; longitude: number } | null {
    const tracking = this.tracking();
    if (!tracking) return null;
    if (this.routeTo() === 'customer') {
      return this.destinationCoordinates();
    }
    return this.parseCoordinates(
      tracking.shop_latitude,
      tracking.shop_longitude
    );
  }

  routeDestinationLabel(): string {
    return this.routeTo() === 'shop' ? 'Shop pickup' : 'Customer destination';
  }

  mapDescription(): string {
    const tracking = this.tracking();
    if (tracking && !tracking.delivery_boy_id) {
      return 'Waiting for a delivery partner assignment. Confirmed pickup and delivery stops are shown.';
    }
    return this.routeTo() === 'shop'
      ? 'Partner heading to the pickup point'
      : 'Partner heading to your address';
  }

  locationUnavailableMessage(): string {
    const tracking = this.tracking();
    if (tracking && !tracking.delivery_boy_id) {
      return 'Waiting for delivery partner assignment. The map shows the confirmed stops without a partner marker.';
    }
    if (this.locationFreshness() === 'stale') {
      return 'This is a last-known position and may not be current. The map does not show it as the live partner marker.';
    }
    return 'Waiting for a fresh delivery partner GPS update. No live partner marker is shown.';
  }

  progressIndex(): number {
    const tracking = this.tracking();
    if (!tracking) return -1;
    const deliveryStatus = tracking.delivery_status.toLowerCase();
    if (deliveryStatus === 'delivered' || tracking.order_status.toLowerCase() === 'delivered') {
      return 5;
    }
    if (deliveryStatus === 'in_transit') return 4;
    if (deliveryStatus === 'picked_up') return 3;
    if (['assigned', 'accepted'].includes(deliveryStatus)) return 2;
    switch (tracking.order_status.toLowerCase()) {
      case 'ready_for_pickup':
        return 2;
      case 'confirmed':
      case 'processing':
      case 'processed':
        return 1;
      case 'pending':
      case 'created':
        return 0;
      default:
        return -1;
    }
  }

  isDeliveryComplete(): boolean {
    return this.tracking()?.delivery_status.toLowerCase() === 'delivered' ||
      this.tracking()?.order_status.toLowerCase() === 'delivered';
  }

  isDeliveryCancelled(): boolean {
    const tracking = this.tracking();
    if (!tracking || this.isDeliveryComplete()) return false;
    return [
      tracking.delivery_status.toLowerCase(),
      tracking.order_status.toLowerCase(),
    ].some((status) => ['cancelled', 'failed', 'rejected', 'refunded'].includes(status));
  }

  private startPolling(): void {
    if (
      this.pollingSubscription ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }
    const tracking = this.tracking();
    if (tracking && (
      this.isTerminalStatus(tracking) ||
      !['picked_up', 'in_transit'].includes(tracking.delivery_status)
    )) {
      return;
    }
    this.pollingSubscription = interval(7000).subscribe(() => {
      const current = this.tracking();
      if (current && this.isTerminalStatus(current)) {
        this.stopPolling();
        return;
      }
      if (
        current &&
        !['picked_up', 'in_transit'].includes(current.delivery_status)
      ) {
        this.stopPolling();
        return;
      }
      this.loadTracking(false);
    });
  }

  private stopPolling(): void {
    this.pollingSubscription?.unsubscribe();
    this.pollingSubscription = null;
  }

  private isTerminalStatus(tracking: CustomerDeliveryTracking): boolean {
    const statuses = [
      tracking.order_status,
      tracking.delivery_status,
    ].map((status) => status.toLowerCase());
    return statuses.some((status) =>
      ['delivered', 'cancelled', 'failed', 'rejected', 'refunded'].includes(status)
    );
  }

  locationStatusLabel(): string {
    const tracking = this.tracking();
    switch (this.locationFreshness()) {
      case 'live':
        return 'Live location';
      case 'stale':
        return 'Last known location';
      default:
        return tracking && !tracking.delivery_boy_id
          ? 'Waiting for partner'
          : 'Location unavailable';
    }
  }

  locationStatusDescription(): string {
    const tracking = this.tracking();
    if (tracking && !tracking.delivery_boy_id) {
      return 'A delivery partner has not been assigned yet. No partner location is available to show.';
    }
    switch (this.locationFreshness()) {
      case 'live':
        return 'The backend reports a recent location update. The map refreshes automatically while this delivery is active.';
      case 'stale':
        return 'These coordinates are from an older update or location history and may not reflect the delivery partner’s current position.';
      default:
        return 'No valid current coordinates are available from the backend.';
    }
  }

  freshnessClasses(): string {
    switch (this.locationFreshness()) {
      case 'live':
        return 'border-emerald-200 bg-emerald-50 text-emerald-900';
      case 'stale':
        return 'border-amber-200 bg-amber-50 text-amber-950';
      default:
        return 'border-[var(--qb-border)] bg-[var(--qb-surface-muted)] text-[var(--qb-muted)]';
    }
  }

  phoneHref(phone: string | null): string | null {
    if (!phone || !/^\+?[\d\s().-]+$/.test(phone.trim())) {
      return null;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return null;
    }
    return `tel:${phone.trim().replace(/[\s().-]/g, '')}`;
  }

  mapUrl(latitude: number | string | null, longitude: number | string | null): string | null {
    const coordinates = this.parseCoordinates(latitude, longitude);
    if (!coordinates) {
      return null;
    }
    const query = encodeURIComponent(
      `${coordinates.latitude},${coordinates.longitude}`
    );
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  hasValidCoordinates(entry: DeliveryLocationHistoryEntry): boolean {
    return this.parseCoordinates(entry.latitude, entry.longitude) !== null;
  }

  validTimestamp(value: string | null | undefined): boolean {
    return Boolean(value && Number.isFinite(Date.parse(value)));
  }

  private parseCoordinates(
    latitude: number | string | null,
    longitude: number | string | null
  ): { latitude: number; longitude: number } | null {
    if (
      latitude === null ||
      longitude === null ||
      (typeof latitude === 'string' && !latitude.trim()) ||
      (typeof longitude === 'string' && !longitude.trim())
    ) {
      return null;
    }

    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);
    if (
      !Number.isFinite(parsedLatitude) ||
      !Number.isFinite(parsedLongitude) ||
      parsedLatitude < -90 ||
      parsedLatitude > 90 ||
      parsedLongitude < -180 ||
      parsedLongitude > 180
    ) {
      return null;
    }
    return {
      latitude: parsedLatitude,
      longitude: parsedLongitude,
    };
  }

  private getFreshness(
    status: string,
    updatedAt: string | null
  ): LocationFreshness {
    if (typeof updatedAt !== 'string' || !this.validTimestamp(updatedAt)) {
      return 'unavailable';
    }
    const age = Date.now() - Date.parse(updatedAt);
    if (status === 'live' && age >= -30_000 && age <= 2 * 60_000) {
      return 'live';
    }
    return status === 'stale' || (status === 'live' && age > 2 * 60_000)
      ? 'stale'
      : 'unavailable';
  }

  private redirectToLogin(error: unknown): boolean {
    if (
      !(error instanceof HttpErrorResponse) ||
      ![401, 403].includes(error.status)
    ) {
      return false;
    }
    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
    });
    return true;
  }

  private getErrorMessage(error: unknown, fallback: string): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }
    return fallback;
  }
}
