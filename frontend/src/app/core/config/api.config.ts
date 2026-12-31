export const OPEN_STREET_MAP_TILE_URL =
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OPEN_STREET_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const resolveMapTileConfig = (
  configuredUrl?: string,
  configuredAttribution?: string
) => {
  const tileUrl = configuredUrl?.trim();
  const attribution = configuredAttribution?.trim();

  if (!tileUrl) {
    return {
      tileUrl: OPEN_STREET_MAP_TILE_URL,
      attribution: OPEN_STREET_MAP_ATTRIBUTION,
      configurationError: '',
    };
  }

  if (!attribution) {
    return {
      tileUrl: OPEN_STREET_MAP_TILE_URL,
      attribution: OPEN_STREET_MAP_ATTRIBUTION,
      configurationError:
        'Custom map tiles require provider attribution. OpenStreetMap tiles are being used instead.',
    };
  }

  return {
    tileUrl,
    attribution,
    configurationError: '',
  };
};

const runtimeMapTiles = resolveMapTileConfig(
  (globalThis as typeof globalThis & {
    QUICKBAZAAR_MAP_TILE_URL?: string;
  }).QUICKBAZAAR_MAP_TILE_URL,
  (globalThis as typeof globalThis & {
    QUICKBAZAAR_MAP_TILE_ATTRIBUTION?: string;
  }).QUICKBAZAAR_MAP_TILE_ATTRIBUTION
);

export const API_CONFIG = {
  baseUrl: '/api',

  mapTileUrl: runtimeMapTiles.tileUrl,
  mapTileFallbackUrl: OPEN_STREET_MAP_TILE_URL,
  mapTileAttribution: runtimeMapTiles.attribution,
  mapTileFallbackAttribution: OPEN_STREET_MAP_ATTRIBUTION,
  mapTileConfigurationError: runtimeMapTiles.configurationError,

  endpoints: {
    auth: {
      register: '/auth/register',
      login: '/auth/login',
      logout: '/auth/logout',
      profile: '/auth/profile',
      changePassword: '/auth/change-password',
      forgotPassword: '/auth/forgot-password',
      resetPassword: '/auth/reset-password',
    },
  },
};

const publicApiOrigin = API_CONFIG.baseUrl.replace(/\/api\/?$/, '');

export const getApiAssetUrl = (path: string | null): string => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${publicApiOrigin}${path.startsWith('/') ? '' : '/'}${path}`;
};
