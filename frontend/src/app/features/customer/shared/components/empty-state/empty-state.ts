import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  template: `
    <section class="mx-auto flex max-w-lg flex-col items-center px-5 py-12 text-center">
      <span
        class="flex size-12 items-center justify-center rounded-full bg-[var(--qb-surface-muted)] text-2xl text-[var(--qb-primary)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" class="size-6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          <path d="m4 7 8-4 8 4-8 4-8-4Z"/>
          <path d="M4 7v10l8 4 8-4V7"/>
          <path d="M12 11v10"/>
        </svg>
      </span>
      <h2 class="mt-4 text-base font-semibold text-[var(--qb-ink)]">
        {{ title }}
      </h2>
      @if (message) {
        <p class="mt-2 text-sm leading-6 text-[var(--qb-muted)]">
          {{ message }}
        </p>
      }
      @if (actionLabel) {
        <button
          type="button"
          class="mt-5 min-h-11 rounded-xl border border-[var(--qb-border)] bg-[var(--qb-surface)] px-5 py-2 text-sm font-semibold text-[var(--qb-primary)] transition hover:bg-[var(--qb-surface-muted)]"
          (click)="action.emit()"
        >
          {{ actionLabel }}
        </button>
      }
    </section>
  `,
})
export class EmptyStateComponent {
  @Input() title = 'Nothing here yet';
  @Input() message = '';
  @Input() actionLabel = '';
  @Output() readonly action = new EventEmitter<void>();
}
