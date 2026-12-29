import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HomeComponent } from './home';

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
    })
      .overrideComponent(HomeComponent, {
        set: {
          imports: [],
          schemas: [NO_ERRORS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
  });

  it('keeps shop discovery off Home while retaining the product-focused sections', () => {
    const content = fixture.nativeElement.textContent as string;

    expect(fixture.nativeElement.querySelector('app-shop-discovery')).toBeNull();
    expect(content).not.toContain('Shops for your address');
    expect(content).not.toContain('Local delivery');
    expect(fixture.nativeElement.querySelector('app-category-section')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('app-product-shelf')).not.toBeNull();
  });
});
