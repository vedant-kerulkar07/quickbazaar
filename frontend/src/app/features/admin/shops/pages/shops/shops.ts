import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AdminService } from '../../../services/admin.service';
import {
  AdminShop,
  AdminShopFormData,
  AdminShopStatus,
} from '../../../models/admin-shop.model';
import { EligibleAdminShopOwner } from '../../../models/admin-shop-owner.model';
import { LocationPickerComponent } from '../../../../../shared/components/location-picker/location-picker';
import { Coordinates, LocationService } from '../../../../../core/services/location.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-admin-shops',
  standalone: true,
  imports: [DatePipe, ReactiveFormsModule, RouterLink, LocationPickerComponent],
  templateUrl: './shops.html',
  styleUrl: './shops.css',
})
export class ShopsComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly fb = inject(FormBuilder);
  private readonly locationService = inject(LocationService);
  private readonly toast = inject(ToastService);

  readonly shops = signal<AdminShop[]>([]);
  readonly selectedShop = signal<AdminShop | null>(null);
  readonly editingShop = signal<AdminShop | null>(null);
  readonly eligibleOwners = signal<EligibleAdminShopOwner[]>([]);

  readonly isLoading = signal(true);
  readonly isUpdating = signal(false);
  readonly isSaving = signal(false);
  readonly isDetailLoading = signal(false);
  readonly isOwnersLoading = signal(false);
  readonly isAssigningOwner = signal(false);
  readonly isShopFormOpen = signal(false);

  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly ownerLoadError = signal('');
  readonly ownerSearch = signal('');
  readonly assignmentOwnerId = signal<number | null>(null);
  readonly locationLoading = signal(false);
  readonly locationError = signal('');
  readonly locationSuccess = signal('');
  readonly addressSearch = signal('');

  readonly searchTerm = signal('');
  readonly selectedStatus = signal<AdminShopStatus | ''>('');
  readonly currentPage = signal(1);
  readonly totalShops = signal(0);
  readonly pageSize = 10;

  readonly shopForm = this.fb.nonNullable.group({
    shop_name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    description: ['', [Validators.maxLength(2000)]],
    phone: ['', [Validators.required, Validators.pattern(/^[0-9]{10,15}$/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    address_line: ['', [Validators.required, Validators.maxLength(255)]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    state: ['', [Validators.required, Validators.maxLength(100)]],
    postal_code: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9 -]{3,10}$/)]],
    latitude: [null as number | null, [Validators.required]],
    longitude: [null as number | null, [Validators.required]],
    shop_owner_id: [0, [Validators.required, Validators.min(1)]],
  });

  ngOnInit(): void {
    this.loadShops();
  }

  loadShops(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.adminService.getShops({
      search: this.searchTerm().trim(),
      status: this.selectedStatus(),
      page: this.currentPage(),
      limit: this.pageSize,
    }).pipe(
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.shops.set(response.shops);
          this.totalShops.set(response.total ?? response.count);
        } else {
          this.errorMessage.set(response.message || 'Unable to load shops.');
          this.toast.error(response.message || 'Unable to load shops.');
        }
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to connect to the server.'));
        this.errorMessage.set(error.error?.message || 'Unable to connect to the server.');
      },
    });
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.loadShops();
  }

  onStatusChange(value: string): void {
    this.selectedStatus.set(value as AdminShopStatus | '');
    this.currentPage.set(1);
    this.loadShops();
  }

  goToPreviousPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update((page) => page - 1);
      this.loadShops();
    }
  }

  goToNextPage(): void {
    if (this.currentPage() * this.pageSize < this.totalShops()) {
      this.currentPage.update((page) => page + 1);
      this.loadShops();
    }
  }

  openCreateShop(): void {
    this.editingShop.set(null);
    this.shopForm.reset({
      shop_name: '',
      description: '',
      phone: '',
      email: '',
      address_line: '',
      city: '',
      state: '',
      postal_code: '',
      latitude: null,
      longitude: null,
      shop_owner_id: 0,
    });
    this.ownerSearch.set('');
    this.loadEligibleOwners('');
    this.isShopFormOpen.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  openEditShop(shop: AdminShop): void {
    this.editingShop.set(shop);
    this.shopForm.reset({
      shop_name: shop.shop_name,
      description: shop.description || '',
      phone: shop.phone,
      email: shop.email,
      address_line: shop.address_line,
      city: shop.city,
      state: shop.state,
      postal_code: shop.postal_code,
      latitude: shop.latitude,
      longitude: shop.longitude,
      shop_owner_id: shop.shop_owner_id,
    });
    this.isShopFormOpen.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  closeShopForm(): void {
    if (this.isSaving()) return;
    this.isShopFormOpen.set(false);
    this.editingShop.set(null);
  }

  onOwnerSearch(value: string): void {
    this.ownerSearch.set(value);
    this.loadEligibleOwners(value.trim());
  }

  retryLoadEligibleOwners(): void {
    this.loadEligibleOwners(this.ownerSearch().trim());
  }

  private loadEligibleOwners(search: string): void {
    this.isOwnersLoading.set(true);
    this.ownerLoadError.set('');
    this.adminService.getEligibleShopOwners(search, 1, 100).pipe(
      finalize(() => this.isOwnersLoading.set(false))
    ).subscribe({
      next: (response) => {
        this.eligibleOwners.set(response.success ? response.data : []);
        if (!response.success) {
          this.ownerLoadError.set(response.message || 'Unable to load eligible owners.');
          this.toast.error(response.message || 'Unable to load eligible owners.');
        }
      },
      error: (error) => {
        this.eligibleOwners.set([]);
        this.ownerLoadError.set(error.error?.message || 'Unable to load eligible owners.');
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load eligible owners.'));
      },
    });
  }

  saveShop(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (this.shopForm.invalid) {
      this.shopForm.markAllAsTouched();
      return;
    }

    const formData = this.getShopFormData();
    const editing = this.editingShop();
    this.isSaving.set(true);

    const request = editing
      ? this.adminService.updateShop(editing.shop_id, formData)
      : this.adminService.createShop({
          ...formData,
          shop_owner_id: Number(this.shopForm.controls.shop_owner_id.value),
        });

    request.pipe(
      finalize(() => this.isSaving.set(false))
    ).subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage.set(response.message || 'Unable to save shop.');
          return;
        }
        this.successMessage.set(response.message);
        this.isShopFormOpen.set(false);
        this.editingShop.set(null);
        this.loadShops();
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to save shop.');
      },
    });
  }

  private getShopFormData(): AdminShopFormData {
    const form = this.shopForm.getRawValue();
    return {
      shop_name: form.shop_name.trim(),
      description: form.description.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address_line: form.address_line.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      postal_code: form.postal_code.trim(),
      latitude: form.latitude,
      longitude: form.longitude,
    };
  }

  detectMyLocation(): void {
    this.locationLoading.set(true);
    this.locationError.set('');
    this.locationSuccess.set('');
    void this.locationService.getBrowserLocation()
      .then((coordinates) => this.selectLocation(coordinates))
      .catch((error: unknown) => {
        this.locationError.set(error instanceof Error ? error.message : 'Unable to detect location.');
        this.toast.warning(error instanceof Error ? error.message : 'Unable to detect location.');
      })
      .finally(() => this.locationLoading.set(false));
  }

  selectLocation(coordinates: Coordinates): void {
    this.locationError.set('');
    this.locationSuccess.set('');
    this.locationLoading.set(true);

    this.shopForm.patchValue({
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    });

    void this.locationService.reverseGeocode(coordinates)
      .then((address) => {
        this.shopForm.patchValue({
          address_line: address.address_line || this.shopForm.controls.address_line.value,
          city: address.city || this.shopForm.controls.city.value,
          state: address.state || this.shopForm.controls.state.value,
          postal_code: address.postal_code || this.shopForm.controls.postal_code.value,
        });
        this.locationSuccess.set(address.display_name
          ? `Location selected: ${address.display_name}`
          : 'Location selected. Review the address fields before saving.');
      })
      .catch((error: unknown) => {
        const message = error instanceof Error
          ? `Coordinates selected, but reverse geocoding failed: ${error.message}`
          : 'Coordinates selected, but reverse geocoding failed.';
        this.locationError.set(message);
        this.toast.warning(message);
      })
      .finally(() => this.locationLoading.set(false));
  }

  searchAddress(): void {
    const query = this.addressSearch().trim();
    if (!query) {
      this.locationError.set('Enter an address to search.');
      this.toast.warning('Enter an address to search.');
      return;
    }

    this.locationLoading.set(true);
    this.locationError.set('');
    void this.locationService.searchAddress(query)
      .then((coordinates) => {
        if (!coordinates) {
          this.locationError.set('No matching location was found. Try a more specific address.');
          this.toast.info('No matching location was found. Try a more specific address.');
          return;
        }
        void this.selectLocation(coordinates);
      })
      .catch((error: unknown) => {
        this.locationError.set(error instanceof Error ? error.message : 'Address lookup failed.');
        this.toast.error(error instanceof Error ? error.message : 'Address lookup failed.');
      })
      .finally(() => this.locationLoading.set(false));
  }

  viewShop(shop: AdminShop): void {
    this.selectedShop.set(null);
    this.isDetailLoading.set(true);
    this.errorMessage.set('');

    this.adminService.getShopById(shop.shop_id).pipe(
      finalize(() => this.isDetailLoading.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.selectedShop.set(response.shop);
          this.assignmentOwnerId.set(response.shop.shop_owner_id);
          this.loadEligibleOwners('');
        } else {
          this.errorMessage.set(response.message || 'Unable to load shop details.');
          this.toast.error(response.message || 'Unable to load shop details.');
        }
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to load shop details.');
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load shop details.'));
      },
    });
  }

  assignOwner(): void {
    const shop = this.selectedShop();
    const ownerId = this.assignmentOwnerId();
    if (!shop || !ownerId || ownerId === shop.shop_owner_id || this.isAssigningOwner()) {
      return;
    }

    this.isAssigningOwner.set(true);
    this.errorMessage.set('');
    this.adminService.assignShopOwner(shop.shop_id, { shop_owner_id: ownerId }).pipe(
      finalize(() => this.isAssigningOwner.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.selectedShop.set(response.shop);
          this.successMessage.set(response.message);
          this.loadShops();
        } else {
          this.errorMessage.set(response.message || 'Unable to assign Shop Owner.');
        }
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to assign Shop Owner.');
      },
    });
  }

  updateShopStatus(shop: AdminShop, status: AdminShopStatus): void {
    if (shop.status === status || this.isUpdating()) return;
    this.errorMessage.set('');
    this.successMessage.set('');
    this.isUpdating.set(true);

    this.adminService.updateShopStatus(shop.shop_id, { status }).pipe(
      finalize(() => this.isUpdating.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.successMessage.set(response.message || 'Shop status updated successfully.');
          this.selectedShop.set(null);
          this.loadShops();
        } else {
          this.errorMessage.set(response.message || 'Unable to update shop status.');
        }
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to update shop status.');
      },
    });
  }

  closeShopDetails(): void {
    this.selectedShop.set(null);
  }

  getStatusClass(status: AdminShopStatus): string {
    const classes: Record<AdminShopStatus, string> = {
      pending: 'bg-amber-50 text-amber-700',
      active: 'bg-green-50 text-green-700',
      inactive: 'bg-gray-100 text-gray-600',
      blocked: 'bg-red-50 text-red-700',
    };
    return classes[status];
  }

  getStatusLabel(status: AdminShopStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }

  isVerified(value: boolean | number): boolean {
    return value === true || value === 1;
  }
}
