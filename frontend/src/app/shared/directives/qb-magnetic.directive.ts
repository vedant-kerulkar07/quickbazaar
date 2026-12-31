import { Directive, HostListener, OnDestroy, ElementRef, inject } from '@angular/core';

@Directive({
  selector: '[qbMagnetic]',
  standalone: true,
})
export class QbMagneticDirective implements OnDestroy {
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private active = false;

  @HostListener('pointerenter')
  onPointerEnter(): void {
    this.active =
      window.matchMedia('(pointer: fine)').matches &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  @HostListener('pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.active) return;

    const rect = this.element.getBoundingClientRect();
    const x = (event.clientX - (rect.left + rect.width / 2)) * 0.12;
    const y = (event.clientY - (rect.top + rect.height / 2)) * 0.12;
    this.element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }

  @HostListener('pointerleave')
  onPointerLeave(): void {
    this.active = false;
    this.element.style.transform = '';
  }

  @HostListener('pointercancel')
  onPointerCancel(): void {
    this.active = false;
    this.element.style.transform = '';
  }

  @HostListener('lostpointercapture')
  onLostPointerCapture(): void {
    this.active = false;
    this.element.style.transform = '';
  }

  ngOnDestroy(): void {
    this.element.style.transform = '';
  }
}
