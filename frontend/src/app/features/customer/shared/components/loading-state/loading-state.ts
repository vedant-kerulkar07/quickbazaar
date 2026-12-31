import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-loading-state',
  standalone: true,
  template: `
    <div
      class="qb-content-enter py-10"
      role="status"
      aria-live="polite"
    >
      <div class="rounded-2xl border border-[var(--qb-border)] bg-[var(--qb-surface)] p-5">
        <div class="mb-5 flex items-center gap-3">
          <span class="qb-skeleton size-10 shrink-0 rounded-xl" aria-hidden="true"></span>
          <div class="flex-1 space-y-2">
            <span class="qb-skeleton block h-4 w-36 max-w-[60%] rounded" aria-hidden="true"></span>
            <span class="qb-skeleton block h-3 w-52 max-w-[80%] rounded" aria-hidden="true"></span>
          </div>
        </div>
        <span class="sr-only">{{ message }}</span>
      </div>
    </div>
  `,
})
export class LoadingStateComponent {
  @Input() message = 'Loading...';
}
