import { Directive, HostListener, ElementRef, inject, OnDestroy } from '@angular/core';

@Directive({
  selector: '[qbVelocityTilt]',
  standalone: true,
})
export class QbVelocityTiltDirective implements OnDestroy {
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
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    const rotateX = Math.max(-2.5, Math.min(2.5, py * -5));
    const rotateY = Math.max(-3.5, Math.min(3.5, px * 7));

    this.element.style.transform =
      `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(2px)`;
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
    this.active = false;
    this.element.style.transform = '';
  }
}
