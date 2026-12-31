import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
  ViewChild,
  AfterViewInit,
  inject,
  signal,
} from '@angular/core';
import { API_CONFIG } from '../../../core/config/api.config';
import { Coordinates, LocationService } from '../../../core/services/location.service';
import * as L from 'leaflet';

@Component({
  selector: 'app-location-picker',
  standalone: true,
  template: `
    @if (tileUrl && !mapInitializationError()) {
      <div class="relative h-72 w-full overflow-hidden rounded-xl border border-[var(--qb-border)] sm:h-80">
        <div #mapElement class="h-full w-full"></div>
        @if (tileConfigurationError || tileLoadError() || usingFallbackTiles()) {
          <div
            class="pointer-events-none absolute inset-x-3 bottom-3 z-[1000] rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow"
            role="status"
            aria-live="polite">
            @if (tileConfigurationError) {
              {{ tileConfigurationError }}
            } @else if (usingFallbackTiles() && !tileLoadError()) {
              Map provider unavailable; switched to OpenStreetMap tiles.
            } @else {
              Map tiles are unavailable. You can still select a location by clicking or dragging the marker.
            }
          </div>
        }
      </div>
    } @else if (mapInitializationError()) {
      <div class="flex h-72 items-center justify-center rounded-xl border border-red-200 bg-red-50 p-5 text-center text-sm text-red-900">
        {{ mapInitializationError() }}
        <button type="button" class="mt-3 rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold" (click)="retryMap()">
          Retry map
        </button>
      </div>
    } @else {
      <div class="flex h-72 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-900">
        The interactive map could not be initialized. Try reloading or use the address search.
      </div>
    }
  `,
})
export class LocationPickerComponent implements AfterViewInit, OnChanges, OnDestroy {
  private readonly location = inject(LocationService);
  @ViewChild('mapElement') mapElement?: ElementRef<HTMLDivElement>;
  @Input() latitude: number | null = null;
  @Input() longitude: number | null = null;
  @Output() locationChange = new EventEmitter<Coordinates>();

  readonly tileUrl = API_CONFIG.mapTileUrl;
  readonly tileConfigurationError = API_CONFIG.mapTileConfigurationError;
  readonly tileLoadError = signal(false);
  readonly usingFallbackTiles = signal(false);
  readonly mapInitializationError = signal('');
  readonly isResolvingAddress = signal(false);
  readonly reverseError = signal('');

  private map: import('leaflet').Map | null = null;
  private tileLayer: import('leaflet').TileLayer | null = null;
  private marker: import('leaflet').Marker | null = null;
  private resizeObserver: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    if (this.tileUrl) void this.initializeMap();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.map && (changes['latitude'] || changes['longitude'])) {
      this.updateMarker();
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
    this.map = null;
  }

  retryMap(): void {
    this.mapInitializationError.set('');
    if (this.tileUrl) void this.initializeMap();
  }

  private async initializeMap(): Promise<void> {
    let stage = 'Leaflet availability';
    let element: HTMLDivElement | null | undefined;
    const leafletAvailable = typeof L?.map === 'function';

    console.info('[QuickBazaar location map] initializing', {
      stage,
      leafletAvailable,
    });

    try {
      await Promise.resolve();
      stage = 'Container validation';
      console.info('[QuickBazaar location map] stage', { stage });
      element = this.mapElement?.nativeElement;
      if (!element) {
        throw new Error('Map container is unavailable after Angular view initialization.');
      }
      const rect = element.getBoundingClientRect();
      console.info('[QuickBazaar location map] container', {
        stage,
        connected: element.isConnected,
        width: rect.width,
        height: rect.height,
      });
      if (!leafletAvailable) {
        throw new Error('Leaflet export does not provide map().');
      }
      if (this.map) {
        this.map.invalidateSize();
        console.info('[QuickBazaar location map] reused existing instance');
        return;
      }

      this.mapInitializationError.set('');
      stage = 'Leaflet map creation';
      console.info('[QuickBazaar location map] stage', { stage });
      this.map = L.map(element, { zoomControl: true });
      stage = 'Tile layer initialization';
      console.info('[QuickBazaar location map] stage', { stage });
      this.addTileLayer(L, this.tileUrl);
      stage = 'Resize observer initialization';
      console.info('[QuickBazaar location map] stage', { stage });
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
        this.resizeObserver.observe(element);
      }

      stage = 'Map interaction initialization';
      console.info('[QuickBazaar location map] stage', { stage });
      this.map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
        void this.selectCoordinates(event.latlng.lat, event.latlng.lng);
      });

      stage = 'Marker initialization';
      console.info('[QuickBazaar location map] stage', { stage });
      this.updateMarker();
      window.requestAnimationFrame(() => this.map?.invalidateSize());
      console.info('[QuickBazaar location map] initialized');
    } catch (error: unknown) {
      const rect = element?.getBoundingClientRect();
      console.error('[QuickBazaar map initialization failed]', {
        stage,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        containerAvailable: Boolean(element?.isConnected),
        containerWidth: rect?.width ?? 0,
        containerHeight: rect?.height ?? 0,
        leafletAvailable,
      });
      this.map?.remove();
      this.map = null;
      this.mapInitializationError.set(
        'The map library could not be loaded. Refresh the page or use the address search.'
      );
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
      if (this.tileLayer !== tiles) return;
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
      if (this.tileLayer === tiles) this.tileLoadError.set(false);
    });
    tiles.addTo(this.map);
  }

  private updateMarker(): void {
    if (!this.map) return;
    if (this.latitude === null || this.longitude === null) {
      if (this.marker) {
        this.marker.remove();
        this.marker = null;
      }
      this.map.fitWorld();
      this.map.setZoom(2);
      return;
    }

    if (!this.map) return;
    const position = L.latLng(this.latitude!, this.longitude!);
    if (this.marker) {
      this.marker.setLatLng(position);
    } else {
      this.marker = L.marker(position, {
        draggable: true,
        icon: L.divIcon({
          className: 'qb-map-icon',
          html: '<span class="qb-marker qb-marker--customer" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.3" /></svg></span>',
          iconSize: [38, 44],
          iconAnchor: [19, 40],
        }),
      }).addTo(this.map);
      this.marker.on('dragend', () => {
        const point = this.marker!.getLatLng();
        void this.selectCoordinates(point.lat, point.lng);
      });
    }
    this.map.setView(position, 16);
  }

  private async selectCoordinates(latitude: number, longitude: number): Promise<void> {
    const coordinates = { latitude, longitude };
    if (!this.location.isValidCoordinates(coordinates)) return;
    this.locationChange.emit(coordinates);
  }
}
