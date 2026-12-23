import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-customer-order-status',
  standalone: true,
  template: `
    <span [class]="badgeClass()" [attr.aria-label]="'Status: ' + label()">
      {{ label() }}
    </span>
  `,
})
export class CustomerOrderStatusComponent {
  @Input({ required: true }) status = '';

  label(): string {
    return this.status.replace(/_/g, ' ');
  }

  badgeClass(): string {
    const status = this.status.toLowerCase();
    const base =
      'inline-flex max-w-full items-center rounded-full px-3 py-1 text-xs font-semibold capitalize';

    if (['paid', 'completed', 'delivered', 'processed', 'refunded'].includes(status)) {
      return `${base} bg-emerald-50 text-emerald-800`;
    }
    if (['cancelled', 'failed', 'rejected'].includes(status)) {
      return `${base} bg-red-50 text-red-800`;
    }
    if (['pending', 'created'].includes(status)) {
      return `${base} bg-amber-50 text-amber-900`;
    }
    return `${base} bg-[var(--qb-surface-muted)] text-[var(--qb-muted)]`;
  }
}
