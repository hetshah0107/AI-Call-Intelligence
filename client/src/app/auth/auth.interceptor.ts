import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AUTH_TOKEN_KEY } from './auth.constants';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const api = environment.apiUrl;
  const isApi = api && (req.url === api || req.url.startsWith(api + '/'));
  const isAuthPublic =
    req.url.includes('/auth/login') || req.url.includes('/auth/register');
  if (token && isApi && !isAuthPublic) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }
  return next(req);
};
