import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, map, catchError, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { AUTH_TOKEN_KEY } from './auth.constants';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private base = environment.apiUrl;

  readonly user = signal<AuthUser | null>(null);

  readonly isLoggedIn = computed(() => !!this.user());

  constructor() {
    if (localStorage.getItem(AUTH_TOKEN_KEY)) {
      this.loadMe().subscribe({ error: () => this.clearSession() });
    }
  }

  getToken(): string | null {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }

  login(email: string, password: string): Observable<void> {
    return this.http
      .post<{ token: string; user: AuthUser }>(`${this.base}/auth/login`, { email, password })
      .pipe(
        tap(({ token, user }) => this.persistSession(token, user)),
        map(() => undefined)
      );
  }

  register(body: { email: string; password: string; name?: string }): Observable<void> {
    return this.http
      .post<{ token: string; user: AuthUser }>(`${this.base}/auth/register`, body)
      .pipe(
        tap(({ token, user }) => this.persistSession(token, user)),
        map(() => undefined)
      );
  }

  loadMe(): Observable<AuthUser | null> {
    return this.http.get<AuthUser>(`${this.base}/auth/me`).pipe(
      tap((u) => this.user.set(u)),
      catchError(() => {
        this.clearSession();
        return of(null);
      })
    );
  }

  logout(): void {
    this.clearSession();
    this.router.navigate(['/login']);
  }

  private persistSession(token: string, user: AuthUser): void {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
    this.user.set(user);
  }

  clearSession(): void {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    this.user.set(null);
  }
}
