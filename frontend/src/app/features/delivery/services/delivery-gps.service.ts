
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DeliveryService } from './delivery.service';

export type GpsStatus =
  | 'inactive'
  | 'requesting'
  | 'tracking'
  | 'denied'
  | 'unavailable'
  | 'error';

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

  readonly status = signal<GpsStatus>('inactive');
  readonly statusMessage = signal('Location tracking is off.');
  readonly latitude = signal<number | null>(null);
  readonly longitude = signal<number | null>(null);
  readonly accuracy = signal<number | null>(null);
  readonly updatedAt = signal<number | null>(null);
  readonly errorMessage = signal('');

  private readonly visibilityHandler = () => {
    if (document.visibilityState === 'hidden') {
      if (this.watchId !== null) {
        this.visibilityStopped = true;
        navigator.geolocation.clearWatch(this.watchId);
        this.watchId = null;
      }
    } else if (this.visibilityStopped && this.trackingEnabled) {
      this.visibilityStopped = false;
      this.start();
    }
  };

  constructor() {
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser.'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        resolve,
        reject,
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 15000,
        }
      );
    });
  }

  // Validate coordinates without rejecting low-accuracy GPS readings.
  private isValidPosition(position: GeolocationPosition): boolean {
    const { latitude, longitude } = position.coords;

    return (
      Number.isFinite(latitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      Number.isFinite(longitude) &&
      longitude >= -180 &&
      longitude <= 180
    );
  }

  private setPosition(position: GeolocationPosition): void {
    this.latitude.set(position.coords.latitude);
    this.longitude.set(position.coords.longitude);
    this.accuracy.set(position.coords.accuracy);
    this.updatedAt.set(Date.now());
  }

  start(): void {
    if (!this.trackingEnabled) return;

    if (!navigator.geolocation) {
      this.status.set('unavailable');
      this.statusMessage.set('Geolocation is not supported by this browser.');
      this.errorMessage.set(this.statusMessage());
      return;
    }

    if (this.watchId !== null) return;

    this.status.set('requesting');
    this.statusMessage.set('Waiting for GPS location...');
    this.errorMessage.set('');

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!this.isValidPosition(position)) {
          this.errorMessage.set('The browser reported an invalid GPS location.');
          return;
        }

        const { latitude, longitude, accuracy } = position.coords;

        this.setPosition(position);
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
            timestamp: position.timestamp,
          }).subscribe({
            error: (error) => {
              this.errorMessage.set(
                error.error?.message ||
                'Unable to send location to the server.'
              );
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

  async goOnline(): Promise<boolean> {
    if (this.onlineRequestInProgress || this.offlineRequestInProgress) {
      return false;
    }

    this.onlineRequestInProgress = true;
    this.trackingEnabled = true;
    this.start();
    this.errorMessage.set('');
    this.status.set('requesting');
    this.statusMessage.set('Getting your current location...');

    try {
      const position = await this.getCurrentPosition();

      if (!this.isValidPosition(position)) {
        throw new Error('A valid GPS location is required before going online.');
      }

      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;

      this.setPosition(position);
      this.statusMessage.set('Saving your location...');

      // Save the initial GPS coordinates before confirming online status.
      await firstValueFrom(
        this.delivery.updateAvailability(true, {
          latitude,
          longitude,
        })
      );

      this.lastLatitude = latitude;
      this.lastLongitude = longitude;
      this.lastSentAt = Date.now();

      this.trackingEnabled = true;
      this.status.set('tracking');
      this.statusMessage.set('Online. GPS tracking is active.');

      this.start();

      return true;
    } catch (error: any) {
      this.stop();

      const message =
        error?.code === 1
          ? 'Location permission is required before going online.'
          : error?.error?.message ||
            error?.message ||
            'Unable to go online. Please check your GPS and try again.';

      this.errorMessage.set(message);
      this.status.set(error?.code === 1 ? 'denied' : 'error');
      this.statusMessage.set(message);

      return false;
    } finally {
      this.onlineRequestInProgress = false;
    }
  }

  async goOffline(): Promise<boolean> {
    if (this.offlineRequestInProgress) {
      return false;
    }

    this.offlineRequestInProgress = true;
    this.errorMessage.set('');

    const wasTracking = this.trackingEnabled;
    this.stop();

    try {
      await firstValueFrom(
        this.delivery.updateAvailability(false)
      );

      return true;
    } catch (error: any) {
      const message =
        error?.error?.message ||
        'Unable to go offline. Please try again.';

      if (wasTracking) {
        this.trackingEnabled = true;
        this.status.set('tracking');
        this.statusMessage.set('GPS tracking active.');
        this.start();
      }
      this.errorMessage.set(message);
      return false;
    } finally {
      this.offlineRequestInProgress = false;
    }
  }

  stop(): void {
    this.trackingEnabled = false;
    this.visibilityStopped = false;

    if (this.watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }

    this.status.set('inactive');
    this.statusMessage.set('Location tracking is off.');
  }

  stale(): boolean {
    const updatedAt = this.updatedAt();

    return updatedAt === null ||
      Date.now() - updatedAt > 2 * 60 * 1000;
  }

  destroy(): void {
    document.removeEventListener(
      'visibilitychange',
      this.visibilityHandler
    );

    this.stop();
  }
}
