import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { forkJoin } from 'rxjs';
import { API_CONFIG } from '../../../../core/config/api.config';

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './delivery-dashboard.html',
})
export class DeliveryDashboardComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly isLoading = signal(true);
  readonly isAvailable = signal(false);
  readonly errorMessage = signal('');
  readonly profile = signal<any>(null);
  readonly orders = signal<any[]>([]);
  readonly earnings = signal<any>({});
  readonly earningHistory = signal<any[]>([]);

  ngOnInit(): void { this.load(); }

  load(): void {
    this.isLoading.set(true);
    forkJoin({
      profile: this.http.get<any>(`${API_CONFIG.baseUrl}/auth/profile`),
      orders: this.http.get<any>(`${API_CONFIG.baseUrl}/delivery-boy/orders`),
      earnings: this.http.get<any>(`${API_CONFIG.baseUrl}/delivery-boy-earnings/my/summary`),
      history: this.http.get<any>(`${API_CONFIG.baseUrl}/delivery-boy-earnings/my/history`),
    }).subscribe({
      next: (response) => {
        this.profile.set(response.profile.user);
        this.orders.set(response.orders.data || []);
        this.earnings.set(response.earnings.data || {});
        this.earningHistory.set(response.history.data || []);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.errorMessage.set(error.error?.message || 'Unable to load dashboard data.');
        this.isLoading.set(false);
      },
    });
  }

  toggleAvailability(): void {
    const next = !this.isAvailable();
    this.http.patch<any>(
      `${API_CONFIG.baseUrl}/delivery-boy/location/availability`,
      { is_available: next }
    ).subscribe({
      next: () => this.isAvailable.set(next),
      error: (error) => this.errorMessage.set(error.error?.message || 'Unable to update availability.'),
    });
  }
}
