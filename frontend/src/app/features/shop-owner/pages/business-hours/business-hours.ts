import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { BusinessHour, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

const WEEK: BusinessHour[] = [
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
].map((day_of_week) => ({
  day_of_week,
  opening_time: '09:00',
  closing_time: '18:00',
  is_closed: false,
}));

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './business-hours.html',
})
export class ShopOwnerBusinessHoursComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly shopId = signal<number | null>(null);
  readonly shops = signal<Shop[]>([]);
  readonly hours = signal<BusinessHour[]>([]);
  readonly error = signal('');
  readonly message = signal('');

  ngOnInit(): void {
    this.owner.getMyShops().subscribe({
      next: ({ shops }) => {
        this.shops.set(shops);
        const shop = shops[0];
        if (!shop) {
          this.error.set('No shop is available to manage.');
          this.isLoading.set(false);
          return;
        }
        this.shopId.set(shop.id);
        this.loadHours();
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
    this.loadHours();
  }

  loadHours(): void {
    const id = this.shopId();
    if (!id) return;
    this.isLoading.set(true);
    this.owner.getBusinessHours(id).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ data }) => {
        const stored = new Map(data.map((item) => [item.day_of_week, item]));
        this.hours.set(WEEK.map((day) => {
          const current = stored.get(day.day_of_week);
          return current ? {
            ...current,
            opening_time: current.opening_time?.slice(0, 5) || null,
            closing_time: current.closing_time?.slice(0, 5) || null,
            is_closed: Boolean(current.is_closed),
          } : { ...day };
        }));
      },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load business hours.'));
        this.error.set(error.error?.message || 'Unable to load business hours.');
      },
    });
  }

  patch(index: number, patch: Partial<BusinessHour>): void {
    this.hours.update((items) => items.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  isClosed(day: BusinessHour): boolean {
    return Boolean(day.is_closed);
  }

  save(): void {
    const id = this.shopId();
    if (!id) return;
    const invalidRange = this.hours().some((day) =>
      !day.is_closed && (!day.opening_time || !day.closing_time || day.closing_time <= day.opening_time),
    );
    if (invalidRange) {
      this.error.set('Each open day must have a closing time later than its opening time.');
      this.toast.warning('Each open day must have a closing time later than its opening time.');
      return;
    }
    this.error.set('');
    this.message.set('');
    this.isSaving.set(true);
    this.owner.updateBusinessHours(id, this.hours()).pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: ({ data }) => {
        this.hours.set(data.map((day) => ({
          ...day,
          opening_time: day.opening_time?.slice(0, 5) || null,
          closing_time: day.closing_time?.slice(0, 5) || null,
          is_closed: Boolean(day.is_closed),
        })));
        this.message.set('Business hours saved.');
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to save business hours.'),
    });
  }
}
