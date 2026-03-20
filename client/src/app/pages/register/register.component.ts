import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss'
})
export class RegisterComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  name = '';
  email = '';
  password = '';
  password2 = '';
  busy = false;
  err = '';

  submit(): void {
    this.err = '';
    if (this.password !== this.password2) {
      this.err = 'Passwords do not match';
      return;
    }
    if (this.password.length < 8) {
      this.err = 'Password must be at least 8 characters';
      return;
    }
    this.busy = true;
    this.auth
      .register({
        email: this.email.trim(),
        password: this.password,
        name: this.name.trim() || undefined
      })
      .subscribe({
        next: () => {
          this.busy = false;
          this.router.navigate(['/dashboard']);
        },
        error: (e) => {
          this.busy = false;
          this.err = e?.error?.error || e?.message || 'Registration failed';
        }
      });
  }
}
