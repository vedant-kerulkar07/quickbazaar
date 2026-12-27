import { HttpBackend, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { DeliveryRoutingService } from './delivery-routing.service';

describe('DeliveryRoutingService', () => {
  let service: DeliveryRoutingService;
  let responseBody: unknown;
  let handledRequest: HttpRequest<unknown> | undefined;

  beforeEach(() => {
    responseBody = {
      code: 'Ok',
      routes: [{
        distance: 3200,
        duration: 600,
        geometry: {
          type: 'LineString',
          coordinates: [
            [74.76, 19.105],
            [74.755, 19.108],
            [74.7512, 19.1108],
            [74.7508, 19.1111],
          ],
        },
      }],
    };
    handledRequest = undefined;
    TestBed.configureTestingModule({
      providers: [
        DeliveryRoutingService,
        {
          provide: HttpBackend,
          useValue: {
            handle: (request: HttpRequest<unknown>) => {
              handledRequest = request;
              return of(new HttpResponse({ body: responseBody }));
            },
          },
        },
      ],
    });
    service = TestBed.inject(DeliveryRoutingService);
  });

  it('requests OSRM using longitude-first endpoints and returns validated road geometry', async () => {
    const route = await firstValueFrom(service.getRoadRoute(
      { latitude: 19.105, longitude: 74.76 },
      { latitude: 19.1111, longitude: 74.7508 },
    ));

    expect(handledRequest?.url).toContain(
      '/74.76,19.105;74.7508,19.1111'
    );
    expect(handledRequest?.params.get('geometries')).toBe('geojson');
    expect(route).toEqual({
      coordinates: [
        { latitude: 19.105, longitude: 74.76 },
        { latitude: 19.108, longitude: 74.755 },
        { latitude: 19.1108, longitude: 74.7512 },
        { latitude: 19.1111, longitude: 74.7508 },
      ],
      distanceMeters: 3200,
    });
  });

  it('rejects unavailable or invalid routing responses for the map fallback', async () => {
    responseBody = { code: 'NoRoute', routes: [] };

    await expect(firstValueFrom(service.getRoadRoute(
      { latitude: 19.105, longitude: 74.76 },
      { latitude: 19.1111, longitude: 74.7508 },
    ))).rejects.toThrow('The routing service did not return a road route.');
  });

  it('rejects road geometry whose endpoints do not match the requested locations', async () => {
    responseBody = {
      code: 'Ok',
      routes: [{
        distance: 3200,
        geometry: {
          type: 'LineString',
          coordinates: [
            [73.8567, 18.5204],
            [73.8241, 18.5255],
          ],
        },
      }],
    };

    await expect(firstValueFrom(service.getRoadRoute(
      { latitude: 19.105, longitude: 74.76 },
      { latitude: 19.1111, longitude: 74.7508 },
    ))).rejects.toThrow('The routing service returned a route for different endpoints.');
  });

  it('does not request a route for invalid coordinates', async () => {
    await expect(firstValueFrom(service.getRoadRoute(
      { latitude: 91, longitude: 74.76 },
      { latitude: 19.1111, longitude: 74.7508 },
    ))).rejects.toThrow('A valid route origin and destination are required.');
    expect(handledRequest).toBeUndefined();
  });
});
