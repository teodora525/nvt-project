import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CursorPage } from './user.service';

export interface CommentItem {
  id: number;
  sneakerId: number;
  parentId: number | null;
  rootId: number | null;
  depth: number;
  authorId: number | null;
  authorName: string;
  authorInitials: string;
  authorProfilePictureUrl: string | null;
  authorAdmin: boolean;
  content: string;
  deleted: boolean;
  createdAt: string;
  editedAt: string | null;
  replies: CommentItem[];
}

export interface DeleteCommentResponse {
  mode: 'HARD_DELETED' | 'SOFT_DELETED' | 'CASCADE_DELETED';
  deletedCount: number;
  message: string;
}

@Injectable({
  providedIn: 'root'
})
export class CommentService {
  private apiUrl = 'http://localhost:8080/api';

  constructor(private http: HttpClient) {}

  getComments(
    sneakerId: number,
    cursorCreatedAt?: string | null,
    cursorId?: number | null,
    size: number = 20
  ): Observable<CursorPage<CommentItem>> {
    let params = new HttpParams().set('size', size.toString());
    if (cursorCreatedAt && cursorId !== null && cursorId !== undefined) {
      params = params
        .set('cursorCreatedAt', cursorCreatedAt)
        .set('cursorId', cursorId.toString());
    }
    return this.http.get<CursorPage<CommentItem>>(`${this.apiUrl}/sneakers/${sneakerId}/comments`, { params });
  }

  createComment(sneakerId: number, content: string, parentId?: number | null): Observable<CommentItem> {
    return this.http.post<CommentItem>(`${this.apiUrl}/sneakers/${sneakerId}/comments`, {
      content,
      parentId: parentId ?? null
    });
  }

  updateComment(commentId: number, content: string): Observable<CommentItem> {
    return this.http.put<CommentItem>(`${this.apiUrl}/comments/${commentId}`, { content });
  }

  deleteComment(commentId: number, cascade: boolean = false): Observable<DeleteCommentResponse> {
    const params = new HttpParams().set('cascade', cascade.toString());
    return this.http.delete<DeleteCommentResponse>(`${this.apiUrl}/comments/${commentId}`, { params });
  }
}
