import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { QbMagneticDirective } from './qb-magnetic.directive';

@Component({
  standalone: true,
  imports: [QbMagneticDirective],
  template: '<button qbMagnetic type="button">Move</button>',
})
class MagneticHostComponent {}

describe('QbMagneticDirective', () => {
  let fixture: ComponentFixture<MagneticHostComponent>;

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
      imports: [MagneticHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MagneticHostComponent);
    fixture.detectChanges();
  });

  it('clears the transform after pointer leave and cancellation', () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    button.dispatchEvent(new Event('pointerenter'));
    button.style.transform = 'translate3d(2px, 3px, 0)';

    button.dispatchEvent(new Event('pointerleave'));
    expect(button.style.transform).toBe('');

    button.dispatchEvent(new Event('pointerenter'));
    button.style.transform = 'translate3d(2px, 3px, 0)';
    button.dispatchEvent(new Event('pointercancel'));
    expect(button.style.transform).toBe('');

    button.dispatchEvent(new Event('pointerenter'));
    button.style.transform = 'translate3d(2px, 3px, 0)';
    button.dispatchEvent(new Event('lostpointercapture'));
    expect(button.style.transform).toBe('');
  });
});
