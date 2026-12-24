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
  @Input() shopLatitude: number | null = null;
  @Input() shopLongitude: number | null = null;

  readonly tileUrl = (
    globalThis as typeof globalThis & { QUICKBAZAAR_MAP_TILE_URL?: string }
  ).QUICKBAZAAR_MAP_TILE_URL || '';

  private map: import('leaflet').Map | null = null;
  private partnerMarker: import('leaflet').Marker | null = null;
  private destinationMarker: import('leaflet').Marker | null = null;
  private shopMarker: import('leaflet').Marker | null = null;
  private routeLine: import('leaflet').Polyline | null = null;
  private animationFrame: number | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (this.tileUrl) {
      void this.initializeMap();
    }
  }

  ngOnDestroy(): void {
    if (this.animationFrame !== null) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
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
      html: '<div style="display:flex;width:38px;height:38px;align-items:center;justify-content:center;border-radius:50%;background:#123B32;border:4px solid #C8E56A;box-shadow:0 4px 12px rgba(18,59,50,.35);color:white;font-size:20px">🛵</div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    if (this.latitude !== null && this.longitude !== null) {
      const position = L.latLng(this.latitude, this.longitude);
      if (this.partnerMarker) {
        this.animatePartnerMarker(position);
      } else {
        this.partnerMarker = L.marker(position, { icon: partnerIcon })
          .addTo(this.map)
          .bindPopup('Delivery partner');
      }
    }

    if (this.shopLatitude !== null && this.shopLongitude !== null) {
      const position = L.latLng(this.shopLatitude, this.shopLongitude);
      if (this.shopMarker) {
        this.shopMarker.setLatLng(position);
      } else {
        this.shopMarker = L.marker(position, {
          icon: L.divIcon({
            className: '',
            html: '<div style="display:flex;width:32px;height:32px;align-items:center;justify-content:center;border-radius:8px;background:#168B45;border:3px solid white;box-shadow:0 3px 10px rgba(18,59,50,.28);font-size:16px">🏪</div>',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
        }).addTo(this.map).bindPopup('Shop');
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
    if (this.shopLatitude !== null && this.shopLongitude !== null) {
      points.push(L.latLng(this.shopLatitude, this.shopLongitude));
    }
    if (this.destinationLatitude !== null && this.destinationLongitude !== null) {
      points.push(L.latLng(this.destinationLatitude, this.destinationLongitude));
    }
    const linePoints: import('leaflet').LatLng[] = [];
    if (this.latitude !== null && this.longitude !== null) {
      linePoints.push(L.latLng(this.latitude, this.longitude));
    }
    if (this.destinationLatitude !== null && this.destinationLongitude !== null) {
      linePoints.push(L.latLng(this.destinationLatitude, this.destinationLongitude));
    } else if (this.shopLatitude !== null && this.shopLongitude !== null) {
      linePoints.push(L.latLng(this.shopLatitude, this.shopLongitude));
    }
    if (linePoints.length === 2) {
      if (this.routeLine) {
        this.routeLine.setLatLngs(linePoints);
      } else {
        this.routeLine = L.polyline(linePoints, {
          color: '#168B45',
          weight: 5,
          opacity: 0.85,
          dashArray: '10 8',
        }).addTo(this.map);
      }
    } else if (this.routeLine) {
      this.routeLine.remove();
      this.routeLine = null;
    }
    if (points.length === 1) {
      this.map.setView(points[0], 16);
    } else if (points.length > 1) {
      this.map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    }
    window.setTimeout(() => this.map?.invalidateSize(), 0);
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
}
