import {
  Component,
  ElementRef,
  AfterViewInit,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { API_CONFIG } from '../../../../../core/config/api.config';

import {
  DeliveryRoutingService,
  RoadRoute,
} from '../../services/delivery-routing.service';
import * as L from 'leaflet';

export interface DeliveryMapCoordinate {
  latitude: number;
  longitude: number;
}

export type DeliveryMapRoute = 'shop' | 'customer';
export type DeliveryMapMode = 'customer' | 'partner';
export type DeliveryMapRouteStatus = 'loading' | 'road' | 'fallback' | 'unavailable';

export interface DeliveryMapMarkers {
  partner: DeliveryMapCoordinate | null;
  shop: DeliveryMapCoordinate | null;
  customer: DeliveryMapCoordinate | null;
}

const isValidCoordinate = (
  point: DeliveryMapCoordinate | null
): point is DeliveryMapCoordinate =>
  point !== null &&
  Number.isFinite(point.latitude) &&
  point.latitude >= -90 &&
  point.latitude <= 90 &&
  Number.isFinite(point.longitude) &&
  point.longitude >= -180 &&
  point.longitude <= 180;

export const getDeliveryRouteEndpoints = (
  partner: DeliveryMapCoordinate | null,
  shop: DeliveryMapCoordinate | null,
  customer: DeliveryMapCoordinate | null,
  route: DeliveryMapRoute,
): DeliveryMapCoordinate[] => {
  const destination = route === 'shop' ? shop : customer;
  return isValidCoordinate(partner) && isValidCoordinate(destination)
    ? [partner, destination]
    : [];
};

export const getDeliveryMapMarkers = (
  partner: DeliveryMapCoordinate | null,
  shop: DeliveryMapCoordinate | null,
  customer: DeliveryMapCoordinate | null,
  showAllStops: boolean,
  route: DeliveryMapRoute,
): DeliveryMapMarkers => ({
  partner: isValidCoordinate(partner) ? partner : null,
  shop: showAllStops || route === 'shop' ? (isValidCoordinate(shop) ? shop : null) : null,
  customer:
    showAllStops || route === 'customer'
      ? (isValidCoordinate(customer) ? customer : null)
      : null,
});

@Component({
  selector: 'app-delivery-map',
  standalone: true,
  template: `
    @if (tileUrl && !mapInitializationError()) {
      <div class="qb-delivery-map relative isolate h-[min(64dvh,760px)] min-h-[360px] w-full overflow-hidden rounded-3xl border border-[#DCE4D8] bg-[#E9EEE5] shadow-[0_16px_40px_rgba(18,59,50,0.12)] lg:min-h-[520px]">
        <div
          #mapElement
          class="absolute inset-0"
          role="application"
          aria-label="Interactive delivery map">
        </div>

        <div class="pointer-events-none absolute inset-x-3 top-3 z-[500] flex items-start justify-between gap-2 sm:inset-x-4 sm:top-4">
          <div class="pointer-events-auto max-w-[min(75%,24rem)] rounded-2xl border border-white/80 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur sm:px-4">
            <p class="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#718078]">
              {{ routeStatus() === 'road' ? 'Road route' : routeStatus() === 'fallback' ? 'Route preview' : routeStatus() === 'loading' ? 'Finding route' : 'Route unavailable' }}
            </p>
            <p class="mt-0.5 truncate text-xs font-bold text-[#123B32] sm:text-sm">
              @if (routeStatus() === 'road' && routeDistanceMeters() !== null) {
                {{ formatDistance(routeDistanceMeters()!) }} to {{ destinationLabel }}
              } @else if (routeStatus() === 'fallback') {
                Straight-line guide · not a road route
              } @else if (routeStatus() === 'loading') {
                Checking available roads…
              } @else {
                A live route is not available
              }
            </p>
          </div>

          <div class="pointer-events-auto flex shrink-0 flex-col gap-2">
            <button
              type="button"
              class="flex size-11 items-center justify-center rounded-2xl border border-white/80 bg-white/95 text-[#123B32] shadow-lg transition hover:bg-[#F4F7EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E97C4B]"
              (click)="recenter()"
              [attr.aria-label]="mode === 'partner' ? 'Center map on my current location' : 'Center map on delivery locations'"
              [attr.title]="mode === 'partner' ? 'Center on my location' : 'Center on delivery locations'">
              <svg viewBox="0 0 24 24" fill="none" class="size-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="7"/>
                <circle cx="12" cy="12" r="2"/>
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>
              </svg>
            </button>
            <button
              type="button"
              class="flex size-11 items-center justify-center rounded-2xl border border-white/80 bg-white/95 text-[#123B32] shadow-lg transition hover:bg-[#F4F7EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E97C4B]"
              (click)="zoomIn()"
              aria-label="Zoom in">
              <svg viewBox="0 0 24 24" fill="none" class="size-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14"/>
              </svg>
            </button>
            <button
              type="button"
              class="flex size-11 items-center justify-center rounded-2xl border border-white/80 bg-white/95 text-[#123B32] shadow-lg transition hover:bg-[#F4F7EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E97C4B]"
              (click)="zoomOut()"
              aria-label="Zoom out">
              <svg viewBox="0 0 24 24" fill="none" class="size-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M5 12h14"/>
              </svg>
            </button>
          </div>
        </div>

        @if (tileConfigurationError || tileLoadError() || usingFallbackTiles()) {
          <div
            class="pointer-events-none absolute inset-x-16 top-20 z-[500] mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xl border border-amber-200 bg-amber-50/95 px-4 py-2 text-center text-xs font-semibold text-amber-900 shadow-lg sm:text-sm"
            role="status"
            aria-live="polite">
            @if (tileConfigurationError) {
              {{ tileConfigurationError }}
            } @else if (usingFallbackTiles() && !tileLoadError()) {
              Map provider unavailable; switched to OpenStreetMap tiles.
            } @else {
              Map tiles are unavailable. Delivery locations and route data remain available.
            }
          </div>
        }

        <div class="pointer-events-none absolute inset-x-3 bottom-3 z-[500] flex flex-wrap gap-2 sm:inset-x-4 sm:bottom-4">
          @if (mode === 'partner') {
            <span class="map-legend-chip"><span class="map-legend-dot map-legend-dot--partner"></span> Your GPS</span>
            <span class="map-legend-chip"><span class="map-legend-dot map-legend-dot--destination"></span> Active destination</span>
          } @else {
            @if (routeStatus() === 'fallback') {
              <span class="map-legend-chip text-[#783D26]">Straight-line guide · not a road route</span>
            }
            <span class="map-legend-chip"><span class="map-legend-dot map-legend-dot--partner"></span> Delivery partner</span>
            <span class="map-legend-chip"><span class="map-legend-dot map-legend-dot--shop"></span> Shop pickup</span>
            <span class="map-legend-chip"><span class="map-legend-dot map-legend-dot--customer"></span> Your address</span>
          }
        </div>
      </div>
    } @else if (mapInitializationError()) {
      <div class="flex min-h-[360px] w-full items-center justify-center rounded-3xl border border-red-200 bg-red-50 p-6 text-center">
        <div>
          <p class="font-bold text-red-950">The delivery map could not be initialized</p>
          <p class="mt-2 text-sm text-red-900">{{ mapInitializationError() }}</p>
          <button type="button" class="mt-3 rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold text-red-950" (click)="retryMap()">
            Retry map
          </button>
        </div>
      </div>
    } @else {
      <div class="flex min-h-[360px] w-full items-center justify-center rounded-3xl border border-[var(--qb-border)] bg-[var(--qb-surface-muted)] p-6 text-center">
        <div>
          <p class="font-bold text-[var(--qb-ink)]">Interactive map could not be initialized</p>
          <p class="mt-2 text-sm text-[var(--qb-muted)]">Refresh the page to try again.</p>
        </div>
      </div>
    }
  `,
  styleUrl: './delivery-map.css',
})
export class DeliveryMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('mapElement') mapElement?: ElementRef<HTMLDivElement>;
  @Input() latitude: number | string | null = null;
  @Input() longitude: number | string | null = null;
  @Input() accuracyMeters: number | null = null;
  @Input() destinationLatitude: number | string | null = null;
  @Input() destinationLongitude: number | string | null = null;
  @Input() destinationLabel = 'Customer destination';
  @Input() shopLatitude: number | string | null = null;
  @Input() shopLongitude: number | string | null = null;
  @Input() routeTo: DeliveryMapRoute = 'customer';
  @Input() mode: DeliveryMapMode = 'customer';
  @Input() showAllStops = false;

  readonly tileUrl = API_CONFIG.mapTileUrl;
  readonly tileConfigurationError = API_CONFIG.mapTileConfigurationError;
  readonly tileLoadError = signal(false);
  readonly usingFallbackTiles = signal(false);
  readonly mapInitializationError = signal('');
  readonly routeStatus = signal<DeliveryMapRouteStatus>('unavailable');
  readonly routeDistanceMeters = signal<number | null>(null);

  private readonly routing = inject(DeliveryRoutingService);
  private map: import('leaflet').Map | null = null;
  private mapReady: Promise<void> | null = null;
  private partnerMarker: import('leaflet').Marker | null = null;
  private destinationMarker: import('leaflet').Marker | null = null;
  private shopMarker: import('leaflet').Marker | null = null;
  private customerMarker: import('leaflet').Marker | null = null;
  private partnerAccuracy: import('leaflet').Circle | null = null;
  private routeLine: import('leaflet').Polyline | null = null;
  private roadRoute: RoadRoute | null = null;
  private routingSubscription: Subscription | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private animationFrame: number | null = null;
  private destroyed = false;
  private lastViewportKey = '';
  private lastRouteDestinationKey = '';
  private lastRouteOrigin: DeliveryMapCoordinate | null = null;
  private lastRouteRequestAt = 0;
  private leafletReference: typeof import('leaflet') | null = null;
  private tileLayer: import('leaflet').TileLayer | null = null;

  ngAfterViewInit(): void {
    if (this.tileUrl) void this.updateMap();
  }

  ngOnChanges(_changes: SimpleChanges): void {
    if (this.tileUrl) void this.updateMap();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.routingSubscription?.unsubscribe();
    this.resizeObserver?.disconnect();
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
    this.map?.remove();
    this.map = null;
  }

  retryMap(): void {
    this.mapInitializationError.set('');
    this.mapReady = null;
    void this.updateMap();
  }

  recenter(): void {
    if (!this.map) return;
    const partner = this.coordinates(this.latitude, this.longitude);
    const destination = this.routeTo === 'shop'
      ? this.coordinates(this.shopLatitude, this.shopLongitude)
      : this.coordinates(this.destinationLatitude, this.destinationLongitude);
    const center = partner || destination;
    if (center) {
      this.map.setView([center.latitude, center.longitude], Math.max(this.map.getZoom(), 15));
      return;
    }

    const customer = this.coordinates(this.destinationLatitude, this.destinationLongitude);
    const shop = this.coordinates(this.shopLatitude, this.shopLongitude);
    const fallback = customer || shop;
    if (fallback) this.map.setView([fallback.latitude, fallback.longitude], 14);
  }

  zoomIn(): void {
    this.map?.zoomIn();
  }

  zoomOut(): void {
    this.map?.zoomOut();
  }

  formatDistance(distanceMeters: number): string {
    if (distanceMeters < 1000) return `${Math.round(distanceMeters)} m`;
    return `${(distanceMeters / 1000).toFixed(1)} km`;
  }

  private async updateMap(): Promise<void> {
    if (this.destroyed) return;
    try {
      if (!this.mapReady) {
        this.mapReady = this.initializeMap();
      }
      await this.mapReady;
    } catch (error: unknown) {
      const element = this.mapElement?.nativeElement;
      const rect = element?.getBoundingClientRect();
      console.error('[QuickBazaar delivery map initialization failed]', {
        stage: 'Map initialization',
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        containerAvailable: Boolean(element?.isConnected),
        containerWidth: rect?.width ?? 0,
        containerHeight: rect?.height ?? 0,
        leafletAvailable: typeof L?.map === 'function',
      });
      this.mapReady = null;
      this.mapInitializationError.set(
        'The map library could not be loaded. Refresh the page to try again.'
      );
      return;
    }
    if (!this.map) {
      this.mapReady = null;
      return;
    }
    if (this.destroyed || !this.map || !this.mapElement?.nativeElement.isConnected) return;

    const map = this.map;
    const partner = this.coordinates(this.latitude, this.longitude);
    const shop = this.coordinates(this.shopLatitude, this.shopLongitude);
    const customer = this.coordinates(this.destinationLatitude, this.destinationLongitude);
    const markers = getDeliveryMapMarkers(
      partner,
      shop,
      customer,
      this.showAllStops,
      this.routeTo,
    );

    this.updatePartnerMarker(L, markers.partner);
    this.updateShopMarker(L, markers.shop);
    this.updateCustomerMarker(L, markers.customer);
    this.updateAccuracyCircle(L, markers.partner);

    const endpoints = getDeliveryRouteEndpoints(
      markers.partner,
      shop,
      customer,
      this.routeTo,
    );
    this.updateRouting(endpoints);
    void this.renderRouteLine();

    const points = [
      markers.partner,
      markers.shop,
      markers.customer,
    ].filter(isValidCoordinate);
    const fixedPoints = [markers.shop, markers.customer].filter(isValidCoordinate);
    const viewportKey = `${this.routeTo}:${this.showAllStops}:${fixedPoints
      .map((point) => `${point.latitude.toFixed(5)},${point.longitude.toFixed(5)}`)
      .join('|')}`;
    if (points.length && viewportKey !== this.lastViewportKey) {
      this.lastViewportKey = viewportKey;
      if (points.length === 1) {
        map.setView([points[0].latitude, points[0].longitude], 15);
      } else {
        map.fitBounds(
          L.latLngBounds(points.map((point) => [point.latitude, point.longitude])),
          { padding: [72, 72], maxZoom: 15 },
        );
      }
    }
    window.setTimeout(() => {
      if (!this.destroyed) this.map?.invalidateSize();
    }, 0);
  }

  private async initializeMap(): Promise<void> {
    let stage = 'Leaflet availability';
    let element: HTMLDivElement | null | undefined;

    console.info('[QuickBazaar delivery map] initializing', {
      stage,
      leafletAvailable: typeof L?.map === 'function',
    });

    try {
      this.leafletReference = L;
      if (this.destroyed) return;
      if (typeof L?.map !== 'function') {
        throw new Error('Leaflet export does not provide map().');
      }
      await Promise.resolve();
      stage = 'Container validation';
      console.info('[QuickBazaar delivery map] stage', { stage });
      element = this.mapElement?.nativeElement;
      if (!element) {
        throw new Error('Map container is unavailable after Angular view initialization.');
      }
      const rect = element.getBoundingClientRect();
      console.info('[QuickBazaar delivery map] container', {
        stage,
        connected: element.isConnected,
        width: rect.width,
        height: rect.height,
      });
      if (this.map) {
        this.map.invalidateSize();
        console.info('[QuickBazaar delivery map] reused existing instance');
        return;
      }

      stage = 'Leaflet map creation';
      console.info('[QuickBazaar delivery map] stage', { stage });
      this.map = L.map(element, { zoomControl: false, scrollWheelZoom: false });
      stage = 'Tile layer initialization';
      console.info('[QuickBazaar delivery map] stage', { stage });
      this.addTileLayer(L, this.tileUrl);
      stage = 'Resize observer initialization';
      console.info('[QuickBazaar delivery map] stage', { stage });
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
        this.resizeObserver.observe(element);
      }
      console.info('[QuickBazaar delivery map] initialized');
    } catch (error: unknown) {
      const rect = element?.getBoundingClientRect();
      console.error('[QuickBazaar delivery map initialization failed]', {
        stage,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        containerAvailable: Boolean(element?.isConnected),
        containerWidth: rect?.width ?? 0,
        containerHeight: rect?.height ?? 0,
        leafletAvailable: typeof L?.map === 'function',
      });
      throw error;
    }
  }

  private addTileLayer(
    L: typeof import('leaflet'),
    url: string
  ): void {
    if (!this.map) return;
    const tiles = L.tileLayer(url, {
      maxZoom: 19,
      attribution: url === API_CONFIG.mapTileFallbackUrl
        ? API_CONFIG.mapTileFallbackAttribution
        : API_CONFIG.mapTileAttribution,
    });
    this.tileLayer = tiles;
    tiles.on('tileerror', () => {
      if (this.destroyed || this.tileLayer !== tiles) return;
      if (
        !this.usingFallbackTiles() &&
        this.tileUrl !== API_CONFIG.mapTileFallbackUrl
      ) {
        this.usingFallbackTiles.set(true);
        this.tileLoadError.set(false);
        this.map?.removeLayer(tiles);
        this.addTileLayer(L, API_CONFIG.mapTileFallbackUrl);
        return;
      }
      this.tileLoadError.set(true);
    });
    tiles.on('tileload', () => {
      if (!this.destroyed && this.tileLayer === tiles) {
        this.tileLoadError.set(false);
      }
    });
    tiles.addTo(this.map);
  }

  private updatePartnerMarker(
    L: typeof import('leaflet'),
    coordinate: DeliveryMapCoordinate | null
  ): void {
    if (!this.map || !coordinate) {
      this.partnerMarker?.remove();
      this.partnerMarker = null;
      return;
    }
    const position = L.latLng(coordinate.latitude, coordinate.longitude);
    if (this.partnerMarker) {
      this.animatePartnerMarker(position);
      return;
    }
    this.partnerMarker = L.marker(position, {
      icon: this.icon('partner'),
      title: 'Delivery partner GPS location',
      alt: 'Delivery partner GPS location',
      keyboard: true,
    }).addTo(this.map).bindPopup('Delivery partner');
  }

  private updateShopMarker(
    L: typeof import('leaflet'),
    coordinate: DeliveryMapCoordinate | null
  ): void {
    if (!this.map || !coordinate) {
      this.shopMarker?.remove();
      this.shopMarker = null;
      return;
    }
    const position = L.latLng(coordinate.latitude, coordinate.longitude);
    if (this.shopMarker) {
      this.shopMarker.setLatLng(position);
      return;
    }
    this.shopMarker = L.marker(position, {
      icon: this.icon('shop'),
      title: 'Shop pickup location',
      alt: 'Shop pickup location',
      keyboard: true,
    }).addTo(this.map).bindPopup('Shop pickup');
  }

  private updateCustomerMarker(
    L: typeof import('leaflet'),
    coordinate: DeliveryMapCoordinate | null
  ): void {
    if (!this.map || !coordinate) {
      this.customerMarker?.remove();
      this.customerMarker = null;
      this.destinationMarker = null;
      return;
    }
    const position = L.latLng(coordinate.latitude, coordinate.longitude);
    if (this.showAllStops) {
      if (this.customerMarker) {
        this.customerMarker.setLatLng(position);
      } else {
        this.customerMarker = L.marker(position, {
          icon: this.icon('customer'),
          title: 'Customer delivery address',
          alt: 'Customer delivery address',
          keyboard: true,
        }).addTo(this.map).bindPopup('Customer delivery address');
      }
      this.destinationMarker = this.customerMarker;
      return;
    }
    if (this.routeTo !== 'customer') {
      this.destinationMarker?.remove();
      this.destinationMarker = null;
      this.customerMarker = null;
      return;
    }
    if (this.destinationMarker) {
      this.destinationMarker.setLatLng(position);
      return;
    }
    this.destinationMarker = L.marker(position, {
      icon: this.icon('customer'),
      title: this.destinationLabel,
      alt: this.destinationLabel,
      keyboard: true,
    }).addTo(this.map).bindPopup(this.destinationLabel);
    this.destinationMarker.setPopupContent(this.destinationLabel);
  }

  private updateAccuracyCircle(
    L: typeof import('leaflet'),
    partner: DeliveryMapCoordinate | null
  ): void {
    const map = this.map;
    const accuracy = this.accuracyMeters;
    if (
      !map ||
      this.mode !== 'partner' ||
      !partner ||
      accuracy === null ||
      !Number.isFinite(accuracy) ||
      accuracy <= 0
    ) {
      this.partnerAccuracy?.remove();
      this.partnerAccuracy = null;
      return;
    }
    const position = L.latLng(partner.latitude, partner.longitude);
    if (this.partnerAccuracy) {
      this.partnerAccuracy.setLatLng(position);
      this.partnerAccuracy.setRadius(accuracy);
      return;
    }
    this.partnerAccuracy = L.circle(position, {
      radius: accuracy,
      color: '#123B32',
      weight: 1,
      opacity: 0.6,
      fillColor: '#C8E56A',
      fillOpacity: 0.18,
      interactive: false,
    }).addTo(map);
  }

  private updateRouting(endpoints: DeliveryMapCoordinate[]): void {
    if (endpoints.length !== 2) {
      this.routingSubscription?.unsubscribe();
      this.routingSubscription = null;
      this.roadRoute = null;
      this.routeStatus.set('unavailable');
      this.routeDistanceMeters.set(null);
      return;
    }

    const [origin, destination] = endpoints;
    const destinationKey = `${this.routeTo}:${destination.latitude.toFixed(6)},${destination.longitude.toFixed(6)}`;
    const destinationChanged = destinationKey !== this.lastRouteDestinationKey;
    const movedMeters = this.lastRouteOrigin
      ? this.distanceMeters(this.lastRouteOrigin, origin)
      : Number.POSITIVE_INFINITY;
    const now = Date.now();
    const refreshDue = now - this.lastRouteRequestAt >= 30_000;
    if (
      !destinationChanged &&
      !(refreshDue && (movedMeters >= 200 || this.routeStatus() === 'fallback'))
    ) {
      return;
    }

    this.routingSubscription?.unsubscribe();
    this.lastRouteDestinationKey = destinationKey;
    this.lastRouteOrigin = origin;
    this.lastRouteRequestAt = now;
    this.roadRoute = null;
    this.routeStatus.set('loading');
    this.routeDistanceMeters.set(null);
    this.routingSubscription = this.routing.getRoadRoute(origin, destination).subscribe({
      next: (route) => {
        if (this.destroyed) return;
        this.roadRoute = route;
        this.routeDistanceMeters.set(route.distanceMeters);
        this.routeStatus.set('road');
        void this.renderRouteLine();
      },
      error: () => {
        if (this.destroyed) return;
        this.roadRoute = null;
        this.routeDistanceMeters.set(null);
        this.routeStatus.set('fallback');
        void this.renderRouteLine();
      },
    });
  }

  private async renderRouteLine(): Promise<void> {
    if (!this.map || this.destroyed) return;
    if (!this.map || this.destroyed) return;
    if (
      this.routeStatus() === 'loading' ||
      this.routeStatus() === 'unavailable'
    ) {
      this.routeLine?.remove();
      this.routeLine = null;
      return;
    }
    const points = this.roadRoute?.coordinates.map((point) =>
      L.latLng(point.latitude, point.longitude)
    ) ?? getDeliveryRouteEndpoints(
      this.coordinates(this.latitude, this.longitude),
      this.coordinates(this.shopLatitude, this.shopLongitude),
      this.coordinates(this.destinationLatitude, this.destinationLongitude),
      this.routeTo,
    ).map((point) => L.latLng(point.latitude, point.longitude));
    if (points.length < 2) {
      this.routeLine?.remove();
      this.routeLine = null;
      return;
    }
    const options: import('leaflet').PolylineOptions = this.roadRoute
      ? { color: '#123B32', weight: 7, opacity: 0.88, lineCap: 'round', lineJoin: 'round' }
      : { color: '#E97C4B', weight: 4, opacity: 0.9, dashArray: '5 9', lineCap: 'round' };
    if (this.routeLine) {
      this.routeLine.setLatLngs(points);
      this.routeLine.setStyle(options);
    } else {
      this.routeLine = L.polyline(points, options).addTo(this.map);
    }
  }

  private icon(kind: 'partner' | 'shop' | 'customer'): import('leaflet').DivIcon {
    const content: Record<typeof kind, string> = {
      partner: '<span class="qb-marker qb-marker--partner" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 16.5h2.1l1.8-5.3h5.7l2.4 5.3h1.8" /><path d="M8.8 11.2 11 7h4.8l2 4.2M9 7h3M6 17.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0Zm8.5 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0Z" /></svg></span>',
      shop: '<span class="qb-marker qb-marker--shop" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 10h16v10H4zM3 10l2-6h14l2 6M9 20v-6h6v6" /><path d="M3 10a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" /></svg></span>',
      customer: '<span class="qb-marker qb-marker--customer" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.3" /></svg></span>',
    };
    return this.leafletReference!.divIcon({
      className: 'qb-map-icon',
      html: content[kind],
      iconSize: kind === 'partner' ? [46, 46] : [38, 44],
      iconAnchor: kind === 'partner' ? [23, 23] : [19, 40],
    });
  }

  private animatePartnerMarker(destination: import('leaflet').LatLng): void {
    if (!this.partnerMarker) return;
    const start = this.partnerMarker.getLatLng();
    const startedAt = performance.now();
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);

    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / 800, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.partnerMarker?.setLatLng([
        start.lat + (destination.lat - start.lat) * eased,
        start.lng + (destination.lng - start.lng) * eased,
      ]);
      if (progress < 1) {
        this.animationFrame = requestAnimationFrame(animate);
      } else {
        this.animationFrame = null;
      }
    };
    this.animationFrame = requestAnimationFrame(animate);
  }

  private coordinates(
    latitude: number | string | null,
    longitude: number | string | null
  ): DeliveryMapCoordinate | null {
    if (
      latitude === null ||
      longitude === null ||
      (typeof latitude === 'string' && !latitude.trim()) ||
      (typeof longitude === 'string' && !longitude.trim())
    ) {
      return null;
    }
    const parsedLatitude = Number(latitude);
    const parsedLongitude = Number(longitude);
    const coordinate = { latitude: parsedLatitude, longitude: parsedLongitude };
    return isValidCoordinate(coordinate) ? coordinate : null;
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
