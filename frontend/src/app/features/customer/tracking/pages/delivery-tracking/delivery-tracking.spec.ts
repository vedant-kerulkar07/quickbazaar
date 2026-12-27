import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { ToastService } from '../../../../../core/services/toast.service';
import { CustomerDeliveryTracking } from '../../models/delivery-tracking.model';
import { CustomerDeliveryTrackingService } from '../../services/customer-delivery-tracking.service';
import { CustomerDeliveryTrackingComponent } from './delivery-tracking';

describe('CustomerDeliveryTrackingComponent location states', () => {
  let component: CustomerDeliveryTrackingComponent;
  let fixture: ComponentFixture<CustomerDeliveryTrackingComponent>;

  const makeTracking = (
    deliveryStatus: string,
    updates: Partial<CustomerDeliveryTracking> = {}
  ): CustomerDeliveryTracking => ({
    shop_order_id: 18,
    shop_order_number: 'QB-18',
    order_status: 'ready_for_pickup',
    delivery_status: deliveryStatus,
    delivery_boy_id: 7,
    delivery_boy_name: 'Delivery Partner',
    delivery_boy_phone: null,
    vehicle_type: null,
    vehicle_number: null,
    shop_name: 'Udau Kirana',
    shop_address: 'Mukundnagar',
    shop_city: 'Ahilyanagar',
    shop_latitude: 19.111163,
    shop_longitude: 74.7508695,
    delivery_address_line: 'Mukundnagar',
    delivery_landmark: null,
    delivery_city: 'Ahilyanagar',
    delivery_state: 'Maharashtra',
    delivery_postal_code: '414001',
    delivery_latitude: 19.092952,
    delivery_longitude: 74.7493451,
    current_latitude: 19.105,
    current_longitude: 74.76,
    location_updated_at: new Date().toISOString(),
    location_status: 'live',
    ...updates,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CustomerDeliveryTrackingComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '18' } } },
        },
        { provide: Router, useValue: { navigate: vi.fn(), url: '/orders/18' } },
        {
          provide: CustomerDeliveryTrackingService,
          useValue: { getTracking: vi.fn(), getLocationHistory: vi.fn() },
        },
        {
          provide: ToastService,
          useValue: { error: vi.fn(), warning: vi.fn(), fromHttpError: vi.fn() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerDeliveryTrackingComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('routes to the shop before pickup and the customer after pickup', () => {
    component.tracking.set(makeTracking('accepted'));
    expect(component.routeTo()).toBe('shop');
    expect(component.routeCoordinates()).toEqual({
      latitude: 19.111163,
      longitude: 74.7508695,
    });

    component.tracking.set(makeTracking('in_transit'));
    expect(component.routeTo()).toBe('customer');
    expect(component.routeCoordinates()).toEqual({
      latitude: 19.092952,
      longitude: 74.7493451,
    });
  });

  it('exposes actual delivery progress and terminal states', () => {
    component.tracking.set(makeTracking('in_transit'));
    expect(component.progressIndex()).toBe(4);
    expect(component.isDeliveryComplete()).toBe(false);
    expect(component.isDeliveryCancelled()).toBe(false);

    component.tracking.set(makeTracking('delivered', { order_status: 'delivered' }));
    expect(component.progressIndex()).toBe(5);
    expect(component.isDeliveryComplete()).toBe(true);

    component.tracking.set(makeTracking('cancelled'));
    expect(component.isDeliveryCancelled()).toBe(true);
  });

  it('marks old GPS coordinates stale instead of treating them as live', () => {
    component.tracking.set(makeTracking('in_transit', {
      location_updated_at: new Date(Date.now() - 121_000).toISOString(),
    }));

    expect(component.locationFreshness()).toBe('stale');
    expect(component.latestLocation()?.freshness).toBe('stale');
  });

  it('does not invent a partner location when coordinates are missing', () => {
    component.tracking.set(makeTracking('in_transit', {
      current_latitude: null,
      current_longitude: null,
      location_status: 'not_available',
    }));

    expect(component.locationFreshness()).toBe('unavailable');
    expect(component.latestLocation()).toBeNull();
  });

  it('shows an assignment-waiting state when no delivery partner is assigned', () => {
    component.tracking.set(makeTracking('assigned', {
      delivery_boy_id: null,
      delivery_boy_name: null,
      current_latitude: null,
      current_longitude: null,
      location_status: 'not_available',
    }));

    expect(component.locationStatusLabel()).toBe('Waiting for partner');
    expect(component.mapDescription()).toContain('Waiting for a delivery partner assignment');
    expect(component.locationUnavailableMessage()).toContain('without a partner marker');
  });
});
