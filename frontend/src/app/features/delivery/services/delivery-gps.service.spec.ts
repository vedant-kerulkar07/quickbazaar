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

  afterEach(() => service.destroy());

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

  it('sends an offline compensation after an ambiguous Go Online response', async () => {
    deliveryService.updateAvailability
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })))
      .mockReturnValueOnce(of({ success: true }));

    expect(await service.goOnline()).toBe(false);
    expect(deliveryService.updateAvailability).toHaveBeenNthCalledWith(1, true, {
      latitude: 18.5204,
      longitude: 73.8567,
      accuracy: 20,
      timestamp: expect.any(Number),
    });
    expect(deliveryService.updateAvailability).toHaveBeenNthCalledWith(2, false);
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
});
