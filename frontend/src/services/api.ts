import axios from 'axios';

export const api = axios.create({
  baseURL:         '/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      // Ne pas rediriger si on est déjà sur login/forgot-password/reset-password
      const pub = ['/login', '/forgot-password', '/reset-password'];
      if (!pub.some(p => window.location.pathname.startsWith(p))) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);
