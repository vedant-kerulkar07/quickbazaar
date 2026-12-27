import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { LocationService, Coordinates } from '../../../../../core/services/location.service';
import { LocationPickerComponent } from '../../../../../shared/components/location-picker/location-picker';
import { CustomerAddress } from '../../models/address.model';
import { AddressFormComponent } from './address-form';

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

describe('AddressFormComponent location confirmation', () => {
  let fixture: ComponentFixture<AddressFormComponent>;
  let component: AddressFormComponent;
  let locationService: {
    searchAddress: ReturnType<typeof vi.fn>;
    isValidCoordinates: ReturnType<typeof vi.fn>;
  };

  const ahilyanagar = { latitude: 19.111163, longitude: 74.7508695 };
  const savedAddress: CustomerAddress = {
    id: 12,
    customer_id: 47,
    full_name: 'Customer',
    phone: '9876543210',
    address_type: 'home',
    address_line: 'Mukundnagar Main Road',
    landmark: null,
    city: 'Ahilyanagar',
    state: 'Maharashtra',
    postal_code: '414001',
    latitude: ahilyanagar.latitude,
    longitude: ahilyanagar.longitude,
    is_default: true,
    created_at: '',
    updated_at: '',
  };

  beforeEach(async () => {
    locationService = {
      searchAddress: vi.fn(),
      isValidCoordinates: vi.fn((point: Coordinates) =>
        Number.isFinite(point.latitude) &&
        point.latitude >= -90 &&
        point.latitude <= 90 &&
        Number.isFinite(point.longitude) &&
        point.longitude >= -180 &&
        point.longitude <= 180
      ),
    };

    await TestBed.configureTestingModule({
      imports: [AddressFormComponent],
      providers: [{ provide: LocationService, useValue: locationService }],
    })
      .overrideComponent(AddressFormComponent, {
        remove: { imports: [LocationPickerComponent] },
        add: { imports: [LocationPickerStubComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AddressFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('geocodes the full Ahilyanagar address and saves its own coordinate pair', async () => {
    component.form.patchValue({
      full_name: 'Customer',
      phone: '9876543210',
      address_line: 'Mukundnagar Main Road',
      city: 'Ahilyanagar',
      state: 'Maharashtra',
      postal_code: '414001',
    });
    locationService.searchAddress.mockResolvedValue(ahilyanagar);
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    await component.findLocation();
    component.submit();

    expect(locationService.searchAddress).toHaveBeenCalledWith(
      'Mukundnagar Main Road, Ahilyanagar, Maharashtra, 414001',
    );
    expect(submitted).toHaveBeenCalledWith(expect.objectContaining({
      latitude: ahilyanagar.latitude,
      longitude: ahilyanagar.longitude,
    }));
  });

  it('requires coordinates and rejects a missing pin', () => {
    component.form.patchValue({
      full_name: 'Customer',
      phone: '9876543210',
      address_line: '1 Market Road',
      city: 'Ahilyanagar',
      state: 'Maharashtra',
      postal_code: '414001',
    });
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.submit();

    expect(submitted).not.toHaveBeenCalled();
    expect(component.locationError()).toContain('before saving');
  });

  it('reports failed geocoding and accepts a manually adjusted pin', async () => {
    component.form.patchValue({
      address_line: '1 Market Road',
      city: 'Ahilyanagar',
      state: 'Maharashtra',
      postal_code: '414001',
    });
    locationService.searchAddress.mockRejectedValue(new Error('Lookup unavailable.'));

    await component.findLocation();
    expect(component.locationError()).toContain('Lookup unavailable.');

    const picker = fixture.debugElement.query(
      By.directive(LocationPickerStubComponent),
    ).componentInstance as LocationPickerStubComponent;
    picker.locationChange.emit({ latitude: 19.12, longitude: 74.76 });
    expect(component.latitude()).toBe(19.12);
    expect(component.longitude()).toBe(74.76);
  });

  it('clears an old address pin and loads a different saved address independently', () => {
    fixture.componentRef.setInput('address', savedAddress);
    fixture.detectChanges();
    expect(component.latitude()).toBe(ahilyanagar.latitude);

    component.addressChanged();
    expect(component.latitude()).toBeNull();
    expect(component.longitude()).toBeNull();

    fixture.componentRef.setInput('address', {
      ...savedAddress,
      id: 13,
      city: 'Pune',
      latitude: 18.5204,
      longitude: 73.8567,
    });
    fixture.detectChanges();
    expect(component.latitude()).toBe(18.5204);
    expect(component.longitude()).toBe(73.8567);
  });
});
