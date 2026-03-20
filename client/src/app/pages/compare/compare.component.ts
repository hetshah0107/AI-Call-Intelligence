import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, CallDoc } from '../../services/api.service';

@Component({
  selector: 'app-compare',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './compare.component.html',
  styleUrl: './compare.component.scss'
})
export class CompareComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  calls: CallDoc[] = [];
  err = '';

  ngOnInit(): void {
    const ids = (this.route.snapshot.queryParamMap.get('ids') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!ids.length) {
      this.err = 'Add ?ids=id1,id2 to the URL (from call links).';
      return;
    }
    this.api.compare(ids).subscribe({
      next: (r) => (this.calls = r.calls),
      error: (e) => (this.err = e?.message || 'Compare failed')
    });
  }

  askedCount(c: CallDoc): number {
    const q = c.analysis?.questionnaire;
    if (!q) return 0;
    return q.filter((x) => x.asked).length;
  }
}
