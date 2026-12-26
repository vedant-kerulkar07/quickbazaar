import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AdminService } from '../../../services/admin.service';
import {
  AdminShopOwner,
  AdminShopOwnerQuery,
  AdminShopOwnerDetailsResponse,
  AdminAssignedShop,
  CreatedShopOwner,
} from '../../../models/admin-shop-owner.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-admin-shop-owners',
  standalone: true,
  imports: [DatePipe, TitleCasePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './shop-owners.html',
  styleUrl: './shop-owners.css',
})
export class ShopOwnersComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminService = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly isCreating = signal(false);
  readonly ownersLoading = signal(false);
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly createdOwner = signal<CreatedShopOwner | null>(null);
  readonly selectedOwner = signal<AdminShopOwner | null>(null);
  readonly owners = signal<AdminShopOwner[]>([]);
  readonly isOwnerDetailsLoading = signal(false);
  readonly actionOwnerId = signal<number | null>(null);

  readonly searchTerm = signal('');
  readonly selectedStatus = signal<AdminShopOwner['status'] | ''>('');
  readonly selectedVerification = signal<AdminShopOwnerQuery['verification']>('');
  readonly selectedAssignment = signal<AdminShopOwnerQuery['assignment']>('');
  readonly currentPage = signal(1);
  readonly totalOwners = signal(0);
  readonly totalPages = signal(0);
  readonly pageSize = 10;

  readonly ownerForm = this.fb.nonNullable.group({
    full_name: ['', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(100),
    ]],
    email: ['', [
      Validators.required,
      Validators.email,
      Validators.maxLength(150),
    ]],
    phone: ['', [
      Validators.required,
      Validators.pattern(/^[0-9]{10,15}$/),
    ]],
  });

  get fullName() {
    return this.ownerForm.controls.full_name;
  }

  get email() {
    return this.ownerForm.controls.email;
  }

  get phone() {
    return this.ownerForm.controls.phone;
  }

  ngOnInit(): void {
    this.loadOwners();
  }

  loadOwners(): void {
    this.ownersLoading.set(true);
    this.errorMessage.set('');
    this.adminService.getShopOwners(this.getQuery()).pipe(
      finalize(() => this.ownersLoading.set(false))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.owners.set(response.data);
          this.totalOwners.set(response.pagination.total);
          this.totalPages.set(response.pagination.totalPages);
        } else {
          this.errorMessage.set(response.message || 'Unable to load Shop Owners.');
          this.toast.error(response.message || 'Unable to load Shop Owners.');
        }
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load Shop Owners.'));
        this.errorMessage.set(error.error?.message || 'Unable to load Shop Owners.');
      },
    });
  }

  private getQuery(): AdminShopOwnerQuery {
    return {
      search: this.searchTerm().trim(),
      status: this.selectedStatus(),
      verification: this.selectedVerification(),
      assignment: this.selectedAssignment(),
      page: this.currentPage(),
      limit: this.pageSize,
    };
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.loadOwners();
  }

  onStatusChange(value: string): void {
    this.selectedStatus.set(value as AdminShopOwner['status'] | '');
    this.currentPage.set(1);
    this.loadOwners();
  }

  onVerificationChange(value: string): void {
    this.selectedVerification.set(value as AdminShopOwnerQuery['verification']);
    this.currentPage.set(1);
    this.loadOwners();
  }

  onAssignmentChange(value: string): void {
    this.selectedAssignment.set(value as AdminShopOwnerQuery['assignment']);
    this.currentPage.set(1);
    this.loadOwners();
  }

  goToPreviousPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update((page) => page - 1);
      this.loadOwners();
    }
  }

  goToNextPage(): void {
    if (this.currentPage() < this.totalPages()) {
      this.currentPage.update((page) => page + 1);
      this.loadOwners();
    }
  }

  createShopOwner(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.createdOwner.set(null);

    if (this.ownerForm.invalid) {
      this.ownerForm.markAllAsTouched();
      return;
    }

    this.isCreating.set(true);
    this.adminService.createShopOwner(this.ownerForm.getRawValue()).pipe(
      finalize(() => this.isCreating.set(false))
    ).subscribe({
      next: (response) => {
        if (!response.success) {
          this.errorMessage.set(response.message || 'Unable to create Shop Owner account.');
          return;
        }
        this.createdOwner.set(response.shop_owner);
        this.successMessage.set(response.message || 'Invitation sent successfully.');
        this.ownerForm.reset();
        this.currentPage.set(1);
        this.loadOwners();
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message || 'Unable to create Shop Owner account. Please try again.'
        );
      },
    });
  }

  viewOwner(owner: AdminShopOwner): void {
    this.isOwnerDetailsLoading.set(true);
    this.selectedOwner.set(null);
    this.adminService.getShopOwnerById(owner.user_id).pipe(
      finalize(() => this.isOwnerDetailsLoading.set(false))
    ).subscribe({
      next: (response: AdminShopOwnerDetailsResponse) => {
        if (response.success) {
          this.selectedOwner.set(response.data);
        } else {
          this.errorMessage.set(response.message || 'Unable to load owner details.');
          this.toast.error(response.message || 'Unable to load owner details.');
        }
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load owner details.'));
        this.errorMessage.set(error.error?.message || 'Unable to load owner details.');
      },
    });
  }

  approveOwner(owner: AdminShopOwner): void {
    if (!this.isVerified(owner.email_verified) || owner.status !== 'pending') return;
    this.actionOwnerId.set(owner.user_id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.adminService.approveShopOwner(owner.user_id).pipe(
      finalize(() => this.actionOwnerId.set(null))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.successMessage.set(response.message || 'Shop Owner approved.');
          this.loadOwners();
          if (this.selectedOwner()?.user_id === owner.user_id) this.viewOwner(owner);
        } else {
          this.errorMessage.set(response.message || 'Unable to approve Shop Owner.');
        }
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to approve Shop Owner.');
      },
    });
  }

  resendInvitation(owner: AdminShopOwner): void {
    if (this.isVerified(owner.email_verified) || owner.status !== 'pending') return;
    this.actionOwnerId.set(owner.user_id);
    this.errorMessage.set('');
    this.successMessage.set('');
    this.adminService.resendShopOwnerInvitation(owner.user_id).pipe(
      finalize(() => this.actionOwnerId.set(null))
    ).subscribe({
      next: (response) => {
        if (response.success) {
          this.successMessage.set(response.message || 'Invitation resent.');
        } else {
          this.errorMessage.set(response.message || 'Unable to resend invitation.');
        }
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to resend invitation.');
      },
    });
  }

  dismissCreatedOwner(): void {
    this.createdOwner.set(null);
    this.successMessage.set('');
  }

  closeOwnerDetails(): void {
    this.selectedOwner.set(null);
  }

  isVerified(value: boolean | number): boolean {
    return value === true || value === 1;
  }

  getAssignedShopNames(shops: AdminAssignedShop[]): string[] {
    return shops.map((shop) => shop.shop_name);
  }

  getStatusClass(status: AdminShopOwner['status']): string {
    const classes: Record<AdminShopOwner['status'], string> = {
      pending: 'bg-amber-50 text-amber-700',
      active: 'bg-green-50 text-green-700',
      inactive: 'bg-gray-100 text-gray-600',
      blocked: 'bg-red-50 text-red-700',
    };
    return classes[status];
  }
}
