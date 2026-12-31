import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { QbTabPillDirective } from './qb-tab-pill.directive';

@Component({
  standalone: true,
  imports: [QbTabPillDirective],
  template: `
    <nav qbTabPill>
      <a href="/one" aria-current="page">One</a>
      <a href="/two">Two</a>
    </nav>
  `,
})
class TabPillHostComponent {}

describe('QbTabPillDirective', () => {
  let fixture: ComponentFixture<TabPillHostComponent>;

  beforeEach(async () => {
    class ResizeObserverMock {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }

    vi.stubGlobal('ResizeObserver', ResizeObserverMock);
    await TestBed.configureTestingModule({
      imports: [TabPillHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TabPillHostComponent);
    fixture.detectChanges();
  });

  it('positions the pill from the active navigation element', async () => {
    await fixture.whenStable();

    const nav = fixture.nativeElement.querySelector('nav') as HTMLElement;
    const active = nav.querySelector('[aria-current="page"]') as HTMLElement;

    vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: 200,
      height: 60,
      right: 210,
      bottom: 80,
      x: 10,
      y: 20,
      toJSON: () => ({}),
    });
    vi.spyOn(active, 'getBoundingClientRect').mockReturnValue({
      left: 20,
      top: 30,
      width: 80,
      height: 40,
      right: 100,
      bottom: 70,
      x: 20,
      y: 30,
      toJSON: () => ({}),
    });

    nav.setAttribute('data-pill-refresh', 'true');
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(nav.style.getPropertyValue('--qb-pill-x')).toBe('10px');
    expect(nav.style.getPropertyValue('--qb-pill-y')).toBe('10px');
    expect(nav.style.getPropertyValue('--qb-pill-width')).toBe('80px');
    expect(nav.style.getPropertyValue('--qb-pill-height')).toBe('40px');
  });
});
