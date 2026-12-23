import { Component, ElementRef, Input, OnChanges, SimpleChanges, OnDestroy, ViewChild } from '@angular/core';

@Component({
  selector: 'app-delivery-map',
  standalone: true,
  template: `
    @if (tileUrl) {
      <div class="h-[360px] w-full overflow-hidden rounded-2xl border border-[var(--qb-border)] sm:h-[460px]" [attr.aria-label]="'Live delivery map'">
        <div #mapElement class="h-full w-full"></div>
      </div>
    } @else {
      <div class="flex h-[360px] w-full items-center justify-center rounded-2xl border border-[var(--qb-border)] bg-[var(--qb-surface-muted)] p-6 text-center sm:h-[460px]">
        <div>
          <p class="font-bold text-[var(--qb-ink)]">Interactive map is not configured</p>
          <p class="mt-2 text-sm text-[var(--qb-muted)]">Set QUICKBAZAAR_MAP_TILE_URL at runtime to enable the map.</p>
        </div>
      </div>
    }
  `,
})
export class DeliveryMapComponent implements OnChanges, OnDestroy {
  @ViewChild('mapElement') mapElement?: ElementRef<HTMLDivElement>;
  @Input() latitude: number | null = null;
  @Input() longitude: number | null = null;
  @Input() destinationLatitude: number | null = null;
  @Input() destinationLongitude: number | null = null;

  readonly tileUrl = (
    globalThis as typeof globalThis & { QUICKBAZAAR_MAP_TILE_URL?: string }
  ).QUICKBAZAAR_MAP_TILE_URL || '';

  private map: import('leaflet').Map | null = null;
  private partnerMarker: import('leaflet').Marker | null = null;
  private destinationMarker: import('leaflet').Marker | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.tileUrl) {
      void this.initializeMap();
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

    if (!this.map) {
      this.map = L.map(element as HTMLElement, { zoomControl: true });
      L.tileLayer(this.tileUrl, {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(this.map);
    }

    const partnerIcon = L.divIcon({
      className: '',
      html: '<div style="width:34px;height:34px;border-radius:50%;background:#123B32;border:4px solid #C8E56A;box-shadow:0 4px 12px rgba(18,59,50,.35)"></div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    if (this.latitude !== null && this.longitude !== null) {
      const position = L.latLng(this.latitude, this.longitude);
      if (this.partnerMarker) {
        this.partnerMarker.setLatLng(position);
      } else {
        this.partnerMarker = L.marker(position, { icon: partnerIcon })
          .addTo(this.map)
          .bindPopup('Delivery partner');
      }
    }

    if (this.destinationLatitude !== null && this.destinationLongitude !== null) {
      const position = L.latLng(this.destinationLatitude, this.destinationLongitude);
      if (this.destinationMarker) {
        this.destinationMarker.setLatLng(position);
      } else {
        this.destinationMarker = L.marker(position)
          .addTo(this.map)
          .bindPopup('Delivery destination');
      }
    }

    const points: import('leaflet').LatLng[] = [];
    if (this.latitude !== null && this.longitude !== null) points.push(L.latLng(this.latitude, this.longitude));
    if (this.destinationLatitude !== null && this.destinationLongitude !== null) {
      points.push(L.latLng(this.destinationLatitude, this.destinationLongitude));
    }
    if (points.length === 1) {
      this.map.setView(points[0], 16);
    } else if (points.length > 1) {
      this.map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    }
  }
}
