import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
  signal,
} from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { LocationPickerComponent } from '../../../../../shared/components/location-picker/location-picker';
import {
  Coordinates,
  LocationService,
} from '../../../../../core/services/location.service';
import {
  AddressType,
  CustomerAddress,
  CustomerAddressInput,
} from '../../models/address.model';

@Component({
  selector: 'app-address-form',
  standalone: true,
  imports: [ReactiveFormsModule, LocationPickerComponent],
  templateUrl: './address-form.html',
})
export class AddressFormComponent implements OnChanges {
  private readonly formBuilder = inject(FormBuilder);
  private readonly location = inject(LocationService);

  @Input() address: CustomerAddress | null = null;
  @Input() saving = false;
  @Input() formError = '';
  @Output() readonly submitted = new EventEmitter<CustomerAddressInput>();
  @Output() readonly cancelled = new EventEmitter<void>();

  readonly latitude = signal<number | null>(null);
  readonly longitude = signal<number | null>(null);
  readonly locationError = signal('');
  readonly isFindingLocation = signal(false);

  readonly form = this.formBuilder.nonNullable.group({
    full_name: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    phone: [
      '',
      [
        Validators.required,
        Validators.pattern(/^[0-9]{10,15}$/),
      ],
    ],
    address_type: this.formBuilder.nonNullable.control<AddressType>(
      'home',
      Validators.required
    ),
    address_line: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(255),
      ],
    ],
    landmark: ['', [Validators.maxLength(150)]],
    city: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    state: [
      '',
      [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(100),
      ],
    ],
    postal_code: [
      '',
      [Validators.required, Validators.pattern(/^[0-9]{6}$/)],
    ],
    is_default: [false],
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['address']) {
      this.form.reset({
        full_name: this.address?.full_name ?? '',
        phone: this.address?.phone ?? '',
        address_type: this.address?.address_type ?? 'home',
        address_line: this.address?.address_line ?? '',
        landmark: this.address?.landmark ?? '',
        city: this.address?.city ?? '',
        state: this.address?.state ?? '',
        postal_code: this.address?.postal_code ?? '',
        is_default: this.address
          ? this.isDefault(this.address)
          : false,
      });
      const savedCoordinates =
        this.address?.latitude !== null &&
        this.address?.latitude !== undefined &&
        this.address?.longitude !== null &&
        this.address?.longitude !== undefined
          ? {
              latitude: Number(this.address.latitude),
              longitude: Number(this.address.longitude),
            }
          : null;
      if (savedCoordinates && this.location.isValidCoordinates(savedCoordinates)) {
        this.latitude.set(savedCoordinates.latitude);
        this.longitude.set(savedCoordinates.longitude);
      } else {
        this.latitude.set(null);
        this.longitude.set(null);
      }
      this.locationError.set('');
    }
  }

  addressChanged(): void {
    this.latitude.set(null);
    this.longitude.set(null);
    this.locationError.set('');
  }

  async findLocation(): Promise<void> {
    const address = this.addressQuery();
    if (address.length < 3) {
      this.locationError.set('Enter your delivery address before finding its location.');
      return;
    }

    this.isFindingLocation.set(true);
    this.locationError.set('');

    try {
      const coordinates = await this.location.searchAddress(address);
      if (this.addressQuery() !== address) {
        this.locationError.set('The address changed during lookup. Find the location again or select a point on the map.');
        return;
      }
      if (!coordinates || !this.location.isValidCoordinates(coordinates)) {
        this.locationError.set('No location was found for this address. Adjust the address or select a point on the map.');
        return;
      }
      this.selectLocation(coordinates);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Address lookup failed.';
      this.locationError.set(`${detail} You can still select the delivery location on the map.`);
    } finally {
      this.isFindingLocation.set(false);
    }
  }

  selectLocation(coordinates: Coordinates): void {
    if (!this.location.isValidCoordinates(coordinates)) {
      this.locationError.set('Select a valid location on the map.');
      return;
    }
    this.latitude.set(coordinates.latitude);
    this.longitude.set(coordinates.longitude);
    this.locationError.set('');
  }

  submit(): void {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }

    const latitude = this.latitude();
    const longitude = this.longitude();
    if (
      latitude === null ||
      longitude === null ||
      !this.location.isValidCoordinates({ latitude, longitude })
    ) {
      this.locationError.set('Find your address or select its exact location on the map before saving.');
      return;
    }

    const value = this.form.getRawValue();

    this.submitted.emit({
      ...value,
      full_name: value.full_name.trim(),
      phone: value.phone.trim(),
      address_line: value.address_line.trim(),
      landmark: value.landmark.trim(),
      city: value.city.trim(),
      state: value.state.trim(),
      postal_code: value.postal_code.trim(),
      latitude,
      longitude,
    });
  }

  private addressQuery(): string {
    const value = this.form.getRawValue();
    return [
      value.address_line,
      value.landmark,
      value.city,
      value.state,
      value.postal_code,
    ].map((part) => part.trim()).filter(Boolean).join(', ');
  }

  private isDefault(address: CustomerAddress): boolean {
    return address.is_default === true || Number(address.is_default) === 1;
  }
}
