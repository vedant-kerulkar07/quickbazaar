import { TestBed } from '@angular/core/testing';
import { API_CONFIG } from '../../../core/config/api.config';
import { LocationService } from '../../../core/services/location.service';
import { LocationPickerComponent } from './location-picker';

const leafletMocks = vi.hoisted(() => {
  const layers: Array<{
    url: string;
    handlers: Record<string, () => void>;
  }> = [];
  const map = {
    remove: vi.fn(),
    fitWorld: vi.fn(),
    setZoom: vi.fn(),
    on: vi.fn(),
    invalidateSize: vi.fn(),
    removeLayer: vi.fn(),
  };
  return { layers, map };
});

vi.mock('leaflet', () => ({
  map: () => leafletMocks.map,
  latLng: (latitude: number, longitude: number) => ({ lat: latitude, lng: longitude }),
  divIcon: (options: unknown) => options,
  marker: vi.fn(() => ({
    addTo: vi.fn(() => leafletMocks.map),
    on: vi.fn(),
  })),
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

describe('LocationPickerComponent tile status', () => {
  const defaultMapTileUrl = API_CONFIG.mapTileUrl;

  beforeEach(async () => {
    API_CONFIG.mapTileUrl = 'https://tiles.example/{z}/{x}/{y}.png';
    leafletMocks.layers.length = 0;
    leafletMocks.map.removeLayer.mockClear();
    await TestBed.configureTestingModule({
      imports: [LocationPickerComponent],
      providers: [{
        provide: LocationService,
        useValue: { isValidCoordinates: () => true },
      }],
    }).compileComponents();
  });

  afterEach(() => {
    API_CONFIG.mapTileUrl = defaultMapTileUrl;
  });

  it('falls back to OpenStreetMap and explains when its tiles also fail', async () => {
    const fixture = TestBed.createComponent(LocationPickerComponent);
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
