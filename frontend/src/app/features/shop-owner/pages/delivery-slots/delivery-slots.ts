import { Component, inject, OnInit, signal } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { DeliverySlot, Shop } from '../../models/shop-owner.model';
import { ShopOwnerService } from '../../services/shop-owner.service';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [FormsModule, SlicePipe],
  templateUrl: './delivery-slots.html',
})
export class ShopOwnerDeliverySlotsComponent implements OnInit {
  private readonly owner = inject(ShopOwnerService);
  private readonly toast = inject(ToastService);
  readonly shopId = signal<number | null>(null);
  readonly shops = signal<Shop[]>([]);
  readonly slots = signal<DeliverySlot[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly editingId = signal<number | null>(null);
  filterDate = '';
  slot_date = '';
  start_time = '';
  end_time = '';
  max_orders = 1;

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
    this.owner.getDeliverySlots(id, this.filterDate || undefined).pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: ({ data }) => this.slots.set(data),
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load delivery slots.'));
        this.error.set(error.error?.message || 'Unable to load delivery slots.');
      },
    });
  }

  edit(slot: DeliverySlot): void {
    this.editingId.set(slot.id);
    this.slot_date = slot.slot_date.slice(0, 10);
    this.start_time = slot.start_time.slice(0, 5);
    this.end_time = slot.end_time.slice(0, 5);
    this.max_orders = slot.max_orders;
  }

  resetForm(): void {
    this.editingId.set(null);
    this.slot_date = '';
    this.start_time = '';
    this.end_time = '';
    this.max_orders = 1;
  }

  save(): void {
    const id = this.shopId();
    if (!id || !this.slot_date || !this.start_time || !this.end_time ||
      this.end_time <= this.start_time || !Number.isInteger(Number(this.max_orders)) ||
      Number(this.max_orders) < 1 || Number(this.max_orders) > 1000) {
      this.error.set('Provide a valid date, a later end time and capacity from 1 to 1000.');
      this.toast.warning('Provide a valid date, a later end time and capacity from 1 to 1000.');
      return;
    }
    this.error.set('');
    this.message.set('');
    this.isSaving.set(true);
    const payload = {
      slot_date: this.slot_date,
      start_time: this.start_time,
      end_time: this.end_time,
      max_orders: Number(this.max_orders),
    };
    const request = this.editingId()
      ? this.owner.updateDeliverySlot(id, this.editingId()!, payload)
      : this.owner.createDeliverySlot(id, payload);
    request.pipe(finalize(() => this.isSaving.set(false))).subscribe({
      next: () => {
        this.message.set(this.editingId() ? 'Delivery slot updated.' : 'Delivery slot created.');
        this.resetForm();
        this.load();
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to save delivery slot.'),
    });
  }

  toggle(slot: DeliverySlot): void {
    const id = this.shopId();
    if (!id) return;
    const status = slot.status === 'active' ? 'inactive' : 'active';
    this.owner.updateDeliverySlotStatus(id, slot.id, status).subscribe({
      next: () => this.load(),
      error: (error) => this.error.set(error.error?.message || 'Unable to change slot status.'),
    });
  }

  remove(slot: DeliverySlot): void {
    const id = this.shopId();
    if (!id || !window.confirm(`Delete delivery slot on ${slot.slot_date.slice(0, 10)}?`)) return;
    this.owner.deleteDeliverySlot(id, slot.id).subscribe({
      next: () => {
        this.message.set('Delivery slot deleted.');
        this.load();
      },
      error: (error) => this.error.set(error.error?.message || 'Unable to delete delivery slot.'),
    });
  }
}
