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

  private async initializeMap(): Promise<void> {
    try {
      const L = await import('leaflet');
      await Promise.resolve();
      const element = this.mapElement?.nativeElement;
      if (!element) return;

      this.mapInitializationError.set('');
      this.map = L.map(element, { zoomControl: true });
      this.addTileLayer(L, this.tileUrl);
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.map?.invalidateSize());
        this.resizeObserver.observe(element);
      }

      this.map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
        void this.selectCoordinates(event.latlng.lat, event.latlng.lng);
      });

      this.updateMarker();
      window.requestAnimationFrame(() => this.map?.invalidateSize());
    } catch {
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

    void import('leaflet').then((L) => {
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
    });
  }

  private async selectCoordinates(latitude: number, longitude: number): Promise<void> {
    const coordinates = { latitude, longitude };
    if (!this.location.isValidCoordinates(coordinates)) return;
    this.locationChange.emit(coordinates);
  }
}
