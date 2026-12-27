
import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { DeliveryService } from './delivery.service';
import { ToastService } from '../../../core/services/toast.service';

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
  private readonly toast = inject(ToastService);

  private watchId: number | null = null;
  private lastSentAt = 0;
  private lastLatitude: number | null = null;
  private lastLongitude: number | null = null;
  private locationRequestInProgress = false;
  private onlineRequestInProgress = false;
  private offlineRequestInProgress = false;
  private trackingEnabled = false;
  private visibilityStopped = false;
  private lastGpsFailureMessage = '';
  private lastLocationUpdateFailure = '';
  private staleLocationTimer: ReturnType<typeof setInterval> | null = null;
  private staleWarningShown = false;
  private destroyed = false;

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
  }

  private markLocationReported(timestamp = Date.now()): void {
    this.updatedAt.set(timestamp);
  }

  start(): void {
    if (!this.trackingEnabled) return;

    if (!navigator.geolocation) {
      this.status.set('unavailable');
      this.statusMessage.set('Geolocation is not supported by this browser.');
      this.errorMessage.set(this.statusMessage());
      if (!this.onlineRequestInProgress) this.notifyGpsFailure(this.statusMessage(), true);
      return;
    }

    if (this.watchId !== null) return;

    this.status.set('requesting');
    this.statusMessage.set('Waiting for GPS location...');
    this.errorMessage.set('');

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!this.trackingEnabled || this.destroyed) return;
        if (!this.isValidPosition(position)) {
          const message = 'The browser reported an invalid GPS location.';
          this.errorMessage.set(message);
          this.notifyGpsFailure(message);
          return;
        }

        this.lastGpsFailureMessage = '';
        this.staleWarningShown = false;
        this.errorMessage.set('');
        const { latitude, longitude, accuracy } = position.coords;

        this.setPosition(position);

        const now = Date.now();

        const distanceChanged =
          this.lastLatitude === null ||
          this.lastLongitude === null ||
          Math.abs(this.lastLatitude - latitude) >= 0.00001 ||
          Math.abs(this.lastLongitude - longitude) >= 0.00001;

        if (
          now - this.lastSentAt >= 5000 &&
          distanceChanged &&
          !this.locationRequestInProgress
        ) {
          this.locationRequestInProgress = true;
          this.status.set('requesting');
          this.statusMessage.set('Sending your GPS location...');
          this.lastSentAt = now;

          this.delivery.updateLocation({
            latitude,
            longitude,
            accuracy,
            timestamp: position.timestamp,
          }).subscribe({
            next: (response) => {
              if (!this.trackingEnabled || this.destroyed) {
                this.locationRequestInProgress = false;
                return;
              }
              if (!response.success) {
                const message = response.message || 'Unable to send location to the server.';
                this.errorMessage.set(message);
                this.status.set('error');
                this.statusMessage.set(message);
                this.locationRequestInProgress = false;
                if (this.lastLocationUpdateFailure !== message) {
                  this.lastLocationUpdateFailure = message;
                  this.toast.error(message);
                }
                return;
              }
              this.markLocationReported(position.timestamp);
              this.lastLatitude = latitude;
              this.lastLongitude = longitude;
              this.status.set('tracking');
              this.statusMessage.set('GPS tracking active.');
              this.errorMessage.set('');
              this.lastLocationUpdateFailure = '';
              this.locationRequestInProgress = false;
            },
            error: (error) => {
              if (!this.trackingEnabled || this.destroyed) {
                this.locationRequestInProgress = false;
                return;
              }
              const message = error instanceof HttpErrorResponse && error.status === 401
                ? 'Your session has expired. Please log in again.'
                : this.toast.fromHttpError(error, 'Unable to send location to the server.');
              this.errorMessage.set(message);
              this.status.set('error');
              this.statusMessage.set(message);
              this.locationRequestInProgress = false;
              if (this.lastLocationUpdateFailure !== message) {
                this.lastLocationUpdateFailure = message;
                if (error instanceof HttpErrorResponse && error.status === 401) {
                  this.toast.sessionExpired();
                } else {
                  this.toast.error(message);
                }
              }
            },
          });
        } else if (this.lastLocationUpdateFailure) {
          this.status.set('error');
          this.statusMessage.set(this.lastLocationUpdateFailure);
        } else {
          this.status.set('tracking');
          this.statusMessage.set('GPS tracking active.');
        }
      },
      (error) => {
        if (!this.trackingEnabled || this.destroyed) return;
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
        if (!this.onlineRequestInProgress) {
          this.notifyGpsFailure(
            this.statusMessage(),
            error.code === error.PERMISSION_DENIED
          );
        }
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
    this.lastGpsFailureMessage = '';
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
      const response = await firstValueFrom(
        this.delivery.updateAvailability(true, {
          latitude,
          longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        })
      );
      if (!response.success) {
        const message = response.message || 'Unable to go online. Please try again.';
        this.stop();
        this.errorMessage.set(message);
        this.status.set('error');
        this.statusMessage.set(message);
        return false;
      }
      if (this.destroyed || !this.trackingEnabled) return false;

      this.lastLatitude = latitude;
      this.lastLongitude = longitude;
      this.lastSentAt = Date.now();
      this.markLocationReported(position.timestamp);
      this.lastLocationUpdateFailure = '';

      this.trackingEnabled = true;
      this.status.set('tracking');
      this.statusMessage.set('Online. GPS tracking is active.');
      this.startStaleLocationCheck();

      this.start();

      return true;
    } catch (error: unknown) {
      this.stop();

      const locationErrorCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
      const message =
        locationErrorCode === 1
          ? 'Location permission is required before going online.'
          : error instanceof HttpErrorResponse
            ? this.toast.fromHttpError(error, 'Unable to go online. Please try again.')
            : error instanceof Error
              ? error.message
              : 'Unable to go online. Please check your GPS and try again.';
      this.errorMessage.set(message);
      this.status.set(locationErrorCode === 1 ? 'denied' : 'error');
      this.statusMessage.set(message);
      if (!(error instanceof HttpErrorResponse)) {
        this.notifyGpsFailure(message, locationErrorCode === 1);
      }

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
      const response = await firstValueFrom(this.delivery.updateAvailability(false));
      if (!response.success) {
        const message = response.message || 'Unable to go offline. Please try again.';
        if (wasTracking) {
          this.trackingEnabled = true;
          this.status.set('tracking');
          this.statusMessage.set('GPS tracking active.');
          this.start();
        }
        this.errorMessage.set(message);
        return false;
      }

      return true;
    } catch (error: unknown) {
      const message = error instanceof HttpErrorResponse
        ? this.toast.fromHttpError(error, 'Unable to go offline. Please try again.')
        : 'Unable to go offline. Please try again.';

      if (wasTracking) {
        this.trackingEnabled = true;
        this.status.set('tracking');
        this.statusMessage.set('GPS tracking active.');
        this.start();
      }
      this.errorMessage.set(message);
      if (!(error instanceof HttpErrorResponse)) this.notifyGpsFailure(message);
      return false;
    } finally {
      this.offlineRequestInProgress = false;
    }
  }

  stop(): void {
    this.trackingEnabled = false;
    this.visibilityStopped = false;
    if (this.staleLocationTimer !== null) {
      clearInterval(this.staleLocationTimer);
      this.staleLocationTimer = null;
    }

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

  hasFreshLocation(): boolean {
    return (
      this.status() === 'tracking' &&
      this.latitude() !== null &&
      this.longitude() !== null &&
      !this.stale()
    );
  }

  private notifyGpsFailure(message: string, warning = false): void {
    if (this.lastGpsFailureMessage === message) return;
    this.lastGpsFailureMessage = message;
    if (warning) this.toast.warning(message);
    else this.toast.error(message);
  }

  destroy(): void {
    this.destroyed = true;
    document.removeEventListener(
      'visibilitychange',
      this.visibilityHandler
    );

    this.stop();
  }

  private startStaleLocationCheck(): void {
    if (this.staleLocationTimer !== null || this.destroyed) return;
    this.staleLocationTimer = setInterval(() => {
      if (
        this.trackingEnabled &&
        this.status() === 'tracking' &&
        this.stale() &&
        !this.staleWarningShown
      ) {
        this.staleWarningShown = true;
        this.toast.warning('Your GPS location is not updating. Check your location connection.');
      }
    }, 30_000);
  }
}
