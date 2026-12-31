import {
  OPEN_STREET_MAP_ATTRIBUTION,
  OPEN_STREET_MAP_TILE_URL,
  resolveMapTileConfig,
} from './api.config';

describe('resolveMapTileConfig', () => {
  it('uses OpenStreetMap when no custom provider is configured', () => {
    expect(resolveMapTileConfig()).toEqual({
      tileUrl: OPEN_STREET_MAP_TILE_URL,
      attribution: OPEN_STREET_MAP_ATTRIBUTION,
      configurationError: '',
    });
  });

  it('rejects custom tiles without provider attribution and explains the fallback', () => {
    const config = resolveMapTileConfig(
      'https://tiles.example/{z}/{x}/{y}.png',
      '  '
    );

    expect(config.tileUrl).toBe(OPEN_STREET_MAP_TILE_URL);
    expect(config.attribution).toBe(OPEN_STREET_MAP_ATTRIBUTION);
    expect(config.configurationError).toContain('require provider attribution');
  });

  it('uses a custom provider only when its attribution is supplied', () => {
    expect(resolveMapTileConfig(
      'https://tiles.example/{z}/{x}/{y}.png',
      '&copy; Tile provider'
    )).toEqual({
      tileUrl: 'https://tiles.example/{z}/{x}/{y}.png',
      attribution: '&copy; Tile provider',
      configurationError: '',
    });
  });
});
