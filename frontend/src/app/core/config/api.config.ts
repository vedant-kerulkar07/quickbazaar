export const API_CONFIG = {
  baseUrl: 'http://localhost:5000/api',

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