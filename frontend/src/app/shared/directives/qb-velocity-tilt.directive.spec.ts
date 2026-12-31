import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { QbVelocityTiltDirective } from './qb-velocity-tilt.directive';

@Component({
  standalone: true,
  imports: [QbVelocityTiltDirective],
  template: '<article qbVelocityTilt>Card</article>',
})
class TiltHostComponent {}

describe('QbVelocityTiltDirective', () => {
  let fixture: ComponentFixture<TiltHostComponent>;

  beforeEach(async () => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) =>
      ({
        matches: query.includes('pointer: fine'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as MediaQueryList,
    ));

    await TestBed.configureTestingModule({
      imports: [TiltHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TiltHostComponent);
    fixture.detectChanges();
  });

  it('resets tilt for leave, cancellation and lost capture', () => {
    const card = fixture.nativeElement.querySelector('article') as HTMLElement;

    for (const eventName of ['pointerleave', 'pointercancel', 'lostpointercapture']) {
      card.dispatchEvent(new Event('pointerenter'));
      card.style.transform = 'perspective(900px) rotateX(2deg)';
      card.dispatchEvent(new Event(eventName));
      expect(card.style.transform).toBe('');
    }
  });
});
