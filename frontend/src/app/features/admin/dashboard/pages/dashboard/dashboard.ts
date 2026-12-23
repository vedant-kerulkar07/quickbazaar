import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';

import { AdminService } from '../../../services/admin.service';
import { AdminDashboardStats } from '../../../models/admin-dashboard.model';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [DecimalPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardComponent implements OnInit {
  private readonly adminService = inject(AdminService);

  readonly stats = signal<AdminDashboardStats | null>(null);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.adminService.getDashboardStats().subscribe({
      next: (response) => {
        if (response.success) {
          this.stats.set(response.stats);
        } else {
          this.errorMessage.set(
            response.message || 'Unable to load dashboard statistics.'
          );
        }

        this.isLoading.set(false);
      },

      error: (error) => {
        this.errorMessage.set(
          error.error?.message ||
            'Unable to connect to the server. Please try again.'
        );

        this.isLoading.set(false);
      },
    });
  }
}