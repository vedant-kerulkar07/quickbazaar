import { Component, inject, OnInit, signal } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ShopOwnerReportData } from '../../models/shop-owner-report.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './reports.html',
})
export class ShopOwnerReportsComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  readonly data = signal<ShopOwnerReportData | null>(null);
  readonly isLoading = signal(true);
  readonly isExporting = signal(false);
  readonly error = signal('');
  dateFrom = '';
  dateTo = '';

  ngOnInit(): void {
    const today = new Date();
    this.dateTo = this.formatDate(today);
    this.dateFrom = this.formatDate(new Date(today.getTime() - 29 * 86400000));
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.error.set('');
    this.owner.getReports(this.dateFrom, this.dateTo).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ data }) => this.data.set(data),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load reports.'));
        this.error.set(error.error?.message || 'Unable to load reports.');
      },
    });
  }

  export(): void {
    this.isExporting.set(true);
    this.error.set('');
    this.owner.exportReports(this.dateFrom, this.dateTo).pipe(finalize(() => this.isExporting.set(false))).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'shop-owner-report.csv';
        link.click();
        URL.revokeObjectURL(url);
        this.toast.success('Report exported successfully.');
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to export report.'));
        this.error.set(error.error?.message || 'Unable to export report.');
      },
    });
  }

  maxDailyRevenue(data: ShopOwnerReportData): number {
    return Math.max(1, ...data.dailySales.map((item) => Number(item.revenue)));
  }

  private formatDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
