# QuickbazaarFrontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.33.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Shop Owner map and address lookup

Shop Owner shop forms and Customer delivery-address forms use OpenStreetMap's
public Nominatim service for user-initiated **Find Location** address lookup,
and OpenStreetMap tiles for the Leaflet map. These integrations require no API
key or paid account. The frontend queues Nominatim lookups to at most one per
second in a browser session. Public service availability and usage policies
apply; deployments with higher usage should configure a suitable provider or
self-hosted service through `QUICKBAZAAR_NOMINATIM_URL`. Map tiles can be
configured through `QUICKBAZAAR_MAP_TILE_URL`. Shop Owners and Customers must
confirm a map pin when creating an address or changing its location fields;
existing saved pins can be edited on the map.

## Delivery maps and road routing

Customer and Delivery Partner maps use the existing Leaflet integration and
OpenStreetMap tiles. When both the latest permitted partner GPS fix and the
active destination are valid, the map requests road geometry from OSRM's public
demo service (`https://router.project-osrm.org/route/v1/driving`). Configure a
different OSRM-compatible route endpoint at runtime with
`QUICKBAZAAR_ROUTING_URL`, including its `/route/v1/driving` path. Routing
requests bypass application authentication interceptors and are rate-limited
by the map refresh policy. A failed or unavailable route is shown as a
distinctly labeled straight-line guide, never as a road route. OSRM distance
may be displayed when returned; no ETA is shown because this integration does
not provide a reliable traffic-aware delivery estimate. The public OSRM demo
has usage limits and no availability guarantee; deployments with sustained
traffic should operate or select an appropriately licensed routing service.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
