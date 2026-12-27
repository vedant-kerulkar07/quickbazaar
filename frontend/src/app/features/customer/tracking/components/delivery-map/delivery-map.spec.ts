import {
  DeliveryMapCoordinate,
  getDeliveryMapMarkers,
  getDeliveryRouteEndpoints,
} from './delivery-map';

describe('delivery map route sources', () => {
  const shop: DeliveryMapCoordinate = {
    latitude: 19.111163,
    longitude: 74.7508695,
  };
  const customer: DeliveryMapCoordinate = {
    latitude: 19.092952,
    longitude: 74.7493451,
  };
  const partner: DeliveryMapCoordinate = {
    latitude: 19.105,
    longitude: 74.76,
  };

  it('routes to the shop before pickup and to the customer after pickup', () => {
    expect(getDeliveryRouteEndpoints(partner, shop, customer, 'shop')).toEqual([
      partner,
      shop,
    ]);
    expect(getDeliveryRouteEndpoints(partner, shop, customer, 'customer')).toEqual([
      partner,
      customer,
    ]);
  });

  it('does not create a route when an endpoint is missing or invalid', () => {
    expect(getDeliveryRouteEndpoints(partner, shop, null, 'customer')).toEqual([]);
    expect(getDeliveryRouteEndpoints(
      { latitude: 91, longitude: 74.75 },
      shop,
      customer,
      'customer',
    )).toEqual([]);
  });

  it('keeps the partner, shop and customer marker sources distinct for customers', () => {
    expect(getDeliveryMapMarkers(partner, shop, customer, true, 'customer')).toEqual({
      partner,
      shop,
      customer,
    });
  });

  it('shows only the active pickup or delivery stop on the partner navigation map', () => {
    expect(getDeliveryMapMarkers(partner, shop, customer, false, 'shop')).toEqual({
      partner,
      shop,
      customer: null,
    });
    expect(getDeliveryMapMarkers(partner, shop, customer, false, 'customer')).toEqual({
      partner,
      shop: null,
      customer,
    });
  });

  it('never plots out-of-range markers', () => {
    expect(getDeliveryMapMarkers(
      { latitude: 91, longitude: 74.75 },
      shop,
      { latitude: 19.09, longitude: 181 },
      true,
      'customer',
    )).toEqual({
      partner: null,
      shop,
      customer: null,
    });
  });
});
