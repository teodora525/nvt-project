import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CursorPage } from './user.service';

export interface Manufacturer {
  id: number;
  name: string;
}

export interface SneakerSizeItem {
  size: number;
  quantity: number;
}

export interface SneakerCard {
  id: number;
  name: string;
  manufacturerId: number;
  manufacturerName: string;
  imageUrls: string[];
  topSizes: number[];
  totalAvailableSizes: number;
  version: number;
  createdAt: string;
}

export interface SneakerDetail {
  id: number;
  name: string;
  manufacturerId: number;
  manufacturerName: string;
  imageUrls: string[];
  sizes: SneakerSizeItem[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SneakerCreateRequest {
  name: string;
  manufacturerId: number;
  sizes: SneakerSizeItem[];
  imageUrls: string[];
}

export interface SneakerUpdateRequest extends SneakerCreateRequest {
  version: number;
}

@Injectable({
  providedIn: 'root'
})
export class SneakerService {
  private apiUrl = 'http://localhost:8080/api/sneakers';
  private adminApiUrl = 'http://localhost:8080/api/admin/sneakers';

  constructor(private http: HttpClient) {}

  getManufacturers(): Observable<Manufacturer[]> {
    return this.http.get<Manufacturer[]>(`${this.apiUrl}/manufacturers`);
  }

  searchSneakers(
    search?: string,
    manufacturerId?: number | null,
    size?: number | null,
    inStockOnly?: boolean,
    cursorCreatedAt?: string | null,
    cursorId?: number | null,
    pageSize: number = 12
  ): Observable<CursorPage<SneakerCard>> {
    let params = new HttpParams().set('pageSize', pageSize.toString());

    if (search && search.trim() !== '') {
      params = params.set('search', search.trim());
    }
    if (manufacturerId !== null && manufacturerId !== undefined) {
      params = params.set('manufacturerId', manufacturerId.toString());
    }
    if (size !== null && size !== undefined) {
      params = params.set('size', size.toString());
    }
    if (inStockOnly) {
      params = params.set('inStockOnly', 'true');
    }
    if (cursorCreatedAt && cursorId !== null && cursorId !== undefined) {
      params = params
        .set('cursorCreatedAt', cursorCreatedAt)
        .set('cursorId', cursorId.toString());
    }

    return this.http.get<CursorPage<SneakerCard>>(this.apiUrl, { params });
  }

  getSneakerDetails(id: number): Observable<SneakerDetail> {
    return this.http.get<SneakerDetail>(`${this.apiUrl}/${id}`);
  }

  createSneaker(request: SneakerCreateRequest): Observable<SneakerDetail> {
    return this.http.post<SneakerDetail>(this.adminApiUrl, request);
  }

  updateSneaker(id: number, request: SneakerUpdateRequest): Observable<SneakerDetail> {
    return this.http.put<SneakerDetail>(`${this.adminApiUrl}/${id}`, request);
  }

  deleteSneaker(id: number): Observable<void> {
    return this.http.delete<void>(`${this.adminApiUrl}/${id}`);
  }
}
