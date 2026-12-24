import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { vi } from 'vitest';

import { AuthUser } from '../../../../auth/models/auth.model';
import { AuthService } from '../../../../auth/services/auth.service';
import { CustomerCartService } from '../../../cart/services/customer-cart.service';
import { CustomerHeaderComponent } from './customer-header';

describe('CustomerHeaderComponent', () => {
  let fixture: ComponentFixture<CustomerHeaderComponent>;
  let component: CustomerHeaderComponent;
  let authUser: ReturnType<typeof signal<AuthUser | null>>;
  let logoutCalls: number;
  let cartClearCalls: number;
  let logoutResponse: Subject<{ success: boolean; message: string }>;

  beforeEach(async () => {
    authUser = signal<AuthUser | null>({
      user_id: 7,
      full_name: 'Test Customer',
      email: 'customer@example.test',
      phone: '1234567890',
      role: 'customer',
    });
    logoutCalls = 0;
    cartClearCalls = 0;
    logoutResponse = new Subject();

    await TestBed.configureTestingModule({
      imports: [CustomerHeaderComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user: authUser.asReadonly(),
            logout: () => {
              logoutCalls++;
              return logoutResponse;
            },
          },
        },
        {
          provide: CustomerCartService,
          useValue: {
            itemCount: signal(2),
            refreshCart: () => {},
            setCart: () => {
              cartClearCalls++;
            },
          },
        },
      ],
    })
      .overrideComponent(CustomerHeaderComponent, {
        set: { template: '<div></div>' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CustomerHeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('logs out once and navigates to the public customer home', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.logout();
    component.logout();

    expect(logoutCalls).toBe(1);
    expect(component.isLoggingOut()).toBe(true);

    authUser.set(null);
    logoutResponse.next({ success: true, message: 'Logout successful' });
    logoutResponse.complete();
    fixture.detectChanges();

    expect(navigateSpy).toHaveBeenCalledWith(['/customer/home']);
    expect(component.isLoggingOut()).toBe(false);
  });

  it('does not navigate or clear the session for a failed logout response', () => {
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    component.logout();
    logoutResponse.next({ success: false, message: 'Logout failed' });
    logoutResponse.complete();
    fixture.detectChanges();

    expect(authUser()).not.toBeNull();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(component.logoutError()).toBe('Logout failed');
  });

  it('clears in-memory cart state when logout clears the authenticated user', () => {
    cartClearCalls = 0;
    authUser.set(null);
    fixture.detectChanges();

    expect(cartClearCalls).toBeGreaterThan(0);
  });
});
