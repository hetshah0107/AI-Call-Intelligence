import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { ApiService, CallDoc, DashboardSummary } from '../../services/api.service';

Chart.register(...registerables);

const CHART_TEXT = '#8b99ad';
const CHART_GRID = 'rgba(42, 55, 72, 0.9)';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  summary: DashboardSummary | null = null;
  calls: CallDoc[] = [];
  total = 0;
  loading = true;
  err = '';

  q = '';
  sentiment = '';
  agent = '';
  selected = new Set<string>();

  /** 7 rows (Sun–Sat) × 24 hour columns, counts from loaded calls' createdAt */
  heatmapGrid: number[][] = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  heatmapMax = 0;
  readonly heatmapHours = Array.from({ length: 24 }, (_, i) => i);
  readonly weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  private sentimentChart: Chart<'doughnut'> | null = null;
  private keywordChart: Chart<'bar'> | null = null;
  private scoreChart: Chart<'bar'> | null = null;

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  load(): void {
    this.destroyCharts();
    this.loading = true;
    this.err = '';
    this.api.getDashboard().subscribe({
      next: (s) => {
        this.summary = s;
        this.api
          .listCalls({
            q: this.q || undefined,
            sentiment: this.sentiment || undefined,
            agent: this.agent || undefined,
            limit: 120
          })
          .subscribe({
            next: (r) => {
              this.calls = r.items;
              this.total = r.total;
              this.buildHeatmap(r.items);
              this.loading = false;
              this.cdr.markForCheck();
              requestAnimationFrame(() => this.initCharts());
            },
            error: (e) => {
              this.err = e?.message || 'Failed to load calls';
              this.loading = false;
            }
          });
      },
      error: (e) => {
        this.err = e?.message || 'Failed to load dashboard';
        this.loading = false;
      }
    });
  }

  applyFilters(): void {
    this.load();
  }

  sentimentPct(kind: 'positive' | 'neutral' | 'negative'): number {
    if (!this.summary) return 0;
    const t =
      this.summary.sentimentSplit.positive +
      this.summary.sentimentSplit.neutral +
      this.summary.sentimentSplit.negative;
    if (!t) return 0;
    return Math.round((this.summary.sentimentSplit[kind] / t) * 100);
  }

  formatDur(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  }

  heatmapCellOpacity(count: number): number {
    if (!this.heatmapMax || !count) return 0.08;
    return 0.15 + (count / this.heatmapMax) * 0.85;
  }

  sentimentChartHasData(): boolean {
    if (!this.summary) return false;
    const s = this.summary.sentimentSplit;
    return s.positive + s.neutral + s.negative > 0;
  }

  hasScoreDistribution(): boolean {
    for (const c of this.calls) {
      if (c.status !== 'completed') continue;
      if (typeof c.analysis?.overallCallScore === 'number') return true;
    }
    return false;
  }

  toggle(id: string, checked: boolean): void {
    if (checked) this.selected.add(id);
    else this.selected.delete(id);
  }

  compareSelected(): void {
    const ids = [...this.selected];
    if (ids.length < 2) return;
    this.router.navigate(['/compare'], { queryParams: { ids: ids.join(',') } });
  }

  private destroyCharts(): void {
    this.sentimentChart?.destroy();
    this.keywordChart?.destroy();
    this.scoreChart?.destroy();
    this.sentimentChart = null;
    this.keywordChart = null;
    this.scoreChart = null;
  }

  private buildHeatmap(items: CallDoc[]): void {
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const c of items) {
      if (!c.createdAt) continue;
      const d = new Date(c.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const day = d.getDay();
      const hour = d.getHours();
      grid[day][hour] += 1;
    }
    this.heatmapGrid = grid;
    this.heatmapMax = Math.max(1, ...grid.flat());
  }

  private initCharts(): void {
    if (!this.summary) return;

    const sentimentEl = document.getElementById('dash-chart-sentiment') as HTMLCanvasElement | null;
    const keywordEl = document.getElementById('dash-chart-keywords') as HTMLCanvasElement | null;
    const scoreEl = document.getElementById('dash-chart-scores') as HTMLCanvasElement | null;

    this.destroyCharts();

    const sp = this.summary.sentimentSplit;
    const sentimentTotal = sp.positive + sp.neutral + sp.negative;
    if (sentimentEl && sentimentTotal > 0) {
      const cfg: ChartConfiguration<'doughnut'> = {
        type: 'doughnut',
        data: {
          labels: ['Positive', 'Neutral', 'Negative'],
          datasets: [
            {
              data: [sp.positive, sp.neutral, sp.negative],
              backgroundColor: ['#3ecf8e', '#64748b', '#f87171'],
              borderWidth: 0,
              hoverOffset: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: { color: CHART_TEXT, boxWidth: 12, padding: 16 }
            }
          },
          cutout: '58%'
        }
      };
      this.sentimentChart = new Chart(sentimentEl, cfg);
    }

    const keywords = (this.summary.topKeywords || []).slice(0, 10);
    if (keywordEl && keywords.length > 0) {
      const labels = keywords.map((k) => k.label);
      const values = keywords.map((k) => k.weight);
      const cfg: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Mentions',
              data: values,
              backgroundColor: 'rgba(61, 156, 240, 0.75)',
              borderColor: '#3d9cf0',
              borderWidth: 1,
              borderRadius: 6
            }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false }
          },
          scales: {
            x: {
              beginAtZero: true,
              ticks: { color: CHART_TEXT },
              grid: { color: CHART_GRID }
            },
            y: {
              ticks: { color: CHART_TEXT },
              grid: { display: false }
            }
          }
        }
      };
      this.keywordChart = new Chart(keywordEl, cfg);
    }

    const scoreBins = [0, 0, 0, 0, 0];
    const binLabels = ['0–2', '2–4', '4–6', '6–8', '8–10'];
    for (const c of this.calls) {
      const sc = c.analysis?.overallCallScore;
      if (typeof sc !== 'number' || c.status !== 'completed') continue;
      const clamped = Math.max(0, Math.min(10, sc));
      const idx = Math.min(4, Math.floor(clamped / 2));
      scoreBins[idx] += 1;
    }
    const scoreTotal = scoreBins.reduce((a, b) => a + b, 0);
    if (scoreEl && scoreTotal > 0) {
      const cfg: ChartConfiguration<'bar'> = {
        type: 'bar',
        data: {
          labels: binLabels,
          datasets: [
            {
              label: 'Calls',
              data: scoreBins,
              backgroundColor: 'rgba(124, 58, 237, 0.65)',
              borderColor: '#a78bfa',
              borderWidth: 1,
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { color: CHART_TEXT, stepSize: 1 },
              grid: { color: CHART_GRID }
            },
            x: {
              ticks: { color: CHART_TEXT },
              grid: { display: false }
            }
          }
        }
      };
      this.scoreChart = new Chart(scoreEl, cfg);
    }
  }
}
