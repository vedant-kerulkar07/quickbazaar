import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DeliveryGpsService } from './delivery-gps.service';
import { DeliveryService } from './delivery.service';

describe('DeliveryGpsService', () => {
  let service: DeliveryGpsService;
  let watchPositionCalls: number;
  let clearWatchCalls: number[];

  beforeEach(() => {
    watchPositionCalls = 0;
    clearWatchCalls = [];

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
          useValue: {
            updateLocation: () => of({ success: true }),
            updateAvailability: () => of({ success: true }),
          },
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

  it('creates only one watcher and clears it on offline stop', () => {
    service.goOnline();
    service.start();
    service.start();

    expect(watchPositionCalls).toBe(1);

    service.goOffline();
    expect(clearWatchCalls).toContain(1);
  });

  it('stops tracking on destroy', () => {
    service.goOnline();
    service.destroy();

    expect(clearWatchCalls).toContain(1);
  });
});
