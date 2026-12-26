import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Holiday, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './holidays.html',
})
export class ShopOwnerHolidaysComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  readonly shopId = signal<number | null>(null);
  readonly shops = signal<Shop[]>([]);
  readonly holidays = signal<Holiday[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editingId = signal<number | null>(null);
  start_date = '';
  end_date = '';
  reason = '';

  ngOnInit(): void {
    this.owner.getMyShops().subscribe({
      next: ({ shops }) => {
        this.shops.set(shops);
        if (!shops[0]) {
          this.error.set('No shop is available to manage.');
          this.isLoading.set(false);
          return;
        }
        this.shopId.set(shops[0].id);
        this.load();
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load your shops.'));
        this.error.set(error.error?.message || 'Unable to load your shops.');
        this.isLoading.set(false);
      },
    });
  }

  selectShop(id: number): void {
    if (!this.shops().some((shop) => shop.id === Number(id))) return;
    this.shopId.set(Number(id));
    this.resetForm();
    this.load();
  }

  load(): void {
    const id = this.shopId();
    if (!id) return;
    this.isLoading.set(true);
    this.owner.getHolidays(id).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ data }) => this.holidays.set(data),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load holidays.'));
        this.error.set(error.error?.message || 'Unable to load holidays.');
      },
    });
  }

  edit(holiday: Holiday): void {
    this.editingId.set(holiday.id);
    this.start_date = holiday.start_date.slice(0, 10);
    this.end_date = holiday.end_date.slice(0, 10);
    this.reason = holiday.reason || '';
  }

  resetForm(): void {
    this.editingId.set(null);
    this.start_date = '';
    this.end_date = '';
    this.reason = '';
  }

  save(): void {
    const id = this.shopId();
    if (!id || !this.start_date || !this.end_date || this.end_date < this.start_date) {
      this.error.set('Enter a valid holiday start and end date.');
      return;
    }
    const duplicate = this.holidays().some((item) =>
      item.id !== this.editingId() && item.start_date.slice(0, 10) === this.start_date &&
      item.end_date.slice(0, 10) === this.end_date,
    );
    if (duplicate) {
      this.error.set('This holiday date range already exists.');
      this.toast.warning('This holiday date range already exists.');
      return;
    }
    this.error.set('');
    this.message.set('');
    this.isSaving.set(true);
    const payload = { start_date: this.start_date, end_date: this.end_date, reason: this.reason || null };
    const request = this.editingId()
      ? this.owner.updateHoliday(id, this.editingId()!, payload)
      : this.owner.createHoliday(id, payload);
    request.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.message.set(this.editingId() ? 'Holiday updated.' : 'Holiday added.');
        this.resetForm();
        this.load();
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to save holiday.'),
    });
  }

  toggle(holiday: Holiday): void {
    const id = this.shopId();
    if (!id) return;
    this.owner.updateHolidayStatus(id, holiday.id, !Boolean(holiday.is_active)).subscribe({
      next: () => this.load(),
      error: (error) => this.error.set(error.error?.message || 'Unable to update holiday status.'),
    });
  }

  remove(holiday: Holiday): void {
    const id = this.shopId();
    if (!id || !window.confirm(`Delete holiday ${holiday.start_date.slice(0, 10)}?`)) return;
    this.owner.deleteHoliday(id, holiday.id).subscribe({
      next: () => {
        this.message.set('Holiday deleted.');
        this.load();
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to delete holiday.'),
    });
  }
}
