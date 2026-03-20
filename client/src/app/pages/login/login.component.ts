import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  email = '';
  password = '';
  busy = false;
  err = '';

  submit(): void {
    this.err = '';
    this.busy = true;
    this.auth.login(this.email.trim(), this.password).subscribe({
      next: () => {
        this.busy = false;
        this.router.navigate(['/dashboard']);
      },
      error: (e) => {
        this.busy = false;
        this.err = e?.error?.error || e?.message || 'Login failed';
      }
    });
  }
}
