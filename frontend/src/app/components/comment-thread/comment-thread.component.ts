import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CommentItem, CommentService } from '../../services/comment.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-comment-thread',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="comment-node" [class.nested-node]="comment.depth > 1">
      <div class="comment-card" [class.comment-deleted]="comment.deleted" [class.comment-admin-card]="comment.authorAdmin">
        <div class="comment-header">
          <div class="author-info">
            @if (!comment.deleted && comment.authorProfilePictureUrl && !imgFailed) {
              <img
                [src]="comment.authorProfilePictureUrl"
                [alt]="comment.authorName"
                class="author-avatar"
                (error)="imgFailed = true"
              />
            } @else {
              <div class="avatar-initials" [class.avatar-deleted]="comment.deleted">
                {{ comment.authorInitials }}
              </div>
            }

            <div>
              <div class="author-line">
                <span class="author-name">{{ comment.authorName }}</span>
                @if (comment.authorAdmin) {
                  <span class="admin-badge">ADMIN</span>
                }
                <span class="depth-tag">Nivo {{ comment.depth }}/5</span>
              </div>
              <div class="time-line">
                <span>{{ comment.createdAt | date:'dd.MM.yyyy HH:mm' }}</span>
                @if (comment.editedAt) {
                  <span class="edited-tag">• izmenjeno: {{ comment.editedAt | date:'dd.MM.yyyy HH:mm' }}</span>
                }
              </div>
            </div>
          </div>
        </div>

        @if (!editing) {
          <p class="comment-body" [class.deleted-text]="comment.deleted">{{ comment.content }}</p>
        } @else {
          <div class="inline-form">
            <textarea
              [(ngModel)]="editContent"
              rows="3"
              maxlength="2000"
              class="comment-textarea"
              placeholder="Izmenite komentar..."
            ></textarea>
            <div class="inline-actions">
              <button type="button" (click)="cancelEdit()" class="btn-ghost">Otkaži</button>
              <button
                type="button"
                (click)="submitEdit()"
                [disabled]="busy || !editContent.trim()"
                class="btn-primary-sm"
              >
                {{ busy ? 'Čuvanje...' : 'Sačuvaj izmenu' }}
              </button>
            </div>
          </div>
        }

        @if (actionError) {
          <div class="inline-error">{{ actionError }}</div>
        }

        @if (!comment.deleted && !editing) {
          <div class="comment-actions">
            @if (comment.depth < 5) {
              <button type="button" (click)="toggleReply()" class="action-btn">
                ↩ Odgovori
              </button>
            } @else {
              <span class="max-depth-note">Dostignut maks. nivo (5/5)</span>
            }

            @if (isOwnComment) {
              <button type="button" (click)="startEdit()" class="action-btn">
                ✎ Izmeni
              </button>
            }

            @if (canDelete) {
              <button
                type="button"
                (click)="deleteThis(false)"
                [disabled]="busy"
                class="action-btn action-danger"
              >
                🗑 Obriši
              </button>
            }

            @if (auth.isAdmin() && comment.replies.length > 0) {
              <button
                type="button"
                (click)="deleteThis(true)"
                [disabled]="busy"
                class="action-btn action-cascade"
                title="Admin: fizički briše ovaj komentar i sve podkomentare ispod njega"
              >
                💥 Obriši celu nit
              </button>
            }
          </div>
        } @else if (comment.deleted && auth.isAdmin()) {
          <div class="comment-actions">
            <button
              type="button"
              (click)="deleteThis(true)"
              [disabled]="busy"
              class="action-btn action-cascade"
            >
              💥 Obriši celu nit (Admin)
            </button>
          </div>
        }

        <!-- Inline Reply Form -->
        @if (replying) {
          <div class="inline-form reply-box">
            <textarea
              [(ngModel)]="replyContent"
              rows="2"
              maxlength="2000"
              class="comment-textarea"
              placeholder="Napišite odgovor (nivo {{ comment.depth + 1 }}/5)..."
            ></textarea>
            <div class="inline-actions">
              <button type="button" (click)="toggleReply()" class="btn-ghost">Otkaži</button>
              <button
                type="button"
                (click)="submitReply()"
                [disabled]="busy || !replyContent.trim()"
                class="btn-primary-sm"
              >
                {{ busy ? 'Slanje...' : 'Pošalji odgovor' }}
              </button>
            </div>
          </div>
        }
      </div>

      <!-- Recursive Replies -->
      @if (comment.replies && comment.replies.length > 0) {
        <div class="replies-list">
          @for (child of comment.replies; track child.id) {
            <app-comment-thread
              [comment]="child"
              [sneakerId]="sneakerId"
              (changed)="changed.emit()"
            />
          }
        </div>
      }
    </div>
  `,
  styles: [`
    .comment-node {
      margin-bottom: 12px;
    }
    .nested-node {
      margin-top: 10px;
      margin-bottom: 0;
    }
    .replies-list {
      margin-left: 24px;
      padding-left: 16px;
      border-left: 2px solid #e5e7eb;
    }
    @media (max-width: 640px) {
      .replies-list {
        margin-left: 10px;
        padding-left: 10px;
      }
    }
    .comment-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 14px 16px;
    }
    .comment-admin-card {
      border-left: 3px solid #f59e0b;
      background: #fffdf7;
    }
    .comment-deleted {
      background: #f9fafb;
      border-style: dashed;
    }
    .comment-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }
    .author-info {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .author-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      object-fit: cover;
      border: 1px solid #d1d5db;
      flex-shrink: 0;
    }
    .avatar-initials {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: #dbeafe;
      color: #1d4ed8;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .avatar-deleted {
      background: #e5e7eb;
      color: #6b7280;
    }
    .author-line {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .author-name {
      font-weight: 700;
      font-size: 14px;
      color: #111827;
    }
    .admin-badge {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      font-size: 10px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 4px;
      letter-spacing: 0.5px;
    }
    .depth-tag {
      font-size: 11px;
      color: #9ca3af;
    }
    .time-line {
      font-size: 12px;
      color: #6b7280;
      margin-top: 2px;
    }
    .edited-tag {
      color: #2563eb;
      font-weight: 500;
      margin-left: 6px;
    }
    .comment-body {
      margin: 6px 0 10px 0;
      font-size: 14px;
      line-height: 1.55;
      color: #1f2937;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .deleted-text {
      color: #6b7280;
      font-style: italic;
    }
    .comment-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .action-btn {
      background: none;
      border: none;
      padding: 3px 6px;
      font-size: 12px;
      font-weight: 600;
      color: #4b5563;
      cursor: pointer;
      border-radius: 4px;
    }
    .action-btn:hover {
      background: #f3f4f6;
      color: #111827;
    }
    .action-danger {
      color: #dc2626;
    }
    .action-danger:hover {
      background: #fef2f2;
      color: #b91c1c;
    }
    .action-cascade {
      color: #9a3412;
    }
    .action-cascade:hover {
      background: #ffedd5;
      color: #7c2d12;
    }
    .max-depth-note {
      font-size: 11px;
      color: #9ca3af;
      font-style: italic;
    }
    .inline-form {
      margin-top: 10px;
    }
    .reply-box {
      padding-top: 10px;
      border-top: 1px solid #f3f4f6;
    }
    .comment-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 9px 12px;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 13px;
      font-family: inherit;
      resize: vertical;
      outline: none;
    }
    .comment-textarea:focus {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
    }
    .inline-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 8px;
    }
    .btn-primary-sm {
      background: #2563eb;
      color: white;
      border: none;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary-sm:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .btn-ghost {
      background: #f3f4f6;
      border: 1px solid #d1d5db;
      color: #374151;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
    }
    .inline-error {
      background: #fee2e2;
      color: #b91c1c;
      font-size: 12px;
      padding: 6px 10px;
      border-radius: 6px;
      margin: 6px 0;
    }
  `]
})
export class CommentThreadComponent {
  @Input({ required: true }) comment!: CommentItem;
  @Input({ required: true }) sneakerId!: number;
  @Output() changed = new EventEmitter<void>();

  imgFailed = false;
  replying = false;
  replyContent = '';
  editing = false;
  editContent = '';
  busy = false;
  actionError = '';

  constructor(
    private commentService: CommentService,
    public auth: AuthService
  ) {}

  get isOwnComment(): boolean {
    const uid = this.auth.currentUser()?.id;
    return uid !== undefined && this.comment.authorId === uid;
  }

  get canDelete(): boolean {
    return this.auth.isAdmin() || this.isOwnComment;
  }

  toggleReply(): void {
    this.replying = !this.replying;
    this.replyContent = '';
    this.actionError = '';
  }

  submitReply(): void {
    const trimmed = this.replyContent.trim();
    if (!trimmed) return;
    this.busy = true;
    this.actionError = '';

    this.commentService.createComment(this.sneakerId, trimmed, this.comment.id).subscribe({
      next: () => {
        this.busy = false;
        this.replying = false;
        this.replyContent = '';
        this.changed.emit();
      },
      error: (err) => {
        this.busy = false;
        this.actionError = err.error?.error || 'Greška pri slanju odgovora.';
      }
    });
  }

  startEdit(): void {
    this.editing = true;
    this.editContent = this.comment.content;
    this.replying = false;
    this.actionError = '';
  }

  cancelEdit(): void {
    this.editing = false;
    this.editContent = '';
    this.actionError = '';
  }

  submitEdit(): void {
    const trimmed = this.editContent.trim();
    if (!trimmed) return;
    this.busy = true;
    this.actionError = '';

    this.commentService.updateComment(this.comment.id, trimmed).subscribe({
      next: () => {
        this.busy = false;
        this.editing = false;
        this.changed.emit();
      },
      error: (err) => {
        this.busy = false;
        this.actionError = err.error?.error || 'Greška pri izmeni komentara.';
      }
    });
  }

  deleteThis(cascade: boolean): void {
    this.busy = true;
    this.actionError = '';

    this.commentService.deleteComment(this.comment.id, cascade).subscribe({
      next: () => {
        this.busy = false;
        this.changed.emit();
      },
      error: (err) => {
        this.busy = false;
        this.actionError = err.error?.error || 'Greška pri brisanju komentara.';
      }
    });
  }
}
