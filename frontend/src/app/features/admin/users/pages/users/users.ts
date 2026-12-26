import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';

import { AdminService } from '../../../services/admin.service';
import {
  AdminUser,
  AdminUserRole,
  AdminUserStatus,
} from '../../../models/admin-user.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './users.html',
  styleUrl: './users.css',
})
export class UsersComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly users = signal<AdminUser[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly searchTerm = signal('');
  readonly selectedRole = signal<AdminUserRole | ''>('');
  readonly selectedStatus = signal<AdminUserStatus | ''>('');

  readonly currentPage = signal(1);
  readonly pageSize = 10;
  readonly totalUsers = signal(0);

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.adminService.getUsers({
      search: this.searchTerm().trim(),
      role: this.selectedRole(),
      status: this.selectedStatus(),
      page: this.currentPage(),
      limit: this.pageSize,
    }).subscribe({
      next: (response) => {
        if (response.success) {
          this.users.set(response.users);
          this.totalUsers.set(response.count);
        } else {
          this.errorMessage.set(
            response.message || 'Unable to load users.'
          );
          this.toast.error(response.message || 'Unable to load users.');
        }

        this.isLoading.set(false);
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load users.'));
        this.errorMessage.set(
          error.error?.message || 'Unable to connect to the server.'
        );
        this.isLoading.set(false);
      },
    });
  }

  onSearchChange(value: string): void {
    this.searchTerm.set(value);
    this.currentPage.set(1);
    this.loadUsers();
  }

  onRoleChange(value: string): void {
    this.selectedRole.set(value as AdminUserRole | '');
    this.currentPage.set(1);
    this.loadUsers();
  }

  onStatusChange(value: string): void {
    this.selectedStatus.set(value as AdminUserStatus | '');
    this.currentPage.set(1);
    this.loadUsers();
  }

  goToPreviousPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update((page) => page - 1);
      this.loadUsers();
    }
  }

  goToNextPage(): void {
    if (this.users().length === this.pageSize) {
      this.currentPage.update((page) => page + 1);
      this.loadUsers();
    }
  }

  updateUserStatus(user: AdminUser, status: AdminUserStatus): void {
    if (user.status === status) return;

    this.adminService.updateUserStatus(user.user_id, { status }).subscribe({
      next: (response) => {
        if (response.success) {
          this.loadUsers();
        } else {
          this.errorMessage.set(
            response.message || 'Unable to update user status.'
          );
        }
      },
      error: (error) => {
        this.errorMessage.set(
          error.error?.message || 'Unable to update user status.'
        );
      },
    });
  }

  getRoleLabel(role: AdminUserRole): string {
    const labels: Record<AdminUserRole, string> = {
      customer: 'Customer',
      shop_owner: 'Shop Owner',
      delivery_boy: 'Delivery Partner',
      admin: 'Admin',
    };

    return labels[role];
  }

  getStatusLabel(status: AdminUserStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
  }
}