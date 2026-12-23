import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-loading-state',
  standalone: true,
  template: `
    <div
      class="flex items-center justify-center gap-3 py-10 text-sm font-medium text-[var(--qb-muted)]"
      role="status"
      aria-live="polite"
    >
      <span
        class="size-5 animate-spin rounded-full border-2 border-[var(--qb-border)] border-t-[var(--qb-green)]"
        aria-hidden="true"
      ></span>
      <span>{{ message }}</span>
    </div>
  `,
})
export class LoadingStateComponent {
  @Input() message = 'Loading...';
}
