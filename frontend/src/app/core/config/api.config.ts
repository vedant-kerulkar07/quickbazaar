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