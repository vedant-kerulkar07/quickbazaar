import { Injectable, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { DeliveryService } from './delivery.service';

export type GpsStatus = 'inactive' | 'requesting' | 'tracking' | 'denied' | 'unavailable' | 'error';

@Injectable({ providedIn: 'root' })
export class DeliveryGpsService {
  private readonly delivery = inject(DeliveryService);
  private watchId: number | null = null;
  private lastSentAt = 0;
  private lastLatitude: number | null = null;
  private lastLongitude: number | null = null;
  private onlineRequestInProgress = false;
  private offlineRequestInProgress = false;
  private trackingEnabled = false;
  private visibilityStopped = false;
  private readonly visibilityHandler = () => {
    if (document.visibilityState === 'hidden') {
      if (this.watchId !== null) {
        this.visibilityStopped = true;
        navigator.geolocation.clearWatch(this.watchId);
        this.watchId = null;
      }
    } else if (this.visibilityStopped) {
      this.visibilityStopped = false;
      this.start();
    }
  };

  constructor() {
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  readonly status = signal<GpsStatus>('inactive');
  readonly statusMessage = signal('Location tracking is off.');
  readonly latitude = signal<number | null>(null);
  readonly longitude = signal<number | null>(null);
  readonly accuracy = signal<number | null>(null);
  readonly updatedAt = signal<number | null>(null);
  readonly errorMessage = signal('');

  start(): void {
    if (!this.trackingEnabled) return;
    if (!navigator.geolocation) {
      this.status.set('unavailable');
      this.statusMessage.set('Geolocation is not supported by this browser.');
      return;
    }
    if (this.watchId !== null) return;

    this.status.set('requesting');
    this.statusMessage.set('Waiting for location permission...');
    this.errorMessage.set('');

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        const accuracy = position.coords.accuracy;
        const timestamp = position.timestamp;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180 ||
          !Number.isFinite(accuracy) ||
          accuracy < 0 ||
          accuracy > 1000
        ) {
          this.errorMessage.set('The browser reported an invalid GPS location.');
          return;
        }
        this.latitude.set(latitude);
        this.longitude.set(longitude);
        this.accuracy.set(accuracy);
        this.updatedAt.set(Date.now());
        this.status.set('tracking');
        this.statusMessage.set('GPS tracking active.');

        const now = Date.now();
        const distanceChanged =
          this.lastLatitude === null ||
          this.lastLongitude === null ||
          Math.abs(this.lastLatitude - latitude) >= 0.00001 ||
          Math.abs(this.lastLongitude - longitude) >= 0.00001;

        if (now - this.lastSentAt >= 5000 && distanceChanged) {
          this.lastSentAt = now;
          this.lastLatitude = latitude;
          this.lastLongitude = longitude;
          this.delivery.updateLocation({
            latitude,
            longitude,
            accuracy,
            timestamp,
          }).subscribe({
            error: (error) => {
              this.errorMessage.set(error.error?.message || 'Unable to send location to the server.');
            },
          });
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          this.status.set('denied');
          this.statusMessage.set('Location permission was denied.');
        } else if (error.code === error.TIMEOUT) {
          this.status.set('error');
          this.statusMessage.set('GPS location timed out.');
        } else {
          this.status.set('unavailable');
          this.statusMessage.set('GPS location is unavailable.');
        }
        this.errorMessage.set(this.statusMessage());
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  }

  stop(): void {
    this.trackingEnabled = false;
    this.visibilityStopped = false;
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    this.status.set('inactive');
    this.statusMessage.set('Location tracking is off.');
  }

  stale(): boolean {
    const updatedAt = this.updatedAt();
    return updatedAt === null || Date.now() - updatedAt > 2 * 60 * 1000;
  }

  goOnline(): void {
    if (this.onlineRequestInProgress) return;
    this.onlineRequestInProgress = true;
    this.errorMessage.set('');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          this.onlineRequestInProgress = false;
          this.stop();
          this.errorMessage.set('A valid GPS location is required before going online.');
          return;
        }
        this.delivery.updateAvailability(true, {
          latitude,
          longitude,
        }).pipe(finalize(() => this.onlineRequestInProgress = false)).subscribe({
          next: () => {
            this.trackingEnabled = true;
            this.start();
          },
          error: (error) => {
            this.stop();
            this.errorMessage.set(error.error?.message || 'Unable to go online.');
          },
        });
      },
      (error) => {
        this.onlineRequestInProgress = false;
        this.stop();
        this.errorMessage.set(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission is required before going online.'
            : 'A recent GPS location is required before going online.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  }

  goOffline(): void {
    if (this.offlineRequestInProgress) return;
    this.offlineRequestInProgress = true;
    this.delivery.updateAvailability(false).pipe(finalize(() => this.offlineRequestInProgress = false)).subscribe({
      next: () => this.stop(),
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to go offline.'),
    });
  }

  destroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    this.stop();
  }
}
