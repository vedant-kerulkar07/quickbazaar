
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

  private readonly GPS_HEARTBEAT_INTERVAL_MS = 30_000;
  private readonly GPS_FIX_MAX_AGE_MS = 2 * 60 * 1000;
  private readonly GPS_FIX_FUTURE_TOLERANCE_MS = 30_000;
  private readonly GPS_MAX_ACCEPTABLE_ACCURACY_METERS = 5000;

  private watchId: number | null = null;
  private lastSentAt = 0;
  private lastLatitude: number | null = null;
  private lastLongitude: number | null = null;
  private latestGpsPosition: GeolocationPosition | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private locationRequestInProgress = false;
  private gpsAcquisitionInProgress = false;
  private recoveryRequestInProgress = false;
  private onlineRequestInProgress = false;
  private offlineRequestInProgress = false;
  private availabilityGeneration = 0;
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
      this.stopHeartbeat();
      this.latestGpsPosition = null;
    } else if (this.visibilityStopped && this.trackingEnabled) {
      this.visibilityStopped = false;
      const requestGeneration = this.availabilityGeneration;
      void this.refreshAfterVisibility(requestGeneration);
    }
  };

  constructor() {
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private diagnostic(event: string, details: Record<string, unknown>): void {
    console.info('[QuickBazaar GPS]', {
      event,
      platform: navigator.platform,
      userAgent: navigator.userAgent,
      secureContext: typeof window !== 'undefined' ? window.isSecureContext : null,
      ...details,
    });
  }

  private async logPermissionState(): Promise<void> {
    if (!navigator.permissions?.query) return;
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      this.diagnostic('permission-status', { permissionState: status.state });
    } catch (error: unknown) {
      this.diagnostic('permission-query-failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        reject(new Error('GPS requires a secure HTTPS connection.'));
        return;
      }
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser.'));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        resolve,
        (error) => {
          if (error.code === error.PERMISSION_DENIED) {
            reject(new Error('Location permission is required before going online.'));
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            reject(new Error('Your device location is currently unavailable.'));
          } else if (error.code === error.TIMEOUT) {
            reject(new Error('The GPS request timed out. Try again in an open area.'));
          } else {
            reject(new Error('Unable to retrieve GPS coordinates.'));
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 20000,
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
      longitude <= 180 &&
      Number.isFinite(position.coords.accuracy) &&
      position.coords.accuracy >= 0 &&
      Number.isFinite(position.timestamp)
    );
  }

  private isFreshGpsFix(position: GeolocationPosition): boolean {
    if (!this.isValidPosition(position)) return false;

    const now = Date.now();
    const age = now - position.timestamp;
    return (
      age <= this.GPS_FIX_MAX_AGE_MS &&
      age >= -this.GPS_FIX_FUTURE_TOLERANCE_MS
    );
  }

  private isAcceptableAccuracy(position: GeolocationPosition): boolean {
    return (
      Number.isFinite(position.coords.accuracy) &&
      position.coords.accuracy >= 0 &&
      position.coords.accuracy <= this.GPS_MAX_ACCEPTABLE_ACCURACY_METERS
    );
  }

  private setPosition(position: GeolocationPosition): void {
    this.latitude.set(position.coords.latitude);
    this.longitude.set(position.coords.longitude);
    this.accuracy.set(position.coords.accuracy);
  }

  private markLocationReported(): void {
    this.updatedAt.set(Date.now());
  }

  private setLatestGpsPosition(position: GeolocationPosition): void {
    if (!this.isFreshGpsFix(position)) return;
    this.latestGpsPosition = position;
    this.setPosition(position);
  }

  private reportLocation(
    position: GeolocationPosition,
    requestGeneration: number
  ): void {
    if (
      !this.trackingEnabled ||
      this.destroyed ||
      requestGeneration !== this.availabilityGeneration ||
      this.locationRequestInProgress ||
      !this.isFreshGpsFix(position)
    ) {
      return;
    }

    const { latitude, longitude, accuracy } = position.coords;
    this.diagnostic('location-api-request', {
      latitude,
      longitude,
      accuracy,
      timestamp: position.timestamp,
      positionTimestampIso: new Date(position.timestamp).toISOString(),
    });
    this.locationRequestInProgress = true;
    this.status.set('requesting');
    this.statusMessage.set('Sending your GPS location...');
    this.lastSentAt = Date.now();

    this.delivery.updateLocation({
      latitude,
      longitude,
      accuracy,
      timestamp: position.timestamp,
    }).subscribe({
      next: (response) => {
        if (
          !this.trackingEnabled ||
          this.destroyed ||
          requestGeneration !== this.availabilityGeneration
        ) {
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
        this.markLocationReported();
        this.diagnostic('location-api-response', {
          success: response.success,
          latitude,
          longitude,
          accuracy,
          timestamp: position.timestamp,
        });
        this.lastLatitude = latitude;
        this.lastLongitude = longitude;
        this.status.set('tracking');
        this.statusMessage.set('GPS tracking active.');
        this.errorMessage.set('');
        this.lastLocationUpdateFailure = '';
        this.locationRequestInProgress = false;
        if (this.watchId === null) {
          this.start();
        }
      },
      error: (error) => {
        if (
          !this.trackingEnabled ||
          this.destroyed ||
          requestGeneration !== this.availabilityGeneration
        ) {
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
  }

  private startHeartbeat(): void {
    if (
      this.heartbeatTimer !== null ||
      !this.trackingEnabled ||
      this.destroyed
    ) {
      return;
    }

    this.heartbeatTimer = setInterval(() => {
      void this.sendHeartbeat();
    }, this.GPS_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private async sendHeartbeat(): Promise<void> {
    if (
      !this.trackingEnabled ||
      this.destroyed ||
      this.locationRequestInProgress ||
      this.gpsAcquisitionInProgress
    ) {
      return;
    }

    const requestGeneration = this.availabilityGeneration;
    this.gpsAcquisitionInProgress = true;
    try {
      const position = await this.getCurrentPosition();
      this.diagnostic('gps-heartbeat-callback', {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp,
        timestampIso: new Date(position.timestamp).toISOString(),
        ageMs: Date.now() - position.timestamp,
      });
      if (
        !this.trackingEnabled ||
        this.destroyed ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return;
      }
      if (!this.isFreshGpsFix(position)) {
        const message = 'The latest GPS fix is stale. Unable to confirm live location.';
        this.errorMessage.set(message);
        this.status.set('error');
        this.statusMessage.set(message);
        void this.goOffline();
        return;
      }
      if (!this.isAcceptableAccuracy(position)) {
        const message = `The reported GPS accuracy is too poor (${position.coords.accuracy} metres).`;
        this.errorMessage.set(message);
        this.status.set('error');
        this.statusMessage.set(message);
        void this.goOffline();
        this.diagnostic('gps-accuracy-rejected', {
          accuracy: position.coords.accuracy,
          maxAccuracy: this.GPS_MAX_ACCEPTABLE_ACCURACY_METERS,
        });
        return;
      }
      this.setLatestGpsPosition(position);
      this.reportLocation(position, requestGeneration);
    } catch (error: unknown) {
      if (
        !this.trackingEnabled ||
        this.destroyed ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return;
      }
      const message = error instanceof Error
        ? error.message
        : 'Unable to retrieve GPS coordinates.';
      this.errorMessage.set(message);
      this.status.set('error');
      this.statusMessage.set(message);
    } finally {
      this.gpsAcquisitionInProgress = false;
    }
  }

  private async refreshAfterVisibility(requestGeneration: number): Promise<void> {
    if (!this.trackingEnabled || requestGeneration !== this.availabilityGeneration) {
      return;
    }

    await this.synchronizeBackendAvailability(true);
  }

  start(): void {
    if (!this.trackingEnabled) return;
    void this.logPermissionState();

    this.startHeartbeat();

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
        this.diagnostic('gps-watch-callback', {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
          timestampIso: new Date(position.timestamp).toISOString(),
          ageMs: Date.now() - position.timestamp,
        });
        if (!this.isValidPosition(position)) {
          const message = 'The browser reported an invalid GPS location.';
          this.errorMessage.set(message);
          this.notifyGpsFailure(message);
          return;
        }
        if (!this.isFreshGpsFix(position)) {
          const message = 'The latest GPS fix is stale.';
          this.errorMessage.set(message);
          this.status.set('error');
          this.statusMessage.set(message);
          void this.goOffline();
          return;
        }
        if (!this.isAcceptableAccuracy(position)) {
          const message = `The reported GPS accuracy is too poor (${position.coords.accuracy} metres).`;
          this.errorMessage.set(message);
          this.status.set('error');
          this.statusMessage.set(message);
          void this.goOffline();
          this.diagnostic('gps-accuracy-rejected', {
            accuracy: position.coords.accuracy,
            maxAccuracy: this.GPS_MAX_ACCEPTABLE_ACCURACY_METERS,
          });
          return;
        }

        this.lastGpsFailureMessage = '';
        this.staleWarningShown = false;
        this.errorMessage.set('');
        this.setLatestGpsPosition(position);
        const { latitude, longitude } = position.coords;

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
          this.reportLocation(position, this.availabilityGeneration);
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
          void this.goOffline();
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
        maximumAge: 0,
        timeout: 20000,
      }
    );
    if (this.watchId !== null) {
      this.status.set('tracking');
      this.statusMessage.set('GPS tracking active.');
    }
  }

  async synchronizeBackendAvailability(isAvailable: boolean): Promise<boolean> {
    if (
      this.recoveryRequestInProgress ||
      this.offlineRequestInProgress ||
      this.onlineRequestInProgress
    ) {
      return false;
    }

    if (!isAvailable) {
      this.availabilityGeneration += 1;
      this.stop();
      return true;
    }

    this.recoveryRequestInProgress = true;
    const requestGeneration = ++this.availabilityGeneration;
    this.trackingEnabled = true;
    this.errorMessage.set('');
    this.status.set('requesting');
    this.statusMessage.set('Checking your GPS location...');

    try {
      const position = await this.getCurrentPosition();
      if (
        this.destroyed ||
        !this.trackingEnabled ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return false;
      }
      if (!this.isFreshGpsFix(position)) {
        throw new Error('A recent GPS location is required for live tracking.');
      }
      if (!this.isAcceptableAccuracy(position)) {
        throw new Error(
          `The reported GPS accuracy is too poor (${position.coords.accuracy} metres).`
        );
      }

      this.setLatestGpsPosition(position);
      this.statusMessage.set('Saving your location...');
      const response = await firstValueFrom(
        this.delivery.updateLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        })
      );

      if (
        this.destroyed ||
        !this.trackingEnabled ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return false;
      }
      if (!response.success) {
        const message = response.message || 'Unable to confirm live GPS tracking.';
        this.errorMessage.set(message);
        this.status.set('error');
        this.statusMessage.set(message);
        this.lastLocationUpdateFailure = message;
        this.startHeartbeat();
        this.startStaleLocationCheck();
        return false;
      }

      this.lastLatitude = position.coords.latitude;
      this.lastLongitude = position.coords.longitude;
      this.lastSentAt = Date.now();
      this.markLocationReported();
      this.lastLocationUpdateFailure = '';
      this.errorMessage.set('');
      this.status.set('tracking');
      this.statusMessage.set('Online. GPS tracking is active.');
      this.startStaleLocationCheck();
      this.start();
      return true;
    } catch (error: unknown) {
      if (
        this.destroyed ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return false;
      }

      const message = error instanceof HttpErrorResponse
        ? this.toast.fromHttpError(error, 'Unable to confirm live GPS tracking.')
        : error instanceof Error
          ? error.message
          : 'Unable to confirm live GPS tracking.';
      this.errorMessage.set(message);
      this.status.set('error');
      this.statusMessage.set(message);
      this.lastLocationUpdateFailure = message;
      this.startHeartbeat();
      this.startStaleLocationCheck();
      return false;
    } finally {
      this.recoveryRequestInProgress = false;
    }
  }

  async goOnline(): Promise<boolean> {
    if (
      this.onlineRequestInProgress ||
      this.offlineRequestInProgress ||
      this.recoveryRequestInProgress
    ) {
      return false;
    }

    const requestGeneration = ++this.availabilityGeneration;
    this.onlineRequestInProgress = true;
    this.lastGpsFailureMessage = '';
    this.trackingEnabled = true;
    this.errorMessage.set('');
    this.status.set('requesting');
    this.statusMessage.set('Getting your current location...');
    let availabilityRequestStarted = false;

    try {
      const position = await this.getCurrentPosition();
      if (
        this.destroyed ||
        !this.trackingEnabled ||
        requestGeneration !== this.availabilityGeneration
      ) {
        return false;
      }

      if (!this.isValidPosition(position)) {
        throw new Error('A valid GPS location is required before going online.');
      }
      if (!this.isFreshGpsFix(position)) {
        throw new Error('A recent GPS location is required before going online.');
      }
      if (!this.isAcceptableAccuracy(position)) {
        throw new Error(
          `The reported GPS accuracy is too poor (${position.coords.accuracy} metres).`
        );
      }

      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;

      this.setPosition(position);
      this.statusMessage.set('Saving your location...');

      // Save the initial GPS coordinates before confirming online status.
      availabilityRequestStarted = true;
      const response = await firstValueFrom(
        this.delivery.updateAvailability(true, {
          latitude,
          longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        })
      );
      if (
        this.destroyed ||
        !this.trackingEnabled ||
        requestGeneration !== this.availabilityGeneration
      ) {
        const offlineResponse = await firstValueFrom(
          this.delivery.updateAvailability(false)
        );
        if (!offlineResponse.success) {
          throw new Error(
            offlineResponse.message || 'Unable to confirm offline status.'
          );
        }
        return false;
      }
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
      this.markLocationReported();
      this.setLatestGpsPosition(position);
      this.lastLocationUpdateFailure = '';

      this.trackingEnabled = true;
      this.status.set('tracking');
      this.statusMessage.set('Online. GPS tracking is active.');
      this.startStaleLocationCheck();

      this.start();

      return true;
    } catch (error: unknown) {
      const requestWasSuperseded =
        requestGeneration !== this.availabilityGeneration;

      if (requestWasSuperseded || this.destroyed) return false;

      if (
        availabilityRequestStarted &&
        (!(error instanceof HttpErrorResponse) ||
          error.status === 0 ||
          error.status >= 500)
      ) {
        try {
          const profile = await firstValueFrom(this.delivery.getProfile());
          if (Number(profile.data?.is_available) === 1) {
            this.onlineRequestInProgress = false;
            return await this.synchronizeBackendAvailability(true);
          }
        } catch {
          // Preserve the original availability failure and keep tracking stopped.
        }
      }

      this.stop();

      const locationErrorCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? (error as { code?: unknown }).code
          : undefined;
      const message = locationErrorCode === 1
        ? 'Location permission is required before going online.'
        : error instanceof HttpErrorResponse
          ? this.toast.fromHttpError(error, 'Unable to go online. Please try again.')
          : error instanceof Error
            ? error.message
            : 'Unable to go online. Please check your GPS and try again.';
      this.errorMessage.set(message);
      this.status.set(
        locationErrorCode === 1 || message.toLowerCase().includes('permission')
          ? 'denied'
          : 'error'
      );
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
    this.availabilityGeneration += 1;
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
      const ambiguousResult =
        !(error instanceof HttpErrorResponse) ||
        error.status === 0 ||
        error.status >= 500;
      if (ambiguousResult) {
        try {
          const retryResponse = await firstValueFrom(
            this.delivery.updateAvailability(false)
          );
          if (retryResponse.success) return true;

          const message =
            retryResponse.message || 'The server rejected the offline confirmation.';
          if (wasTracking) {
            this.trackingEnabled = true;
            this.status.set('tracking');
            this.statusMessage.set('GPS tracking active.');
            this.start();
          }
          this.errorMessage.set(message);
          return false;
        } catch {
          const message =
            'Unable to confirm offline status. GPS tracking is stopped; check your availability before continuing.';
          this.errorMessage.set(message);
          this.status.set('error');
          this.statusMessage.set(message);
          this.notifyGpsFailure(message);
          return false;
        }
      }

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
    this.latestGpsPosition = null;
    this.stopHeartbeat();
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
    this.availabilityGeneration += 1;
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
