import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { finalize } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { AdminReportsData } from '../../../models/admin-report.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  standalone: true,
  selector: 'app-admin-reports',
  imports: [CommonModule],
  templateUrl: './reports.html',
})
export class AdminReportsComponent implements OnInit {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  readonly data = signal<AdminReportsData | null>(null);
  readonly isLoading = signal(false);
  readonly isExporting = signal(false);
  readonly errorMessage = signal('');
  readonly preset = signal('30');
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  ngOnInit(): void { this.applyPreset('30'); }

  applyPreset(preset: string): void {
    this.preset.set(preset);
    const today = new Date();
    const to = this.formatDate(today);
    let from = '';
    if (preset === 'today') from = to;
    if (preset === '7') from = this.formatDate(new Date(today.getTime() - 6 * 86400000));
    if (preset === '30') from = this.formatDate(new Date(today.getTime() - 29 * 86400000));
    if (preset === 'month') from = this.formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
    if (preset === 'custom') { this.load(); return; }
    this.dateFrom.set(from); this.dateTo.set(to); this.load();
  }

  setFrom(value: string): void { this.preset.set('custom'); this.dateFrom.set(value); this.load(); }
  setTo(value: string): void { this.preset.set('custom'); this.dateTo.set(value); this.load(); }

  load(): void {
    this.isLoading.set(true); this.errorMessage.set('');
    this.admin.getReports(this.dateFrom(), this.dateTo()).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: (response) => this.data.set(response.data),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load reports.'));
        this.errorMessage.set(error.error?.message || 'Unable to load reports');
      }
    });
  }

  exportCsv(): void {
    if (this.isExporting()) return;
    this.isExporting.set(true);
    this.admin.exportReport(this.dateFrom(), this.dateTo()).pipe(finalize(() => this.isExporting.set(false))).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = 'quickbazaar-report.csv'; link.click();
        URL.revokeObjectURL(url);
        this.toast.success('Report exported successfully.');
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to export report.'));
        this.errorMessage.set('Unable to export report');
      }
    });
  }

  max(values: number[]): number { return Math.max(1, ...values); }
  maxDailyRevenue(data: AdminReportsData): number {
    return this.max(data.dailySales.map((item) => Number(item.revenue)));
  }
  maxStatusCount(data: AdminReportsData): number {
    return this.max(data.orderStatusDistribution.map((item) => Number(item.count)));
  }
  maxPaymentCount(data: AdminReportsData): number {
    return this.max(data.paymentStatusDistribution.map((item) => Number(item.count)));
  }
  label(value: string): string { return value ? value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Unknown'; }
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
