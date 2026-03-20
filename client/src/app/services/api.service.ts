import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface CallDoc {
  _id: string;
  originalName: string;
  status: string;
  errorMessage?: string;
  agentName: string;
  durationSec?: number | null;
  transcript: string;
  transcriptSegments?: { start: number; end: number; text: string }[];
  createdAt: string;
  analysis?: {
    summary: string;
    sentiment: 'positive' | 'neutral' | 'negative';
    sentimentConfidence: number;
    overallCallScore: number;
    scoringRationale?: string;
    talkTime: { agentPercent: number; customerPercent: number; method?: string };
    agentScores: Record<string, number>;
    questionnaire: { id: string; topic: string; asked: boolean; evidence: string }[];
    keywords: { label: string; icon: string; count: number }[];
    actionItems: string[];
    positiveObservations: string[];
    negativeObservations: string[];
    coachingSuggestions: string[];
    alerts: string[];
    evidenceQuotes: { quote: string; context: string }[];
    conversationQualityNotes?: string;
  } | null;
}

export interface DashboardSummary {
  totalCallsProcessed: number;
  sentimentSplit: { positive: number; neutral: number; negative: number };
  avgCallScore: number;
  avgCallDurationSec: number;
  topKeywords: { label: string; weight: number }[];
  actionItemsTotal: number;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  getDashboard(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${this.base}/dashboard/summary`);
  }

  listCalls(params: {
    q?: string;
    sentiment?: string;
    agent?: string;
    status?: string;
    limit?: number;
    skip?: number;
  }): Observable<{ items: CallDoc[]; total: number }> {
    let hp = new HttpParams();
    if (params.q) hp = hp.set('q', params.q);
    if (params.sentiment) hp = hp.set('sentiment', params.sentiment);
    if (params.agent) hp = hp.set('agent', params.agent);
    if (params.status) hp = hp.set('status', params.status);
    if (params.limit != null) hp = hp.set('limit', String(params.limit));
    if (params.skip != null) hp = hp.set('skip', String(params.skip));
    return this.http.get<{ items: CallDoc[]; total: number }>(`${this.base}/calls`, { params: hp });
  }

  getCall(id: string): Observable<CallDoc> {
    return this.http.get<CallDoc>(`${this.base}/calls/${id}`);
  }

  uploadAudio(
    file: File,
    agentName: string
  ): Observable<{ duplicate?: boolean; requeued?: boolean; call: CallDoc }> {
    const fd = new FormData();
    fd.append('audio', file);
    fd.append('agentName', agentName);
    return this.http.post<{ duplicate?: boolean; requeued?: boolean; call: CallDoc }>(
      `${this.base}/calls/upload`,
      fd
    );
  }

  retryCall(id: string): Observable<{ call: CallDoc }> {
    return this.http.post<{ call: CallDoc }>(`${this.base}/calls/${id}/retry`, {});
  }

  compare(ids: string[]): Observable<{ calls: CallDoc[] }> {
    const hp = new HttpParams().set('ids', ids.join(','));
    return this.http.get<{ calls: CallDoc[] }>(`${this.base}/calls/compare`, { params: hp });
  }

  /** Authenticated fetch — use for <audio> (browser cannot send Bearer on src URL). */
  getAudioBlob(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/calls/${id}/audio`, { responseType: 'blob' });
  }
}
