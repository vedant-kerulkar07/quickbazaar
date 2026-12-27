
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize } from 'rxjs';

import { ShopOwnerService } from '../../services/shop-owner.service';
import { Shop } from '../../models/shop-owner.model';
import { ToastService } from '../../../../core/services/toast.service';
import { LocationPickerComponent } from '../../../../shared/components/location-picker/location-picker';
import {
  Coordinates,
  LocationService,
} from '../../../../core/services/location.service';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, LocationPickerComponent],
  templateUrl: './shop.html',
})
export class ShopOwnerShopComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  private readonly location = inject(LocationService);

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly isFindingLocation = signal(false);

  readonly message = signal('');
  readonly error = signal('');
  readonly locationError = signal('');
  readonly latitude = signal<number | null>(null);
  readonly longitude = signal<number | null>(null);

  readonly shopId = signal<number | null>(null);
  readonly shops = signal<Shop[]>([]);
  readonly selectedShop = signal<Shop | null>(null);

  readonly form = this.fb.nonNullable.group({
    shop_name: ['', [Validators.required, Validators.maxLength(150)]],
    description: [''],
    phone: [''],
    email: ['', Validators.email],
    address_line: ['', Validators.required],
    city: ['', Validators.required],
    state: ['', Validators.required],
    postal_code: ['', Validators.required],
  });

  ngOnInit(): void {
    this.owner
      .getMyShops()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          const shops = response.shops || [];

          this.shops.set(shops);

          const firstShop = shops[0];

          if (!firstShop) {
            this.error.set(
              'Create or obtain a shop before managing your profile.',
            );
            return;
          }

          this.selectShop(firstShop.id);
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load shop.'));
          this.error.set(error.error?.message || 'Unable to load shop.');
        },
      });
  }

  selectShop(shopId: number): void {
    const shop = this.shops().find(
      (item) => item.id === Number(shopId),
    );

    if (!shop) {
      return;
    }

    this.selectedShop.set(shop);
    this.shopId.set(shop.id);

    this.form.patchValue({
      shop_name: shop.shop_name,
      description: shop.description || '',
      phone: shop.phone || '',
      email: shop.email || '',
      address_line: shop.address_line,
      city: shop.city,
      state: shop.state,
      postal_code: shop.postal_code,
    });

    const savedLocation =
      shop.latitude !== null &&
      shop.latitude !== undefined &&
      shop.longitude !== null &&
      shop.longitude !== undefined
        ? { latitude: Number(shop.latitude), longitude: Number(shop.longitude) }
        : null;
    if (savedLocation && this.location.isValidCoordinates(savedLocation)) {
      this.latitude.set(savedLocation.latitude);
      this.longitude.set(savedLocation.longitude);
    } else {
      this.latitude.set(null);
      this.longitude.set(null);
    }

    this.message.set('');
    this.error.set('');
    this.locationError.set('');
  }

  addressChanged(): void {
    this.latitude.set(null);
    this.longitude.set(null);
    this.locationError.set('');
  }

  async findLocation(): Promise<void> {
    const address = [
      this.form.controls.address_line.value,
      this.form.controls.city.value,
      this.form.controls.state.value,
      this.form.controls.postal_code.value,
    ].map((part) => part.trim()).filter(Boolean).join(', ');

    if (address.length < 3) {
      this.locationError.set('Enter a shop address before finding its location.');
      return;
    }

    this.isFindingLocation.set(true);
    this.locationError.set('');
    const searchedAddress = address;

    try {
      const coordinates = await this.location.searchAddress(searchedAddress);
      const currentAddress = [
        this.form.controls.address_line.value,
        this.form.controls.city.value,
        this.form.controls.state.value,
        this.form.controls.postal_code.value,
      ].map((part) => part.trim()).filter(Boolean).join(', ');

      if (currentAddress !== searchedAddress) {
        this.locationError.set('The address changed during lookup. Find the location again or select a point on the map.');
        return;
      }

      if (!coordinates || !this.location.isValidCoordinates(coordinates)) {
        this.locationError.set('No location was found for this address. Adjust the address or select the shop location on the map.');
        return;
      }

      this.selectLocation(coordinates);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Address lookup failed.';
      this.locationError.set(`${detail} You can still select the shop location on the map.`);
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

  save(): void {
    const currentShop = this.selectedShop();
    const latitude = this.latitude();
    const longitude = this.longitude();

    if (
      latitude === null ||
      longitude === null ||
      !this.location.isValidCoordinates({ latitude, longitude })
    ) {
      this.form.markAllAsTouched();
      this.locationError.set('Find the address or select the exact shop location on the map before saving.');
      return;
    }

    if (!currentShop || !this.shopId() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');
    this.locationError.set('');
    const shopData = {
      ...this.form.getRawValue(),
      latitude,
      longitude,
    };

    this.owner
      .updateShop(this.shopId()!, shopData)
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (response) => {
          const updatedShop: Shop = {
            ...currentShop,
            ...shopData,
          };

          this.selectedShop.set(updatedShop);

          this.shops.update((items) =>
            items.map((item) =>
              item.id === updatedShop.id ? updatedShop : item,
            ),
          );

          this.message.set(
            response.message || 'Shop profile updated successfully.',
          );
        },
        error: (error) => {
          this.error.set(
            error.error?.message || 'Unable to update shop.',
          );
        },
      });
  }

  toggleAvailability(): void {
    const shop = this.selectedShop();

    if (!shop) {
      return;
    }

    const shouldOpen = shop.availability_mode === 'force_closed';

    const nextMode: Shop['availability_mode'] = shouldOpen
      ? 'force_open'
      : 'force_closed';

    this.message.set('');
    this.error.set('');

    this.owner
      .updateAvailability(shop.id, {
        availability_mode: nextMode,
        accepting_orders: shouldOpen,
      })
      .subscribe({
        next: (response) => {
          const updatedShop: Shop = {
            ...shop,
            availability_mode: nextMode,
            accepting_orders: shouldOpen,
          };

          this.selectedShop.set(updatedShop);

          this.shops.update((items) =>
            items.map((item) =>
              item.id === shop.id ? updatedShop : item,
            ),
          );

          this.message.set(
            response.message || 'Shop availability updated successfully.',
          );
        },
        error: (error) => {
          this.error.set(
            error.error?.message || 'Unable to update shop availability.',
          );
        },
      });
  }
}
