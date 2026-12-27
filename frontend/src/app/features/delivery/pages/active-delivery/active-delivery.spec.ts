import {
  getActiveDeliveryDestination,
  getActiveDeliveryNavigationUrl,
} from './active-delivery';
import { DeliveryOrder } from '../../models/delivery.model';

describe('active delivery navigation destination', () => {
  const order: DeliveryOrder = {
    shop_order_id: 18,
    shop_order_number: 'QB-18',
    delivery_status: 'accepted',
    shop_latitude: 19.111163,
    shop_longitude: 74.7508695,
    delivery_latitude: 19.092952,
    delivery_longitude: 74.7493451,
    shop_address: 'Mukundnagar',
    shop_city: 'Ahilyanagar',
  };

  it('uses the shop coordinates before pickup', () => {
    expect(getActiveDeliveryDestination(order)).toEqual({
      latitude: 19.111163,
      longitude: 74.7508695,
    });
    expect(getActiveDeliveryNavigationUrl(order)).toContain(
      'destination=19.111163,74.7508695'
    );
  });

  it('uses the customer coordinates after pickup', () => {
    const inTransitOrder = { ...order, delivery_status: 'in_transit' };
    expect(getActiveDeliveryDestination(inTransitOrder)).toEqual({
      latitude: 19.092952,
      longitude: 74.7493451,
    });
    expect(getActiveDeliveryNavigationUrl(inTransitOrder)).toContain(
      'destination=19.092952,74.7493451'
    );
  });

  it('does not fall back to an address string or plot invalid coordinates', () => {
    const missingCoordinates = {
      ...order,
      shop_latitude: null,
      shop_longitude: null,
    };
    const invalidCoordinates = {
      ...order,
      shop_latitude: 91,
    };
    const blankCoordinates = {
      ...order,
      shop_latitude: ' ',
    };

    expect(getActiveDeliveryDestination(missingCoordinates)).toBeNull();
    expect(getActiveDeliveryNavigationUrl(missingCoordinates)).toBeNull();
    expect(getActiveDeliveryDestination(invalidCoordinates)).toBeNull();
    expect(getActiveDeliveryNavigationUrl(blankCoordinates)).toBeNull();
  });
});
