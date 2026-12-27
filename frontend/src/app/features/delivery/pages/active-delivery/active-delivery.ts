import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { finalize } from 'rxjs';
import { DeliveryService } from '../../services/delivery.service';
import { DeliveryGpsService } from '../../services/delivery-gps.service';
import { DeliveryOrder } from '../../models/delivery.model';
import { DeliveryMapComponent } from '../../../customer/tracking/components/delivery-map/delivery-map';
import type { DeliveryMapCoordinate } from '../../../customer/tracking/components/delivery-map/delivery-map';
import { ToastService } from '../../../../core/services/toast.service';

export const getActiveDeliveryDestination = (
  order: DeliveryOrder
): DeliveryMapCoordinate | null => {
  const afterPickup = ['picked_up', 'in_transit', 'delivered'].includes(order.delivery_status);
  const latitude = afterPickup ? order.delivery_latitude : order.shop_latitude;
  const longitude = afterPickup ? order.delivery_longitude : order.shop_longitude;
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    (typeof latitude === 'string' && !latitude.trim()) ||
    (typeof longitude === 'string' && !longitude.trim())
  ) {
    return null;
  }
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  if (
    !Number.isFinite(parsedLatitude) ||
    parsedLatitude < -90 ||
    parsedLatitude > 90 ||
    !Number.isFinite(parsedLongitude) ||
    parsedLongitude < -180 ||
    parsedLongitude > 180
  ) {
    return null;
  }
  return { latitude: parsedLatitude, longitude: parsedLongitude };
};

export const getActiveDeliveryNavigationUrl = (
  order: DeliveryOrder
): string | null => {
  const destination = getActiveDeliveryDestination(order);
  if (!destination) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${destination.latitude},${destination.longitude}`;
};

@Component({
  standalone: true,
  imports: [RouterLink, DatePipe, DeliveryMapComponent],
  templateUrl: './active-delivery.html',
})
export class ActiveDeliveryComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly delivery = inject(DeliveryService);
  private readonly toast = inject(ToastService);
  readonly gps = inject(DeliveryGpsService);
  readonly order = signal<DeliveryOrder | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly actionLoading = signal(false);
  readonly failureReason = signal('');

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('orderId'));
    if (id > 0) this.load(id);
    else this.loadActive();
  }
  ngOnDestroy(): void {
    // The GPS service remains active while navigating inside the delivery portal.
  }

  loadActive(): void {
    this.delivery.getOrders().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        const active = (response.data || []).find(item =>
          ['assigned', 'accepted', 'picked_up', 'in_transit'].includes(item.delivery_status)
        );
        if (active) this.load(active.shop_order_id);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load active delivery.'));
        this.errorMessage.set(error.error?.message || 'Unable to load active delivery.');
      },
    });
  }
  load(orderId: number): void {
    this.isLoading.set(true);
    this.delivery.getOrder(orderId).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => {
        this.order.set(response.data);
        if (
          ['accepted', 'picked_up', 'in_transit'].includes(response.data.delivery_status) &&
          this.gps.status() === 'inactive'
        ) {
          void this.gps.goOnline();
        }
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load delivery.'));
        this.errorMessage.set(error.error?.message || 'Unable to load delivery.');
      },
    });
  }
  action(actionName: 'pickup' | 'transit' | 'delivered' | 'failed'): void {
    const order = this.order();
    if (!order || this.actionLoading()) return;
    if (actionName === 'failed' && !this.failureReason().trim()) {
      this.errorMessage.set('A failure reason is required.');
      this.toast.warning('A failure reason is required.');
      return;
    }
    if (actionName === 'delivered' && !window.confirm(`Confirm that delivery ${order.shop_order_number} was completed?`)) return;
    this.actionLoading.set(true);
    this.errorMessage.set('');
    const request = actionName === 'pickup'
      ? this.delivery.pickupOrder(order.shop_order_id)
      : actionName === 'transit'
        ? this.delivery.inTransitOrder(order.shop_order_id)
        : actionName === 'failed'
          ? this.delivery.failOrder(order.shop_order_id, this.failureReason().trim())
          : this.delivery.deliverOrder(order.shop_order_id);
    request.pipe(finalize(() => this.actionLoading.set(false))).subscribe({
      next: () => {
        this.successMessage.set(actionName === 'delivered' ? 'Delivery completed.' : 'Delivery status updated.');
        if (actionName === 'delivered' || actionName === 'failed') {
          this.gps.stop();
        }
        this.load(order.shop_order_id);
      },
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to update delivery.'),
    });
  }
  statusStep(status: string): number {
    return ['assigned','accepted','picked_up','in_transit','delivered'].indexOf(status);
  }
  navigationUrl(order: DeliveryOrder): string | null {
    return getActiveDeliveryNavigationUrl(order);
  }
  isAfterPickup(order: DeliveryOrder): boolean {
    return ['picked_up', 'in_transit', 'delivered'].includes(order.delivery_status);
  }
  destinationLabel(order: DeliveryOrder): string {
    return this.isAfterPickup(order) ? 'Customer delivery address' : 'Shop pickup';
  }
  hasValidDestination(order: DeliveryOrder): boolean {
    return getActiveDeliveryDestination(order) !== null;
  }
}
