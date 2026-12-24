import { HttpBackend, HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface ReverseGeocodeAddress {
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  display_name: string;
}

@Injectable({ providedIn: 'root' })
export class LocationService {
  // Bypasses Angular interceptors. Nominatim requests must not include
  // authentication cookies or credentials.
  private readonly http = new HttpClient(inject(HttpBackend));

  private readonly reverseCache = new Map<string, ReverseGeocodeAddress>();
  private readonly searchCache = new Map<string, Coordinates>();

  private queueTail: Promise<unknown> = Promise.resolve();
  private lastRequestAt = 0;

  readonly geocodeUrl =
    (globalThis as typeof globalThis & {
      QUICKBAZAAR_NOMINATIM_URL?: string;
    }).QUICKBAZAAR_NOMINATIM_URL || 'https://nominatim.openstreetmap.org';

  getBrowserLocation(): Promise<Coordinates> {
    if (!navigator.geolocation) {
      return Promise.reject(new Error('Browser geolocation is unavailable.'));
    }

    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const accuracy = position.coords.accuracy;

          if (Number.isFinite(accuracy) && accuracy > 1000) {
            reject(new Error('The browser reported an insufficiently accurate location.'));
            return;
          }

          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) {
            reject(new Error('Location permission was denied. Select a point on the map or enter an address instead.'));
          } else if (error.code === error.TIMEOUT) {
            reject(new Error('The location request timed out. Try again or select a point manually.'));
          } else {
            reject(new Error('The browser could not determine your location.'));
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 30000,
          timeout: 15000,
        }
      );
    });
  }

  async reverseGeocode(coordinates: Coordinates): Promise<ReverseGeocodeAddress> {
    if (!this.isValidCoordinates(coordinates)) {
      throw new Error('Invalid coordinates.');
    }

    const key = `${coordinates.latitude.toFixed(6)},${coordinates.longitude.toFixed(6)}`;
    const cached = this.reverseCache.get(key);

    if (cached) return cached;

    const response = await this.enqueue(() =>
      firstValueFrom(
        this.http.get<{
          display_name?: string;
          address?: Record<string, string | undefined>;
        }>(`${this.geocodeUrl}/reverse`, {
          params: {
            format: 'jsonv2',
            lat: String(coordinates.latitude),
            lon: String(coordinates.longitude),
            addressdetails: '1',
          },
        })
      )
    );

    const address = response.address || {};

    const result: ReverseGeocodeAddress = {
      address_line: [
        address['house_number'],
        address['road'] || address['pedestrian'] || address['neighbourhood'],
      ].filter(Boolean).join(' ').trim(),
      city:
        address['city'] ||
        address['town'] ||
        address['village'] ||
        address['municipality'] ||
        '',
      state: address['state'] || address['state_district'] || '',
      postal_code: address['postcode'] || '',
      display_name: response.display_name || '',
    };

    this.reverseCache.set(key, result);
    return result;
  }

  async searchAddress(query: string): Promise<Coordinates | null> {
    const normalized = query.trim();

    if (normalized.length < 3) return null;

    const cacheKey = normalized.toLowerCase();
    const cached = this.searchCache.get(cacheKey);

    if (cached) return cached;

    const response = await this.enqueue(() =>
      firstValueFrom(
        this.http.get<Array<{ lat: string; lon: string }>>(
          `${this.geocodeUrl}/search`,
          {
            params: {
              format: 'jsonv2',
              q: normalized,
              limit: '1',
              addressdetails: '1',
            },
          }
        )
      )
    );

    if (!response.length) return null;

    const coordinates = {
      latitude: Number(response[0].lat),
      longitude: Number(response[0].lon),
    };

    if (!this.isValidCoordinates(coordinates)) return null;

    this.searchCache.set(cacheKey, coordinates);

    return coordinates;
  }

  isValidCoordinates(coordinates: Coordinates): boolean {
    return (
      Number.isFinite(coordinates.latitude) &&
      coordinates.latitude >= -90 &&
      coordinates.latitude <= 90 &&
      Number.isFinite(coordinates.longitude) &&
      coordinates.longitude >= -180 &&
      coordinates.longitude <= 180
    );
  }

  private enqueue<T>(request: () => Promise<T>): Promise<T> {
    const run = this.queueTail.then(async () => {
      const elapsed = Date.now() - this.lastRequestAt;

      if (elapsed < 1100) {
        await new Promise(resolve =>
          setTimeout(resolve, 1100 - elapsed)
        );
      }

      this.lastRequestAt = Date.now();

      try {
        return await request();
      } catch (error: unknown) {
        const status = (error as { status?: number })?.status;

        if (status === 429) {
          throw new Error(
            'Address lookup was rate limited. Please wait a moment and try again.'
          );
        }

        throw new Error('Address lookup is temporarily unavailable.');
      }
    });

    this.queueTail = run.catch(() => undefined);

    return run;
  }
}
