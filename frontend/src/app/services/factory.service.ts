import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CursorPage } from './user.service';

export interface Factory {
  id: number;
  name: string;
  address: string;
  country: string;
  city: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface FactoryCreateRequest {
  name: string;
  address: string;
  country: string;
  city: string;
}

export interface FactoryUpdateRequest extends FactoryCreateRequest {
  version: number;
}

@Injectable({
  providedIn: 'root'
})
export class FactoryService {
  private apiUrl = 'http://localhost:8080/api/admin/factories';

  constructor(private http: HttpClient) {}

  searchFactories(
    search?: string,
    country?: string,
    city?: string,
    cursorCreatedAt?: string | null,
    cursorId?: number | null,
    size: number = 10
  ): Observable<CursorPage<Factory>> {
    let params = new HttpParams().set('size', size.toString());

    if (search && search.trim() !== '') {
      params = params.set('search', search.trim());
    }
    if (country && country !== 'ALL') {
      params = params.set('country', country);
    }
    if (city && city !== 'ALL') {
      params = params.set('city', city);
    }
    if (cursorCreatedAt && cursorId !== null && cursorId !== undefined) {
      params = params
        .set('cursorCreatedAt', cursorCreatedAt)
        .set('cursorId', cursorId.toString());
    }

    return this.http.get<CursorPage<Factory>>(this.apiUrl, { params });
  }

  getCountries(): Observable<string[]> {
    return this.http.get<string[]>(`${this.apiUrl}/countries`);
  }

  getCities(country?: string): Observable<string[]> {
    let params = new HttpParams();
    if (country && country !== 'ALL') {
      params = params.set('country', country);
    }
    return this.http.get<string[]>(`${this.apiUrl}/cities`, { params });
  }

  getFactoryById(id: number): Observable<Factory> {
    return this.http.get<Factory>(`${this.apiUrl}/${id}`);
  }

  createFactory(request: FactoryCreateRequest): Observable<Factory> {
    return this.http.post<Factory>(this.apiUrl, request);
  }

  updateFactory(id: number, request: FactoryUpdateRequest): Observable<Factory> {
    return this.http.put<Factory>(`${this.apiUrl}/${id}`, request);
  }

  deleteFactory(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
