import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { AUTH_TOKEN_KEY } from './auth.constants';
import { map } from 'rxjs';

export const authGuard: CanActivateFn = () => {
  const router = inject(Router);
  const auth = inject(AuthService);

  if (!localStorage.getItem(AUTH_TOKEN_KEY)) {
    return router.createUrlTree(['/login']);
  }
  if (auth.user()) {
    return true;
  }
  return auth.loadMe().pipe(
    map((u) => (u ? true : router.createUrlTree(['/login'])))
  );
};

export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  if (localStorage.getItem(AUTH_TOKEN_KEY)) {
    return router.createUrlTree(['/dashboard']);
  }
  return true;
};
