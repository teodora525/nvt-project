import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Manufacturer, SneakerCard, SneakerService } from '../../services/sneaker.service';
import { CursorPage } from '../../services/user.service';

@Component({
  selector: 'app-sneaker-catalog',
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="catalog-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Katalog patika</h1>
          <p class="page-subtitle">Pretražujte i filtrirajte sve dostupne patike na OnlyKicks platformi</p>
        </div>
      </div>

      <!-- Server-side filters (4 parameters) -->
      <div class="filter-card">
        <div class="filter-grid">
          <div class="filter-item">
            <label>Pretraga (Naziv ili brend)</label>
            <input
              type="text"
              [(ngModel)]="search"
              (keyup.enter)="applyFilters()"
              placeholder="npr. Air Max, Dunk, Ultraboost..."
              class="form-control"
            />
          </div>

          <div class="filter-item">
            <label>Proizvođač</label>
            <select [(ngModel)]="manufacturerId" (change)="applyFilters()" class="form-control">
              <option value="ALL">Svi proizvođači</option>
              @for (m of manufacturers; track m.id) {
                <option [value]="m.id">{{ m.name }}</option>
              }
            </select>
          </div>

          <div class="filter-item">
            <label>Veličina (EU)</label>
            <select [(ngModel)]="sizeFilter" (change)="applyFilters()" class="form-control">
              <option value="ALL">Sve veličine</option>
              @for (s of allSizes; track s) {
                <option [value]="s">EU {{ s }}</option>
              }
            </select>
          </div>

          <div class="filter-item checkbox-item">
            <label class="checkbox-label">
              <input type="checkbox" [(ngModel)]="inStockOnly" (change)="applyFilters()" />
              <span>Samo na stanju</span>
            </label>
          </div>

          <div class="filter-actions">
            <button (click)="applyFilters()" class="btn-primary">Filtriraj</button>
            <button (click)="resetFilters()" class="btn-secondary">Resetuj</button>
          </div>
        </div>
      </div>

      <!-- Sneaker Cards Grid -->
      @if (loading) {
        <div class="state-box">Učitavanje patika...</div>
      } @else if (sneakersPage && sneakersPage.content.length > 0) {
        <div class="sneaker-grid">
          @for (sneaker of sneakersPage.content; track sneaker.id) {
            <a [routerLink]="['/sneakers', sneaker.id]" class="sneaker-card">
              <div class="card-image-wrap">
                @if (sneaker.imageUrls.length > 0) {
                  <img [src]="sneaker.imageUrls[0]" [alt]="sneaker.name" class="card-image" loading="lazy" />
                  @if (sneaker.imageUrls.length > 1) {
                    <span class="photo-count">📷 {{ sneaker.imageUrls.length }}</span>
                  }
                } @else {
                  <div class="image-placeholder">
                    <span class="placeholder-icon">👟</span>
                    <span class="placeholder-brand">{{ sneaker.manufacturerName }}</span>
                  </div>
                }
              </div>

              <div class="card-body">
                <span class="brand-badge">{{ sneaker.manufacturerName }}</span>
                <h3 class="sneaker-name">{{ sneaker.name }}</h3>

                <div class="sizes-section">
                  <span class="sizes-label">Dostupne veličine:</span>
                  @if (sneaker.topSizes.length > 0) {
                    <div class="size-chips">
                      @for (sz of sneaker.topSizes; track sz) {
                        <span class="size-chip">{{ sz }}</span>
                      }
                      @if (sneaker.totalAvailableSizes > sneaker.topSizes.length) {
                        <span class="size-chip size-more">
                          +{{ sneaker.totalAvailableSizes - sneaker.topSizes.length }}
                        </span>
                      }
                    </div>
                  } @else {
                    <span class="out-of-stock">Trenutno rasprodato</span>
                  }
                </div>
              </div>
            </a>
          }
        </div>

        <!-- Keyset (Cursor) Pagination -->
        <div class="pagination-bar">
          <div class="pagination-info">
            Prikazano <strong>{{ sneakersPage.content.length }}</strong> patika
            (Stranica <strong>{{ pageIndex + 1 }}</strong>)
            @if (sneakersPage.estimatedTotal !== null) {
              <span> • ~{{ sneakersPage.estimatedTotal | number }} ukupno u katalogu</span>
            }
          </div>

          <div class="pagination-buttons">
            <button (click)="previousPage()" [disabled]="pageIndex === 0 || loading" class="btn-page">
              Prethodna
            </button>
            <span class="page-number">{{ pageIndex + 1 }}</span>
            <button (click)="nextPage()" [disabled]="!sneakersPage.hasNext || loading" class="btn-page">
              Sledeća
            </button>
          </div>
        </div>
      } @else {
        <div class="state-box">
          Nema patika koje odgovaraju izabranim filterima.
        </div>
      }
    </div>
  `,
  styles: [`
    .catalog-container {
      max-width: 1200px;
      margin: 30px auto;
      padding: 0 20px 40px;
    }
    .page-header {
      margin-bottom: 24px;
    }
    .page-title {
      font-size: 28px;
      font-weight: 800;
      color: #111827;
      margin: 0 0 6px 0;
    }
    .page-subtitle {
      font-size: 14px;
      color: #6b7280;
      margin: 0;
    }
    .filter-card {
      background: #ffffff;
      padding: 20px;
      border-radius: 10px;
      border: 1px solid #e5e7eb;
      margin-bottom: 24px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
    }
    .filter-grid {
      display: grid;
      grid-template-columns: 2fr 1.2fr 1fr auto auto;
      gap: 14px;
      align-items: flex-end;
    }
    @media (max-width: 960px) {
      .filter-grid {
        grid-template-columns: 1fr 1fr;
      }
    }
    @media (max-width: 600px) {
      .filter-grid {
        grid-template-columns: 1fr;
      }
    }
    .filter-item label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #374151;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .checkbox-item {
      padding-bottom: 8px;
    }
    .checkbox-label {
      display: flex !important;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      text-transform: none !important;
      font-size: 13px !important;
      margin-bottom: 0 !important;
    }
    .form-control {
      width: 100%;
      box-sizing: border-box;
      padding: 9px 12px;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      font-size: 14px;
      outline: none;
      background: #ffffff;
    }
    .form-control:focus {
      border-color: #2563eb;
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
    }
    .filter-actions {
      display: flex;
      gap: 8px;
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
    .btn-primary:hover {
      background: #1d4ed8;
    }
    .btn-secondary {
      background: #f3f4f6;
      border: 1px solid #d1d5db;
      color: #374151;
      padding: 9px 16px;
      border-radius: 6px;
      font-weight: 500;
      font-size: 14px;
      cursor: pointer;
    }
    .sneaker-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 20px;
      margin-bottom: 24px;
    }
    @media (max-width: 1100px) {
      .sneaker-grid {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    @media (max-width: 780px) {
      .sneaker-grid {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (max-width: 500px) {
      .sneaker-grid {
        grid-template-columns: 1fr;
      }
    }
    .sneaker-card {
      display: flex;
      flex-direction: column;
      background: #ffffff;
      border-radius: 12px;
      border: 1px solid #e5e7eb;
      overflow: hidden;
      text-decoration: none;
      color: inherit;
      transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
    }
    .sneaker-card:hover {
      transform: translateY(-3px);
      box-shadow: 0 12px 24px -8px rgba(0, 0, 0, 0.12);
      border-color: #93c5fd;
    }
    .card-image-wrap {
      position: relative;
      height: 190px;
      background: #f3f4f6;
      overflow: hidden;
    }
    .card-image {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .photo-count {
      position: absolute;
      bottom: 8px;
      right: 8px;
      background: rgba(17, 24, 39, 0.72);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 999px;
    }
    .image-placeholder {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      background: linear-gradient(135deg, #eff6ff 0%, #f3f4f6 100%);
      color: #6b7280;
    }
    .placeholder-icon {
      font-size: 38px;
    }
    .placeholder-brand {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }
    .card-body {
      padding: 16px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .brand-badge {
      display: inline-block;
      align-self: flex-start;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin-bottom: 8px;
    }
    .sneaker-name {
      margin: 0 0 12px 0;
      font-size: 16px;
      font-weight: 700;
      color: #111827;
      line-height: 1.3;
    }
    .sizes-section {
      margin-top: auto;
    }
    .sizes-label {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: #6b7280;
      margin-bottom: 6px;
    }
    .size-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .size-chip {
      background: #f3f4f6;
      color: #1f2937;
      border: 1px solid #e5e7eb;
      font-size: 12px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 5px;
    }
    .size-more {
      background: #dbeafe;
      color: #1d4ed8;
      border-color: #bfdbfe;
    }
    .out-of-stock {
      font-size: 12px;
      color: #dc2626;
      font-weight: 600;
    }
    .state-box {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 48px 20px;
      text-align: center;
      color: #6b7280;
      font-size: 15px;
    }
    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
    }
    .pagination-info {
      font-size: 13px;
      color: #6b7280;
    }
    .pagination-buttons {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .btn-page {
      background: #ffffff;
      border: 1px solid #d1d5db;
      padding: 6px 14px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
    }
    .btn-page:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .page-number {
      font-weight: 600;
      font-size: 14px;
      color: #111827;
      padding: 0 4px;
    }
  `]
})
export class SneakerCatalogComponent implements OnInit {
  allSizes = Array.from({ length: 15 }, (_, i) => 33 + i); // 33..47
  manufacturers: Manufacturer[] = [];

  search = '';
  manufacturerId = 'ALL';
  sizeFilter = 'ALL';
  inStockOnly = false;

  pageSize = 12;
  pageIndex = 0;
  cursorStack: Array<{ createdAt: string | null; id: number | null }> = [{ createdAt: null, id: null }];
  sneakersPage: CursorPage<SneakerCard> | null = null;
  loading = false;

  constructor(private sneakerService: SneakerService) {}

  ngOnInit(): void {
    this.sneakerService.getManufacturers().subscribe({
      next: (list) => (this.manufacturers = list),
      error: () => {}
    });
    this.loadSneakers();
  }

  loadSneakers(): void {
    this.loading = true;
    const currentCursor = this.cursorStack[this.pageIndex] ?? { createdAt: null, id: null };
    const mId = this.manufacturerId !== 'ALL' ? Number(this.manufacturerId) : null;
    const sz = this.sizeFilter !== 'ALL' ? Number(this.sizeFilter) : null;

    this.sneakerService.searchSneakers(
      this.search,
      mId,
      sz,
      this.inStockOnly,
      currentCursor.createdAt,
      currentCursor.id,
      this.pageSize
    ).subscribe({
      next: (page) => {
        this.sneakersPage = page;
        this.loading = false;
      },
      error: (err) => {
        console.error('Greška pri učitavanju patika:', err);
        this.loading = false;
      }
    });
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.cursorStack = [{ createdAt: null, id: null }];
    this.loadSneakers();
  }

  resetFilters(): void {
    this.search = '';
    this.manufacturerId = 'ALL';
    this.sizeFilter = 'ALL';
    this.inStockOnly = false;
    this.applyFilters();
  }

  nextPage(): void {
    if (!this.sneakersPage?.hasNext || !this.sneakersPage.nextCursorCreatedAt || this.sneakersPage.nextCursorId === null) {
      return;
    }
    this.pageIndex++;
    this.cursorStack[this.pageIndex] = {
      createdAt: this.sneakersPage.nextCursorCreatedAt,
      id: this.sneakersPage.nextCursorId
    };
    this.loadSneakers();
  }

  previousPage(): void {
    if (this.pageIndex === 0) return;
    this.pageIndex--;
    this.loadSneakers();
  }
}
