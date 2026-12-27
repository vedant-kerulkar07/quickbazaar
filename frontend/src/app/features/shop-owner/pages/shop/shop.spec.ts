import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';

import { ToastService } from '../../../../core/services/toast.service';
import {
  Coordinates,
  LocationService,
} from '../../../../core/services/location.service';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { LocationPickerComponent } from '../../../../shared/components/location-picker/location-picker';
import { ShopOwnerShopComponent } from './shop';

@Component({
  selector: 'app-location-picker',
  standalone: true,
  template: '',
})
class LocationPickerStubComponent {
  @Input() latitude: number | null = null;
  @Input() longitude: number | null = null;
  @Output() locationChange = new EventEmitter<Coordinates>();
}

describe('ShopOwnerShopComponent location editing', () => {
  let fixture: ComponentFixture<ShopOwnerShopComponent>;
  let component: ShopOwnerShopComponent;
  let ownerService: {
    getMyShops: ReturnType<typeof vi.fn>;
    updateShop: ReturnType<typeof vi.fn>;
  };
  let locationService: {
    searchAddress: ReturnType<typeof vi.fn>;
    isValidCoordinates: ReturnType<typeof vi.fn>;
  };

  const shop = {
    id: 8,
    shop_name: 'Local market',
    description: null,
    phone: null,
    email: null,
    address_line: '1 Market Road',
    city: 'Pune',
    state: 'Maharashtra',
    postal_code: '411001',
    latitude: 18.5204,
    longitude: 73.8567,
    availability_mode: 'automatic' as const,
    accepting_orders: true,
    status: 'active',
  };

  beforeEach(async () => {
    ownerService = {
      getMyShops: vi.fn().mockReturnValue(of({ success: true, shops: [shop] })),
      updateShop: vi.fn().mockReturnValue(of({
        success: true,
        message: 'Shop details updated successfully',
      })),
    };
    locationService = {
      searchAddress: vi.fn(),
      isValidCoordinates: vi.fn((coordinates: Coordinates) =>
        Number.isFinite(coordinates.latitude) &&
        coordinates.latitude >= -90 &&
        coordinates.latitude <= 90 &&
        Number.isFinite(coordinates.longitude) &&
        coordinates.longitude >= -180 &&
        coordinates.longitude <= 180
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ShopOwnerShopComponent],
      providers: [
        { provide: ShopOwnerService, useValue: ownerService },
        { provide: LocationService, useValue: locationService },
        {
          provide: ToastService,
          useValue: {
            error: vi.fn(),
            fromHttpError: vi.fn(() => 'Unable to load shop.'),
          },
        },
      ],
    })
      .overrideComponent(ShopOwnerShopComponent, {
        remove: { imports: [LocationPickerComponent] },
        add: { imports: [LocationPickerStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(ShopOwnerShopComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('geocodes the entered address and saves the confirmed coordinates', async () => {
    const detected = { latitude: 18.5196, longitude: 73.8553 };
    locationService.searchAddress.mockResolvedValue(detected);

    await component.findLocation();
    component.save();

    expect(locationService.searchAddress).toHaveBeenCalledWith(
      '1 Market Road, Pune, Maharashtra, 411001',
    );
    expect(ownerService.updateShop).toHaveBeenCalledWith(8, expect.objectContaining({
      address_line: '1 Market Road',
      latitude: detected.latitude,
      longitude: detected.longitude,
    }));
  });

  it('saves the geocoded Mukundnagar, Ahilyanagar location without swapping coordinates', async () => {
    component.form.patchValue({
      address_line: 'Mukundnagar Main Road',
      city: 'Ahilyanagar',
      state: 'Maharashtra',
      postal_code: '414001',
    });
    component.addressChanged();
    const geocoded = { latitude: 19.111163, longitude: 74.7508695 };
    locationService.searchAddress.mockResolvedValue(geocoded);

    await component.findLocation();
    component.save();

    expect(locationService.searchAddress).toHaveBeenCalledWith(
      'Mukundnagar Main Road, Ahilyanagar, Maharashtra, 414001',
    );
    expect(ownerService.updateShop).toHaveBeenCalledWith(8, expect.objectContaining({
      latitude: 19.111163,
      longitude: 74.7508695,
    }));
  });

  it('shows a lookup failure and accepts a manually adjusted map pin', async () => {
    locationService.searchAddress.mockResolvedValue(null);

    await component.findLocation();
    expect(component.locationError()).toContain('No location was found');
    expect(ownerService.updateShop).not.toHaveBeenCalled();

    const picker = fixture.debugElement.query(
      By.directive(LocationPickerStubComponent),
    ).componentInstance as LocationPickerStubComponent;
    picker.locationChange.emit({ latitude: 18.521, longitude: 73.858 });
    component.save();

    expect(component.locationError()).toBe('');
    expect(ownerService.updateShop).toHaveBeenCalledWith(8, expect.objectContaining({
      latitude: 18.521,
      longitude: 73.858,
    }));
  });

  it('displays provider errors and keeps manual map selection available', async () => {
    locationService.searchAddress.mockRejectedValue(
      new Error('Address lookup is temporarily unavailable.'),
    );

    await component.findLocation();

    expect(component.locationError()).toContain('Address lookup is temporarily unavailable.');
    expect(component.locationError()).toContain('select the shop location on the map');
  });

  it('clears saved coordinates when an address is edited and blocks saving without a new location', () => {
    expect(component.latitude()).toBe(shop.latitude);
    expect(component.longitude()).toBe(shop.longitude);

    component.addressChanged();
    component.save();

    expect(ownerService.updateShop).not.toHaveBeenCalled();
    expect(component.locationError()).toContain('before saving');
  });

  it('saves adjusted coordinates for an existing shop', () => {
    component.selectLocation({ latitude: 18.522, longitude: 73.859 });
    component.save();

    expect(ownerService.updateShop).toHaveBeenCalledWith(8, expect.objectContaining({
      latitude: 18.522,
      longitude: 73.859,
    }));
  });

  it('rejects invalid coordinates before sending an update', () => {
    component.addressChanged();
    component.selectLocation({ latitude: 91, longitude: 73.8567 });
    component.save();

    expect(ownerService.updateShop).not.toHaveBeenCalled();
    expect(component.locationError()).toContain('before saving');
  });
});
