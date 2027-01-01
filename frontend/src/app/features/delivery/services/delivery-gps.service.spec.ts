import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { DeliveryGpsService } from './delivery-gps.service';
import { DeliveryService } from './delivery.service';

describe('DeliveryGpsService', () => {
  let service: DeliveryGpsService;
  let watchPositionCalls: number;
  let clearWatchCalls: number[];
  let availabilityResponse: { success: boolean; message?: string };
  let deliveryService: {
    getProfile: ReturnType<typeof vi.fn>;
    updateLocation: ReturnType<typeof vi.fn>;
    updateAvailability: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    watchPositionCalls = 0;
    clearWatchCalls = [];
    availabilityResponse = { success: true };
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    deliveryService = {
      getProfile: vi.fn(() => of({
        success: true,
        data: { is_available: 0 },
      })),
      updateLocation: vi.fn(() => of({ success: true })),
      updateAvailability: vi.fn(() => of(availabilityResponse)),
    };

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => {
          watchPositionCalls++;
          return watchPositionCalls;
        },
        clearWatch: (id: number) => clearWatchCalls.push(id),
        getCurrentPosition: (
          success: PositionCallback
        ) => success({
          coords: {
            latitude: 18.5204,
            longitude: 73.8567,
            accuracy: 20,
          },
          timestamp: Date.now(),
        } as GeolocationPosition),
      },
    });

    TestBed.configureTestingModule({
      providers: [
        DeliveryGpsService,
        {
          provide: DeliveryService,
          useValue: deliveryService,
        },
      ],
    });

    service = TestBed.inject(DeliveryGpsService);
  });

  afterEach(() => {
    service.destroy();
    vi.useRealTimers();
  });

  it('does not create a watcher before going online', () => {
    service.start();
    expect(watchPositionCalls).toBe(0);
  });

  it('creates only one watcher and clears it on offline stop', async () => {
    await service.goOnline();
    service.start();
    service.start();

    expect(watchPositionCalls).toBe(1);

    await service.goOffline();
    expect(clearWatchCalls).toContain(1);
  });

  it('stops tracking on destroy', async () => {
    await service.goOnline();
    service.destroy();

    expect(clearWatchCalls).toContain(1);
  });

  it('does not report online when the backend rejects availability in a success-shaped response', async () => {
    availabilityResponse = {
      success: false,
      message: 'A current location is required.',
    };

    const wentOnline = await service.goOnline();

    expect(wentOnline).toBe(false);
    expect(service.status()).toBe('error');
    expect(service.statusMessage()).toBe('A current location is required.');
    expect(service.errorMessage()).toBe('A current location is required.');
  });

  it('does not send a compensating Go Offline after an ambiguous Go Online response', async () => {
    deliveryService.updateAvailability
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));

    expect(await service.goOnline()).toBe(false);
    expect(deliveryService.updateAvailability).toHaveBeenCalledWith(true, {
      latitude: 18.5204,
      longitude: 73.8567,
      accuracy: 20,
      timestamp: expect.any(Number),
    });
    expect(deliveryService.updateAvailability).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe('error');
  });

  it('retries Go Offline after an ambiguous response and confirms the committed state', async () => {
    expect(await service.goOnline()).toBe(true);
    deliveryService.updateAvailability.mockClear();
    deliveryService.updateAvailability
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValueOnce(of({ success: true }));

    expect(await service.goOffline()).toBe(true);
    expect(deliveryService.updateAvailability).toHaveBeenCalledTimes(2);
    expect(deliveryService.updateAvailability).toHaveBeenNthCalledWith(1, false);
    expect(deliveryService.updateAvailability).toHaveBeenNthCalledWith(2, false);
    expect(service.status()).toBe('inactive');
  });

  it('sends the actual Ahilyanagar GPS fix and its timestamp before showing tracking active', async () => {
    const gpsTimestamp = Date.now();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => 1,
        clearWatch: () => {},
        getCurrentPosition: (success: PositionCallback) => success({
          coords: {
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 12,
          },
          timestamp: gpsTimestamp,
        } as GeolocationPosition),
      },
    });

    expect(await service.goOnline()).toBe(true);

    expect(deliveryService.updateAvailability).toHaveBeenCalledWith(true, {
      latitude: 19.092952,
      longitude: 74.7493451,
      accuracy: 12,
      timestamp: gpsTimestamp,
    });
    expect(service.hasFreshLocation()).toBe(true);
    expect(service.latitude()).toBe(19.092952);
    expect(service.longitude()).toBe(74.7493451);
  });

  it('rejects an unusably coarse 50000 metre GPS fix before going online', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => 1,
        clearWatch: () => {},
        getCurrentPosition: (success: PositionCallback) => success({
          coords: {
            latitude: 18.5044,
            longitude: 73.9136,
            accuracy: 50000,
          },
          timestamp: Date.now(),
        } as GeolocationPosition),
      },
    });

    expect(await service.goOnline()).toBe(false);
    expect(deliveryService.updateAvailability).not.toHaveBeenCalled();
    expect(service.status()).toBe('error');
    expect(service.errorMessage()).toContain('too poor');
  });

  it('accepts a GPS fix at the 5000 metre accuracy boundary', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => 1,
        clearWatch: () => {},
        getCurrentPosition: (success: PositionCallback) => success({
          coords: {
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 5000,
          },
          timestamp: Date.now(),
        } as GeolocationPosition),
      },
    });

    expect(await service.goOnline()).toBe(true);
    expect(deliveryService.updateAvailability).toHaveBeenCalledWith(true, {
      latitude: 19.092952,
      longitude: 74.7493451,
      accuracy: 5000,
      timestamp: expect.any(Number),
    });
  });

  it('invalidates backend availability when a watch fix becomes unusably coarse', async () => {
    let positionCallback: PositionCallback | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: (success: PositionCallback) => {
          positionCallback = success;
          return 1;
        },
        clearWatch: () => {},
        getCurrentPosition: (success: PositionCallback) => success({
          coords: {
            latitude: 19.092952,
            longitude: 74.7493451,
            accuracy: 20,
          },
          timestamp: Date.now(),
        } as GeolocationPosition),
      },
    });

    expect(await service.goOnline()).toBe(true);
    positionCallback?.({
      coords: {
        latitude: 19.092952,
        longitude: 74.7493451,
        accuracy: 50000,
      },
      timestamp: Date.now(),
    } as GeolocationPosition);
    await Promise.resolve();

    expect(deliveryService.updateAvailability).toHaveBeenCalledWith(false);
    expect(service.status()).toBe('inactive');
  });

  it('handles permission denial without attempting a location API update', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => 1,
        clearWatch: () => {},
        getCurrentPosition: (
          _success: PositionCallback,
          error: PositionErrorCallback
        ) => error({
          code: 1,
          message: 'Permission denied',
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError),
      },
    });

    expect(await service.goOnline()).toBe(false);
    expect(deliveryService.updateAvailability).not.toHaveBeenCalled();
    expect(service.status()).toBe('denied');
  });

  it('does not send an online request if offline is requested while GPS is pending', async () => {
    let providePosition: PositionCallback | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => {
          watchPositionCalls++;
          return watchPositionCalls;
        },
        clearWatch: (id: number) => clearWatchCalls.push(id),
        getCurrentPosition: (success: PositionCallback) => {
          providePosition = success;
        },
      },
    });

    const onlineRequest = service.goOnline();
    expect(await service.goOffline()).toBe(true);

    providePosition?.({
      coords: {
        latitude: 18.5204,
        longitude: 73.8567,
        accuracy: 20,
      },
      timestamp: Date.now(),
    } as GeolocationPosition);

    expect(await onlineRequest).toBe(false);
    expect(deliveryService.updateAvailability).toHaveBeenCalledTimes(1);
    expect(deliveryService.updateAvailability).toHaveBeenCalledWith(false);
    expect(watchPositionCalls).toBe(0);
  });

  it('does not consider a stale GPS confirmation active', () => {
    service.status.set('tracking');
    service.latitude.set(19.092952);
    service.longitude.set(74.7493451);
    service.updatedAt.set(Date.now() - 121_000);

    expect(service.hasFreshLocation()).toBe(false);
    expect(service.stale()).toBe(true);
  });

  it('reports stationary GPS fixes every 30 seconds', async () => {
    vi.useFakeTimers();

    expect(await service.goOnline()).toBe(true);
    deliveryService.updateLocation.mockClear();

    await vi.advanceTimersByTimeAsync(30_000);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(2);
  });

  it('stops the stationary heartbeat when going offline', async () => {
    vi.useFakeTimers();

    expect(await service.goOnline()).toBe(true);
    deliveryService.updateLocation.mockClear();
    expect(await service.goOffline()).toBe(true);

    await vi.advanceTimersByTimeAsync(90_000);
    expect(deliveryService.updateLocation).not.toHaveBeenCalled();
  });

  it('uses only one heartbeat timer across repeated starts', async () => {
    vi.useFakeTimers();

    expect(await service.goOnline()).toBe(true);
    service.start();
    service.start();
    deliveryService.updateLocation.mockClear();

    await vi.advanceTimersByTimeAsync(30_000);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(1);
  });

  it('retries a later heartbeat after a location API failure', async () => {
    vi.useFakeTimers();
    deliveryService.updateLocation
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValueOnce(of({ success: true }));

    expect(await service.goOnline()).toBe(true);
    deliveryService.updateLocation.mockClear();
    deliveryService.updateLocation
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValueOnce(of({ success: true }));

    await vi.advanceTimersByTimeAsync(30_000);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(2);
  });

  it('does not report a stale GPS fix and does not update successful report time', async () => {
    vi.useFakeTimers();
    let getCurrentPositionCalls = 0;

    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: () => 1,
        clearWatch: () => {},
        getCurrentPosition: (
          success: PositionCallback,
          error: PositionErrorCallback
        ) => {
          getCurrentPositionCalls++;
          if (getCurrentPositionCalls === 1) {
            success({
              coords: {
                latitude: 18.5204,
                longitude: 73.8567,
                accuracy: 20,
              },
              timestamp: Date.now(),
            } as GeolocationPosition);
          } else {
            error({
              code: 3,
              message: 'GPS timeout',
              PERMISSION_DENIED: 1,
              POSITION_UNAVAILABLE: 2,
              TIMEOUT: 3,
            } as GeolocationPositionError);
          }
        },
      },
    });

    expect(await service.goOnline()).toBe(true);
    const successfulReportTime = service.updatedAt();
    deliveryService.updateLocation.mockClear();

    await vi.advanceTimersByTimeAsync(30_000);

    expect(deliveryService.updateLocation).not.toHaveBeenCalled();
    expect(service.updatedAt()).toBe(successfulReportTime);
  });

  it('reports changed watch coordinates and does not create a duplicate concurrent heartbeat request', async () => {
    vi.useFakeTimers();
    let positionCallback: PositionCallback | undefined;
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: (success: PositionCallback) => {
          positionCallback = success;
          return 1;
        },
        clearWatch: () => {},
        getCurrentPosition: (
          success: PositionCallback
        ) => success({
          coords: {
            latitude: 18.5204,
            longitude: 73.8567,
            accuracy: 20,
          },
          timestamp: Date.now(),
        } as GeolocationPosition),
      },
    });

    expect(await service.goOnline()).toBe(true);
    deliveryService.updateLocation.mockClear();
    await vi.advanceTimersByTimeAsync(5_001);

    positionCallback?.({
      coords: {
        latitude: 18.5304,
        longitude: 73.8667,
        accuracy: 18,
      },
      timestamp: Date.now(),
    } as GeolocationPosition);

    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(1);
  });

  it('clears the heartbeat timer when the service is destroyed', async () => {
    vi.useFakeTimers();

    expect(await service.goOnline()).toBe(true);
    deliveryService.updateLocation.mockClear();
    service.destroy();

    await vi.advanceTimersByTimeAsync(90_000);
    expect(deliveryService.updateLocation).not.toHaveBeenCalled();
  });

  it('synchronizes backend-online refresh through location reporting without calling Go Online', async () => {
    deliveryService.updateAvailability.mockClear();
    deliveryService.updateLocation.mockClear();

    expect(await service.synchronizeBackendAvailability(true)).toBe(true);

    expect(deliveryService.updateAvailability).not.toHaveBeenCalled();
    expect(deliveryService.updateLocation).toHaveBeenCalledWith({
      latitude: 18.5204,
      longitude: 73.8567,
      accuracy: 20,
      timestamp: expect.any(Number),
    });
    expect(service.hasFreshLocation()).toBe(true);
  });

  it('initializes refresh while backend-offline without starting GPS', async () => {
    expect(await service.synchronizeBackendAvailability(false)).toBe(true);

    expect(service.status()).toBe('inactive');
    expect(service.hasFreshLocation()).toBe(false);
    expect(deliveryService.updateLocation).not.toHaveBeenCalled();
  });

  it('reconciles an ambiguous Go Online response with backend profile without compensating offline', async () => {
    deliveryService.getProfile.mockReturnValueOnce(of({
      success: true,
      data: { is_available: 1 },
    }));
    deliveryService.updateAvailability
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    deliveryService.updateLocation.mockClear();

    expect(await service.goOnline()).toBe(true);

    expect(deliveryService.updateAvailability).toHaveBeenCalledTimes(1);
    expect(deliveryService.updateLocation).toHaveBeenCalledTimes(1);
  });
});
