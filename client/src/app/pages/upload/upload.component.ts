import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-upload',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './upload.component.html',
  styleUrl: './upload.component.scss'
})
export class UploadComponent {
  private api = inject(ApiService);
  private router = inject(Router);

  agentName = 'Sales Rep';
  file: File | null = null;
  busy = false;
  err = '';

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.file = input.files?.[0] ?? null;
  }

  submit(): void {
    if (!this.file) {
      this.err = 'Choose an audio file';
      return;
    }
    this.busy = true;
    this.err = '';
    this.api.uploadAudio(this.file, this.agentName).subscribe({
      next: (r) => {
        this.busy = false;
        this.router.navigate(['/calls', r.call._id]);
      },
      error: (e) => {
        this.busy = false;
        this.err = e?.error?.error || e?.message || 'Upload failed';
      }
    });
  }
}
