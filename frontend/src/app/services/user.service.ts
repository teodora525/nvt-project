import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface UserSummary {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  profilePictureUrl: string;
  role: 'ROLE_USER' | 'ROLE_ADMIN';
  active: boolean;
  createdAt: string;
  maskedCardNumber: string;
}

export interface CursorPage<T> {
  content: T[];
  size: number;
  hasNext: boolean;
  nextCursorCreatedAt: string | null;
  nextCursorId: number | null;
  estimatedTotal: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private apiUrl = 'http://localhost:8080/api/admin/users';

  constructor(private http: HttpClient) {}

  searchUsers(
    search?: string,
    role?: string,
    active?: boolean | null,
    cursorCreatedAt?: string | null,
    cursorId?: number | null,
    size: number = 10
  ): Observable<CursorPage<UserSummary>> {
    let params = new HttpParams().set('size', size.toString());

    if (search && search.trim() !== '') {
      params = params.set('search', search.trim());
    }
    if (role && role !== 'ALL') {
      params = params.set('role', role);
    }
    if (active !== null && active !== undefined) {
      params = params.set('active', active.toString());
    }
    if (cursorCreatedAt && cursorId !== null && cursorId !== undefined) {
      params = params
        .set('cursorCreatedAt', cursorCreatedAt)
        .set('cursorId', cursorId.toString());
    }

    return this.http.get<CursorPage<UserSummary>>(this.apiUrl, { params });
  }
}
