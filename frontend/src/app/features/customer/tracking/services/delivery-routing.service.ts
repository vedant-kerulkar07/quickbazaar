import { HttpBackend, HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, throwError, timeout } from 'rxjs';

import type { DeliveryMapCoordinate } from '../components/delivery-map/delivery-map';

export interface RoadRoute {
  coordinates: DeliveryMapCoordinate[];
  distanceMeters: number;
}

@Injectable({ providedIn: 'root' })
export class DeliveryRoutingService {
  private readonly http = new HttpClient(inject(HttpBackend));
  readonly routingUrl =
    (globalThis as typeof globalThis & {
      QUICKBAZAAR_ROUTING_URL?: string;
    }).QUICKBAZAAR_ROUTING_URL ||
    'https://router.project-osrm.org/route/v1/driving';

  getRoadRoute(
    origin: DeliveryMapCoordinate,
    destination: DeliveryMapCoordinate
  ): Observable<RoadRoute> {
    if (!this.isValidCoordinate(origin) || !this.isValidCoordinate(destination)) {
      return throwError(() => new Error('A valid route origin and destination are required.'));
    }

    const url = [
      this.routingUrl.replace(/\/+$/, ''),
      `${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`,
    ].join('/');

    return this.http.get<unknown>(url, {
      params: {
        overview: 'full',
        geometries: 'geojson',
        steps: 'false',
      },
    }).pipe(
      timeout({ first: 10_000 }),
      map((response) => this.parseRoadRoute(response, origin, destination)),
    );
  }

  private parseRoadRoute(
    response: unknown,
    origin: DeliveryMapCoordinate,
    destination: DeliveryMapCoordinate
  ): RoadRoute {
    if (!this.isRecord(response) || response['code'] !== 'Ok') {
      throw new Error('The routing service did not return a road route.');
    }
    const routes = response['routes'];
    const route = Array.isArray(routes) ? routes[0] : null;
    if (!this.isRecord(route)) {
      throw new Error('The routing service did not return a road route.');
    }

    const distanceMeters = route['distance'];
    const geometry = route['geometry'];
    if (
      !Number.isFinite(distanceMeters) ||
      Number(distanceMeters) < 0 ||
      !this.isRecord(geometry) ||
      geometry['type'] !== 'LineString' ||
      !Array.isArray(geometry['coordinates'])
    ) {
      throw new Error('The routing service returned invalid route data.');
    }

    const coordinates: DeliveryMapCoordinate[] = [];
    for (const point of geometry['coordinates']) {
      if (
        !Array.isArray(point) ||
        point.length < 2 ||
        typeof point[0] !== 'number' ||
        typeof point[1] !== 'number' ||
        !Number.isFinite(point[0]) ||
        !Number.isFinite(point[1])
      ) {
        throw new Error('The routing service returned invalid route geometry.');
      }
      const longitude = point[0];
      const latitude = point[1];
      const coordinate = { latitude, longitude };
      if (!this.isValidCoordinate(coordinate)) {
        throw new Error('The routing service returned invalid route geometry.');
      }
      coordinates.push(coordinate);
    }

    if (coordinates.length < 2) {
      throw new Error('The routing service returned an incomplete road route.');
    }
    if (
      this.distanceMeters(coordinates[0], origin) > 1_000 ||
      this.distanceMeters(coordinates[coordinates.length - 1], destination) > 1_000
    ) {
      throw new Error('The routing service returned a route for different endpoints.');
    }

    return {
      coordinates,
      distanceMeters: Number(distanceMeters),
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  private isValidCoordinate(
    coordinate: DeliveryMapCoordinate
  ): boolean {
    return (
      Number.isFinite(coordinate.latitude) &&
      coordinate.latitude >= -90 &&
      coordinate.latitude <= 90 &&
      Number.isFinite(coordinate.longitude) &&
      coordinate.longitude >= -180 &&
      coordinate.longitude <= 180
    );
  }

  private distanceMeters(
    first: DeliveryMapCoordinate,
    second: DeliveryMapCoordinate
  ): number {
    const radians = (degrees: number) => degrees * Math.PI / 180;
    const latitudeDelta = radians(second.latitude - first.latitude);
    const longitudeDelta = radians(second.longitude - first.longitude);
    const value =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(radians(first.latitude)) *
        Math.cos(radians(second.latitude)) *
        Math.sin(longitudeDelta / 2) ** 2;
    return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }
}
