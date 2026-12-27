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
    @if (tileUrl) {
      <div class="h-72 w-full overflow-hidden rounded-xl border border-[var(--qb-border)] sm:h-80">
        <div #mapElement class="h-full w-full"></div>
      </div>
    } @else {
      <div class="flex h-72 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 p-5 text-center text-sm text-amber-900">
        Set QUICKBAZAAR_MAP_TILE_URL at runtime to enable the interactive map.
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
  readonly isResolvingAddress = signal(false);
  readonly reverseError = signal('');

  private map: import('leaflet').Map | null = null;
  private marker: import('leaflet').Marker | null = null;

  ngAfterViewInit(): void {
    if (this.tileUrl) void this.initializeMap();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.map && (changes['latitude'] || changes['longitude'])) {
      this.updateMarker();
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  private async initializeMap(): Promise<void> {
    const L = await import('leaflet');
    await Promise.resolve();
    const element = this.mapElement?.nativeElement;
    if (!element) return;

    this.map = L.map(element, { zoomControl: true });
    L.tileLayer(this.tileUrl, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.map);

    this.map.on('click', (event: import('leaflet').LeafletMouseEvent) => {
      void this.selectCoordinates(event.latlng.lat, event.latlng.lng);
    });

    this.updateMarker();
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
        this.marker = L.marker(position, { draggable: true }).addTo(this.map);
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
