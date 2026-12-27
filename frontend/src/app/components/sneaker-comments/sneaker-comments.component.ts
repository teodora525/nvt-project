import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CommentItem, CommentService } from '../../services/comment.service';
import { CommentThreadComponent } from '../comment-thread/comment-thread.component';

@Component({
  selector: 'app-sneaker-comments',
  imports: [CommonModule, FormsModule, CommentThreadComponent],
  template: `
    <section class="comments-section">
      <div class="comments-header">
        <h2>Komentari i utisci</h2>
        <span class="comments-hint">Prvo najnoviji • podkomentari do 5 nivoa</span>
      </div>

      <!-- New Root Comment Form -->
      <div class="new-comment-card">
        <textarea
          [(ngModel)]="newCommentContent"
          rows="3"
          maxlength="2000"
          class="comment-textarea"
          placeholder="Podelite svoje mišljenje o ovim patikama..."
        ></textarea>

        @if (errorMessage) {
          <div class="alert-error">{{ errorMessage }}</div>
        }

        <div class="new-comment-footer">
          <span class="char-counter">{{ newCommentContent.length }} / 2000</span>
          <button
            type="button"
            (click)="postRootComment()"
            [disabled]="posting || !newCommentContent.trim()"
            class="btn-primary"
          >
            {{ posting ? 'Objavljivanje...' : 'Objavi komentar' }}
          </button>
        </div>
      </div>

      <!-- Comments Tree List -->
      @if (loadingInitial) {
        <div class="state-box">Učitavanje komentara...</div>
      } @else if (rootComments.length > 0) {
        <div class="threads-list">
          @for (root of rootComments; track root.id) {
            <app-comment-thread
              [comment]="root"
              [sneakerId]="sneakerId"
              (changed)="reloadFromTop()"
            />
          }
        </div>

        @if (hasNext) {
          <div class="load-more-wrap">
            <button
              type="button"
              (click)="loadMore()"
              [disabled]="loadingMore"
              class="btn-load-more"
            >
              {{ loadingMore ? 'Učitavanje...' : 'Učitaj starije komentare' }}
            </button>
          </div>
        }
      } @else {
        <div class="state-box">
          Još uvek nema komentara za ove patike. Budite prvi koji će ostaviti komentar!
        </div>
      }
    </section>
  `,
  styles: [`
    .comments-section {
      margin-top: 32px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 28px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
    }
    .comments-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 18px;
      flex-wrap: wrap;
    }
    .comments-header h2 {
      margin: 0;
      font-size: 21px;
      font-weight: 800;
      color: #111827;
    }
    .comments-hint {
      font-size: 12px;
      color: #6b7280;
    }
    .new-comment-card {
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 24px;
    }
    .comment-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-size: 14px;
      font-family: inherit;
      resize: vertical;
      outline: none;
      background: #ffffff;
    }
    .comment-textarea:focus {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
    }
    .new-comment-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 10px;
    }
    .char-counter {
      font-size: 12px;
      color: #9ca3af;
    }
    .btn-primary {
      background: #2563eb;
      color: white;
      border: none;
      padding: 9px 18px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-primary:hover:not(:disabled) {
      background: #1d4ed8;
    }
    .btn-primary:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .alert-error {
      background: #fee2e2;
      border: 1px solid #f87171;
      color: #b91c1c;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 13px;
      margin-top: 10px;
    }
    .state-box {
      padding: 28px;
      text-align: center;
      color: #6b7280;
      font-size: 14px;
      background: #f9fafb;
      border-radius: 10px;
    }
    .load-more-wrap {
      text-align: center;
      margin-top: 20px;
    }
    .btn-load-more {
      background: #ffffff;
      border: 1px solid #d1d5db;
      color: #374151;
      padding: 9px 22px;
      border-radius: 8px;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-load-more:hover:not(:disabled) {
      background: #f3f4f6;
    }
    .btn-load-more:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  `]
})
export class SneakerCommentsComponent implements OnChanges {
  @Input({ required: true }) sneakerId!: number;

  rootComments: CommentItem[] = [];
  newCommentContent = '';
  posting = false;
  loadingInitial = false;
  loadingMore = false;
  errorMessage = '';

  hasNext = false;
  nextCursorCreatedAt: string | null = null;
  nextCursorId: number | null = null;
  pageSize = 20;

  constructor(private commentService: CommentService) {}

  ngOnChanges(): void {
    if (this.sneakerId) {
      this.reloadFromTop();
    }
  }

  reloadFromTop(): void {
    this.loadingInitial = true;
    this.errorMessage = '';

    this.commentService.getComments(this.sneakerId, null, null, this.pageSize).subscribe({
      next: (page) => {
        this.rootComments = page.content;
        this.hasNext = page.hasNext;
        this.nextCursorCreatedAt = page.nextCursorCreatedAt;
        this.nextCursorId = page.nextCursorId;
        this.loadingInitial = false;
      },
      error: (err) => {
        console.error('Greška pri učitavanju komentara:', err);
        this.errorMessage = 'Neuspešno učitavanje komentara.';
        this.loadingInitial = false;
      }
    });
  }

  loadMore(): void {
    if (!this.hasNext || !this.nextCursorCreatedAt || this.nextCursorId === null) return;
    this.loadingMore = true;

    this.commentService
      .getComments(this.sneakerId, this.nextCursorCreatedAt, this.nextCursorId, this.pageSize)
      .subscribe({
        next: (page) => {
          this.rootComments = [...this.rootComments, ...page.content];
          this.hasNext = page.hasNext;
          this.nextCursorCreatedAt = page.nextCursorCreatedAt;
          this.nextCursorId = page.nextCursorId;
          this.loadingMore = false;
        },
        error: () => {
          this.loadingMore = false;
        }
      });
  }

  postRootComment(): void {
    const trimmed = this.newCommentContent.trim();
    if (!trimmed) return;
    this.posting = true;
    this.errorMessage = '';

    this.commentService.createComment(this.sneakerId, trimmed, null).subscribe({
      next: () => {
        this.posting = false;
        this.newCommentContent = '';
        this.reloadFromTop();
      },
      error: (err) => {
        this.posting = false;
        this.errorMessage = err.error?.error || 'Greška pri objavljivanju komentara.';
      }
    });
  }
}
