import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  AddressType,
  CustomerAddress,
  CustomerAddressInput,
} from '../../models/address.model';
import { CustomerAddressService } from '../../services/customer-address.service';
import { AddressFormComponent } from '../../components/address-form/address-form';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-customer-address-book',
  standalone: true,
  imports: [
    AddressFormComponent,
    ErrorStateComponent,
    LoadingStateComponent,
  ],
  templateUrl: './address-book.html',
})
export class AddressBookComponent implements OnInit {
  private readonly addressService = inject(CustomerAddressService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly addresses = signal<CustomerAddress[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly actionError = signal('');
  readonly actionSuccess = signal('');
  readonly formError = signal('');
  readonly formVisible = signal(false);
  readonly formLoading = signal(false);
  readonly isSaving = signal(false);
  readonly busyAddressId = signal<number | null>(null);
  readonly pendingDeleteId = signal<number | null>(null);
  readonly editingAddress = signal<CustomerAddress | null>(null);

  readonly pendingDeleteAddress = computed(
    () =>
      this.addresses().find(
        (address) => address.id === this.pendingDeleteId()
      ) ?? null
  );

  ngOnInit(): void {
    this.loadAddresses();
  }

  loadAddresses(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.addressService
      .getAddresses()
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success && response.data) {
            this.addresses.set(response.data);
          } else {
            this.addresses.set([]);
            this.toast.error(response.message || 'Unable to load saved addresses.');
            this.errorMessage.set(
              response.message || 'Unable to load saved addresses.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.addresses.set([]);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load saved addresses. Please try again.'));
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load saved addresses. Please try again.'
          );
        },
      });
  }

  addAddress(): void {
    if (this.busyAddressId() !== null || this.formLoading()) {
      return;
    }

    this.actionError.set('');
    this.formError.set('');
    this.editingAddress.set(null);
    this.formVisible.set(true);
  }

  editAddress(address: CustomerAddress): void {
    if (this.busyAddressId() !== null || this.formLoading()) {
      return;
    }

    this.actionError.set('');
    this.formError.set('');
    this.editingAddress.set(null);
    this.formVisible.set(true);
    this.formLoading.set(true);

    this.addressService
      .getAddress(address.id)
      .pipe(finalize(() => this.formLoading.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success && response.data) {
            this.editingAddress.set(response.data);
          } else {
            this.formVisible.set(false);
            this.toast.error(response.message || 'Unable to load this address.');
            this.actionError.set(
              response.message || 'Unable to load this address.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.formVisible.set(false);
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load this address. Please try again.'));
          this.actionError.set(
            error.error?.message ||
              'Unable to load this address. Please try again.'
          );
        },
      });
  }

  saveAddress(address: CustomerAddressInput): void {
    if (this.isSaving()) {
      return;
    }

    const editing = this.editingAddress();
    this.formError.set('');
    this.isSaving.set(true);

    const request = editing
      ? this.addressService.updateAddress(editing.id, address)
      : this.addressService.createAddress(address);

    request
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.formVisible.set(false);
            this.actionSuccess.set(response.message);
            this.loadAddresses();
          } else {
            this.formError.set(
              response.message || 'Unable to save this address.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.formError.set(
            error.error?.message ||
              'Unable to save this address. Please try again.'
          );
        },
      });
  }

  setDefault(address: CustomerAddress): void {
    if (this.busyAddressId() !== null || this.isDefault(address)) {
      return;
    }

    this.actionError.set('');
    this.actionSuccess.set('');
    this.busyAddressId.set(address.id);

    this.addressService
      .setDefaultAddress(address.id)
      .pipe(finalize(() => this.busyAddressId.set(null)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.actionSuccess.set(response.message);
            this.loadAddresses();
          } else {
            this.actionError.set(
              response.message || 'Unable to set the default address.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.actionError.set(
            error.error?.message ||
              'Unable to set the default address. Please try again.'
          );
        },
      });
  }

  confirmDelete(address: CustomerAddress): void {
    if (this.busyAddressId() !== null) {
      return;
    }

    this.actionError.set('');
    this.pendingDeleteId.set(address.id);
  }

  deleteAddress(): void {
    const addressId = this.pendingDeleteId();

    if (addressId === null || this.busyAddressId() !== null) {
      return;
    }

    this.actionError.set('');
    this.actionSuccess.set('');
    this.busyAddressId.set(addressId);

    this.addressService
      .deleteAddress(addressId)
      .pipe(finalize(() => this.busyAddressId.set(null)))
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.pendingDeleteId.set(null);
            this.actionSuccess.set(response.message);
            this.loadAddresses();
          } else {
            this.actionError.set(
              response.message || 'Unable to delete this address.'
            );
          }
        },
        error: (error) => {
          if (this.redirectToLogin(error)) {
            return;
          }

          this.actionError.set(
            error.error?.message ||
              'Unable to delete this address. Please try again.'
          );
        },
      });
  }

  cancelDelete(): void {
    if (this.busyAddressId() === null) {
      this.pendingDeleteId.set(null);
    }
  }

  closeForm(): void {
    if (!this.isSaving()) {
      this.formVisible.set(false);
      this.formError.set('');
    }
  }

  isDefault(address: CustomerAddress): boolean {
    return address.is_default === true || Number(address.is_default) === 1;
  }

  addressTypeLabel(type: AddressType): string {
    return type.charAt(0).toUpperCase() + type.slice(1);
  }

  private redirectToLogin(error: { status?: number }): boolean {
    if (error.status !== 401 && error.status !== 403) {
      return false;
    }

    void this.router.navigate(['/login'], {
      queryParams: { returnUrl: this.router.url },
    });
    return true;
  }
}
