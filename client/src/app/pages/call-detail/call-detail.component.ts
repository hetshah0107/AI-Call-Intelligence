import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService, CallDoc } from '../../services/api.service';
import { Subscription, interval, switchMap, takeWhile, startWith, tap } from 'rxjs';

@Component({
  selector: 'app-call-detail',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './call-detail.component.html',
  styleUrl: './call-detail.component.scss'
})
export class CallDetailComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);
  private sanitizer = inject(DomSanitizer);

  call: CallDoc | null = null;
  err = '';
  retryBusy = false;
  safeAudio: SafeResourceUrl | null = null;
  private sub: Subscription | null = null;
  private audioSub: Subscription | null = null;
  private objectUrl: string | null = null;
  private audioForId: string | null = null;
  private callId = '';

  agentDims = [
    { key: 'communicationClarity', label: 'Communication clarity' },
    { key: 'politeness', label: 'Politeness' },
    { key: 'businessKnowledge', label: 'Business knowledge' },
    { key: 'problemHandling', label: 'Problem handling' },
    { key: 'listeningAbility', label: 'Listening ability' }
  ] as const;

  ngOnInit(): void {
    this.callId = this.route.snapshot.paramMap.get('id')!;
    this.startPolling(this.callId);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.audioSub?.unsubscribe();
    this.revokeAudio();
  }

  retry(): void {
    if (!this.callId) return;
    this.retryBusy = true;
    this.api.retryCall(this.callId).subscribe({
      next: ({ call }) => {
        this.call = call;
        this.retryBusy = false;
        this.startPolling(this.callId);
      },
      error: (e) => {
        this.retryBusy = false;
        this.err = e?.error?.error || e?.message || 'Retry failed';
      }
    });
  }

  private startPolling(id: string): void {
    this.sub?.unsubscribe();
    this.sub = interval(2500)
      .pipe(
        startWith(0),
        switchMap(() => this.api.getCall(id)),
        tap((c) => {
          this.call = c;
          if (c.status === 'completed' && this.audioForId !== c._id) {
            this.bindAudio(c._id);
          }
        }),
        takeWhile(
          (c) => c.status === 'pending' || c.status === 'transcribing' || c.status === 'analyzing',
          true
        )
      )
      .subscribe({
        error: (e) => {
          this.err = e?.message || 'Failed to load call';
        }
      });
  }

  private bindAudio(callId: string): void {
    this.audioSub?.unsubscribe();
    this.revokeAudio();
    this.audioForId = callId;
    this.audioSub = this.api.getAudioBlob(callId).subscribe({
      next: (blob) => {
        this.objectUrl = URL.createObjectURL(blob);
        this.safeAudio = this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl);
      },
      error: () => {
        this.safeAudio = null;
      }
    });
  }

  private revokeAudio(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.safeAudio = null;
  }

  scoreBar(v: number): string {
    return `${Math.min(100, Math.max(0, v * 10))}%`;
  }
}
