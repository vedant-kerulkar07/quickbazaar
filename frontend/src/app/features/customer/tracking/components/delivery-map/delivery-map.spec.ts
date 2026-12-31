import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../../../../../core/config/api.config';
import { DeliveryRoutingService } from '../../services/delivery-routing.service';
import {
  DeliveryMapComponent,
  DeliveryMapCoordinate,
  getDeliveryMapMarkers,
  getDeliveryRouteEndpoints,
} from './delivery-map';

const leafletMocks = vi.hoisted(() => {
  const layers: Array<{
    url: string;
    handlers: Record<string, () => void>;
  }> = [];
  const map = {
    remove: vi.fn(),
    invalidateSize: vi.fn(),
    removeLayer: vi.fn(),
  };
  return { layers, map };
});

vi.mock('leaflet', () => ({
  map: () => leafletMocks.map,
  tileLayer: (url: string) => {
    const handlers: Record<string, () => void> = {};
    const layer = {
      on: (event: string, handler: () => void) => {
        handlers[event] = handler;
        return layer;
      },
      addTo: vi.fn(),
    };
    leafletMocks.layers.push({ url, handlers });
    return layer;
  },
}));

describe('delivery map route sources', () => {
  const defaultMapTileUrl = API_CONFIG.mapTileUrl;
  const shop: DeliveryMapCoordinate = {
    latitude: 19.111163,
    longitude: 74.7508695,
  };
  const customer: DeliveryMapCoordinate = {
    latitude: 19.092952,
    longitude: 74.7493451,
  };
  const partner: DeliveryMapCoordinate = {
    latitude: 19.105,
    longitude: 74.76,
  };

  it('routes to the shop before pickup and to the customer after pickup', () => {
    expect(getDeliveryRouteEndpoints(partner, shop, customer, 'shop')).toEqual([
      partner,
      shop,
    ]);
    expect(getDeliveryRouteEndpoints(partner, shop, customer, 'customer')).toEqual([
      partner,
      customer,
    ]);
  });

  describe('DeliveryMapComponent tile status', () => {
    beforeEach(async () => {
      API_CONFIG.mapTileUrl = 'https://tiles.example/{z}/{x}/{y}.png';
      leafletMocks.layers.length = 0;
      leafletMocks.map.removeLayer.mockClear();
      await TestBed.configureTestingModule({
        imports: [DeliveryMapComponent],
        providers: [{
          provide: DeliveryRoutingService,
          useValue: { getRoadRoute: vi.fn() },
        }],
      }).compileComponents();
    });

    afterEach(() => {
      API_CONFIG.mapTileUrl = defaultMapTileUrl;
    });

    it('explains tile failures and clears the notice after tiles load', async () => {
      const fixture = TestBed.createComponent(DeliveryMapComponent);
      fixture.detectChanges();

      await vi.waitFor(() => {
        expect(leafletMocks.layers).toHaveLength(1);
      });

      leafletMocks.layers[0].handlers['tileerror']();
      fixture.detectChanges();
      expect(leafletMocks.layers[1].url).toBe(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
      );
      expect(leafletMocks.map.removeLayer).toHaveBeenCalledTimes(1);
      expect(fixture.nativeElement.textContent).toContain('switched to OpenStreetMap');

      leafletMocks.layers[1].handlers['tileload']();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('switched to OpenStreetMap');

      leafletMocks.layers[1].handlers['tileerror']();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        'Map tiles are unavailable'
      );
      fixture.destroy();
    });
  });

  it('does not create a route when an endpoint is missing or invalid', () => {
    expect(getDeliveryRouteEndpoints(partner, shop, null, 'customer')).toEqual([]);
    expect(getDeliveryRouteEndpoints(
      { latitude: 91, longitude: 74.75 },
      shop,
      customer,
      'customer',
    )).toEqual([]);
  });

  it('keeps the partner, shop and customer marker sources distinct for customers', () => {
    expect(getDeliveryMapMarkers(partner, shop, customer, true, 'customer')).toEqual({
      partner,
      shop,
      customer,
    });
  });

  it('shows only the active pickup or delivery stop on the partner navigation map', () => {
    expect(getDeliveryMapMarkers(partner, shop, customer, false, 'shop')).toEqual({
      partner,
      shop,
      customer: null,
    });
    expect(getDeliveryMapMarkers(partner, shop, customer, false, 'customer')).toEqual({
      partner,
      shop: null,
      customer,
    });
  });

  it('never plots out-of-range markers', () => {
    expect(getDeliveryMapMarkers(
      { latitude: 91, longitude: 74.75 },
      shop,
      { latitude: 19.09, longitude: 181 },
      true,
      'customer',
    )).toEqual({
      partner: null,
      shop,
      customer: null,
    });
  });
});
