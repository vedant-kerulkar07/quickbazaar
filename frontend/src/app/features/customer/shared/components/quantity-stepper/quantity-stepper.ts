import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-quantity-stepper',
  standalone: true,
  template: `
    <div class="inline-flex h-12 items-center overflow-hidden rounded-xl border border-[var(--qb-border)] bg-[var(--qb-surface)]">
      <button
        type="button"
        (click)="change(-1)"
        [disabled]="disabled || quantity <= 1"
        class="flex size-12 items-center justify-center text-xl font-medium text-[var(--qb-ink)] transition hover:bg-[var(--qb-surface-muted)] disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span class="flex h-full min-w-12 items-center justify-center border-x border-[var(--qb-border)] px-3 text-sm font-bold text-[var(--qb-ink)]" aria-live="polite">
        {{ quantity }}
      </span>
      <button
        type="button"
        (click)="change(1)"
        [disabled]="disabled || quantity >= max"
        class="flex size-12 items-center justify-center text-xl font-medium text-[var(--qb-ink)] transition hover:bg-[var(--qb-surface-muted)] disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  `,
})
export class QuantityStepperComponent {
  @Input() quantity = 1;
  @Input() max = 1;
  @Input() disabled = false;
  @Output() readonly quantityChange = new EventEmitter<number>();

  change(delta: number): void {
    if (this.disabled) {
      return;
    }

    const nextQuantity = this.quantity + delta;

    if (nextQuantity >= 1 && nextQuantity <= this.max) {
      this.quantityChange.emit(nextQuantity);
    }
  }
}
