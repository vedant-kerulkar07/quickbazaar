import { AfterViewInit, Directive, ElementRef, inject, NgZone, OnDestroy } from '@angular/core';

@Directive({
  selector: '[qbTabPill]',
  standalone: true,
})
export class QbTabPillDirective implements AfterViewInit, OnDestroy {
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly zone = inject(NgZone);
  private observer?: MutationObserver;
  private resizeObserver?: ResizeObserver;
  private activeElement?: HTMLElement;
  private frameId?: number;
  private readonly onWindowResize = (): void => this.scheduleUpdate();

  ngAfterViewInit(): void {
    this.element.classList.add('qb-tab-pill');
    if (getComputedStyle(this.element).position === 'static') {
      this.element.style.position = 'relative';
    }
    this.zone.runOutsideAngular(() => {
      this.scheduleUpdate();
      this.observer = new MutationObserver(() => this.update());
      this.observer.observe(this.element, {
        attributes: true,
        attributeFilter: ['class'],
        subtree: true,
      });
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.scheduleUpdate());
      } else {
        window.addEventListener('resize', this.onWindowResize);
      }
      this.observeActiveElement();
    });
  }

  private update(): void {
    this.observeActiveElement();
    const active = this.element.querySelector('a.router-link-active, a[aria-current="page"], [aria-selected="true"]') as HTMLElement | null;
    if (!active) {
      this.element.style.setProperty('--qb-pill-width', '0px');
      this.element.style.setProperty('--qb-pill-height', '0px');
      return;
    }

    const hostRect = this.element.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    this.element.style.setProperty('--qb-pill-x', `${activeRect.left - hostRect.left}px`);
    this.element.style.setProperty('--qb-pill-y', `${activeRect.top - hostRect.top}px`);
    this.element.style.setProperty('--qb-pill-width', `${activeRect.width}px`);
    this.element.style.setProperty('--qb-pill-height', `${activeRect.height}px`);
  }

  private observeActiveElement(): void {
    const active = this.element.querySelector('a.router-link-active, a[aria-current="page"], [aria-selected="true"]') as HTMLElement | null;
    if (active === this.activeElement) {
      return;
    }

    if (this.activeElement) {
      this.resizeObserver?.unobserve(this.activeElement);
    }
    this.activeElement = active ?? undefined;
    if (this.activeElement) {
      this.resizeObserver?.observe(this.element);
      this.resizeObserver?.observe(this.activeElement);
    } else {
      this.resizeObserver?.observe(this.element);
    }
  }

  private scheduleUpdate(): void {
    if (this.frameId !== undefined) {
      return;
    }
    this.frameId = requestAnimationFrame(() => {
      this.frameId = undefined;
      this.update();
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onWindowResize);
    if (this.frameId !== undefined) {
      cancelAnimationFrame(this.frameId);
    }
  }
}
