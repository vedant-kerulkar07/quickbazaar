import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-error-state',
  standalone: true,
  template: `
    <section
      class="mx-auto flex max-w-lg flex-col items-center px-5 py-12 text-center"
      role="alert"
    >
      <span
        class="flex size-12 items-center justify-center rounded-full bg-red-50 text-xl font-bold text-red-700"
        aria-hidden="true"
      >
        !
      </span>
      <p class="mt-4 text-base font-semibold text-[var(--qb-ink)]">
        {{ message }}
      </p>
      @if (retryable) {
        <button
          type="button"
          class="mt-5 min-h-11 rounded-xl bg-[var(--qb-primary)] px-5 py-2 text-sm font-semibold !text-white transition hover:bg-[var(--qb-primary-strong)]"
          (click)="retry.emit()"
        >
          {{ retryLabel }}
        </button>
      }
    </section>
  `,
})
export class ErrorStateComponent {
  @Input() message = 'Something went wrong. Please try again.';
  @Input() retryLabel = 'Try again';
  @Input() retryable = true;
  @Output() readonly retry = new EventEmitter<void>();
}
