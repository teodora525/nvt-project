import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SneakerDetail, SneakerService } from '../../services/sneaker.service';
import { AuthService } from '../../services/auth.service';
import { SneakerCommentsComponent } from '../sneaker-comments/sneaker-comments.component';

@Component({
  selector: 'app-sneaker-detail',
  imports: [CommonModule, RouterLink, SneakerCommentsComponent],
  template: `
    <div class="detail-container">
      <div class="top-bar">
        <a routerLink="/sneakers" class="back-link">← Nazad na katalog patika</a>
        @if (auth.isAdmin() && sneaker) {
          <a routerLink="/admin/sneakers" class="admin-link">🛠️ Upravljaj patikama</a>
        }
      </div>

      @if (loading) {
        <div class="state-box">Učitavanje detalja patike...</div>
      } @else if (errorMessage) {
        <div class="error-box">{{ errorMessage }}</div>
      } @else if (sneaker) {
        <div class="detail-card">
          <!-- Left: High-resolution Image Carousel -->
          <div class="carousel-section">
            @if (sneaker.imageUrls.length > 0) {
              <div class="carousel-stage">
                <img
                  [src]="sneaker.imageUrls[activeImageIndex]"
                  [alt]="sneaker.name"
                  class="carousel-main-image"
                />

                @if (sneaker.imageUrls.length > 1) {
                  <button
                    type="button"
                    (click)="prevImage()"
                    class="carousel-arrow arrow-left"
                    aria-label="Prethodna slika"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    (click)="nextImage()"
                    class="carousel-arrow arrow-right"
                    aria-label="Sledeća slika"
                  >
                    ›
                  </button>
                  <div class="carousel-counter">
                    {{ activeImageIndex + 1 }} / {{ sneaker.imageUrls.length }}
                  </div>
                }
              </div>

              @if (sneaker.imageUrls.length > 1) {
                <div class="thumbnail-strip">
                  @for (img of sneaker.imageUrls; track img; let idx = $index) {
                    <button
                      type="button"
                      (click)="selectImage(idx)"
                      class="thumb-btn"
                      [class.thumb-active]="idx === activeImageIndex"
                    >
                      <img [src]="img" [alt]="'Slika ' + (idx + 1)" />
                    </button>
                  }
                </div>
              }
            } @else {
              <div class="no-image-stage">
                <span class="placeholder-icon">👟</span>
                <p>Nema dostupnih fotografija za ovaj sintetički artikal</p>
              </div>
            }
          </div>

          <!-- Right: Sneaker Information & All Sizes -->
          <div class="info-section">
            <span class="brand-badge">{{ sneaker.manufacturerName }}</span>
            <h1 class="sneaker-title">{{ sneaker.name }}</h1>
            <p class="sneaker-meta">
              Artikal #{{ sneaker.id }} • Dodato: {{ sneaker.createdAt | date:'dd.MM.yyyy HH:mm' }}
            </p>

            <hr class="divider" />

            <h3 class="section-title">Dostupne veličine i stanje na lageru</h3>
            @if (sneaker.sizes.length > 0) {
              <div class="sizes-grid">
                @for (s of sneaker.sizes; track s.size) {
                  <div
                    class="size-box"
                    [class.size-selected]="selectedSize === s.size"
                    [class.size-unavailable]="s.quantity === 0"
                    (click)="s.quantity > 0 && (selectedSize = s.size)"
                  >
                    <div class="size-num">EU {{ s.size }}</div>
                    <div class="size-qty">
                      @if (s.quantity > 0) {
                        Na stanju: {{ s.quantity }}
                      } @else {
                        Rasprodato
                      }
                    </div>
                  </div>
                }
              </div>
            } @else {
              <p class="empty-sizes">Nema unetih veličina za ovu patiku.</p>
            }

            @if (selectedSize !== null) {
              <div class="selected-banner">
                Izabrana veličina: <strong>EU {{ selectedSize }}</strong>
              </div>
            }
          </div>
        </div>

        <app-sneaker-comments [sneakerId]="sneaker.id" />
      }
    </div>
  `,
  styles: [`
    .detail-container {
      max-width: 1120px;
      margin: 28px auto;
      padding: 0 20px 50px;
    }
    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }
    .back-link {
      color: #2563eb;
      text-decoration: none;
      font-weight: 600;
      font-size: 14px;
    }
    .back-link:hover {
      text-decoration: underline;
    }
    .admin-link {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 7px 14px;
      border-radius: 6px;
      text-decoration: none;
      font-size: 13px;
      font-weight: 600;
    }
    .detail-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 14px;
      padding: 28px;
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 32px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
    }
    @media (max-width: 860px) {
      .detail-card {
        grid-template-columns: 1fr;
      }
    }
    .carousel-stage {
      position: relative;
      width: 100%;
      height: 430px;
      border-radius: 12px;
      overflow: hidden;
      background: #f3f4f6;
      border: 1px solid #e5e7eb;
    }
    .carousel-main-image {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #f9fafb;
    }
    .carousel-arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 42px;
      height: 42px;
      border-radius: 50%;
      border: none;
      background: rgba(17, 24, 39, 0.72);
      color: #ffffff;
      font-size: 26px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: background 0.2s;
    }
    .carousel-arrow:hover {
      background: rgba(17, 24, 39, 0.92);
    }
    .arrow-left {
      left: 12px;
    }
    .arrow-right {
      right: 12px;
    }
    .carousel-counter {
      position: absolute;
      bottom: 12px;
      right: 12px;
      background: rgba(17, 24, 39, 0.75);
      color: #ffffff;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
    }
    .thumbnail-strip {
      display: flex;
      gap: 10px;
      margin-top: 12px;
      overflow-x: auto;
      padding-bottom: 4px;
    }
    .thumb-btn {
      width: 74px;
      height: 74px;
      padding: 0;
      border-radius: 8px;
      border: 2px solid #e5e7eb;
      overflow: hidden;
      cursor: pointer;
      background: #f9fafb;
      flex-shrink: 0;
    }
    .thumb-btn img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .thumb-active {
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.25);
    }
    .no-image-stage {
      height: 360px;
      border-radius: 12px;
      background: linear-gradient(135deg, #eff6ff 0%, #f3f4f6 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: #6b7280;
    }
    .placeholder-icon {
      font-size: 64px;
      margin-bottom: 10px;
    }
    .brand-badge {
      display: inline-block;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 5px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 10px;
    }
    .sneaker-title {
      font-size: 28px;
      font-weight: 800;
      color: #111827;
      margin: 0 0 8px 0;
    }
    .sneaker-meta {
      font-size: 13px;
      color: #6b7280;
      margin: 0;
    }
    .divider {
      border: none;
      border-top: 1px solid #e5e7eb;
      margin: 22px 0;
    }
    .section-title {
      font-size: 15px;
      font-weight: 700;
      color: #374151;
      margin: 0 0 14px 0;
    }
    .sizes-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
      gap: 10px;
    }
    .size-box {
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 10px 12px;
      text-align: center;
      cursor: pointer;
      transition: all 0.15s;
      background: #ffffff;
    }
    .size-box:hover:not(.size-unavailable) {
      border-color: #2563eb;
      background: #eff6ff;
    }
    .size-selected {
      border-color: #2563eb;
      background: #dbeafe;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
    }
    .size-unavailable {
      opacity: 0.45;
      background: #f3f4f6;
      cursor: not-allowed;
    }
    .size-num {
      font-weight: 700;
      font-size: 15px;
      color: #111827;
    }
    .size-qty {
      font-size: 11px;
      color: #059669;
      margin-top: 4px;
      font-weight: 600;
    }
    .size-unavailable .size-qty {
      color: #dc2626;
    }
    .selected-banner {
      margin-top: 18px;
      background: #ecfdf5;
      border: 1px solid #34d399;
      color: #065f46;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 14px;
    }
    .state-box, .error-box {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 40px 20px;
      text-align: center;
      font-size: 15px;
    }
    .error-box {
      background: #fee2e2;
      border-color: #f87171;
      color: #b91c1c;
    }
    .empty-sizes {
      color: #6b7280;
      font-size: 14px;
    }
  `]
})
export class SneakerDetailComponent implements OnInit {
  sneaker: SneakerDetail | null = null;
  loading = true;
  errorMessage = '';
  activeImageIndex = 0;
  selectedSize: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private sneakerService: SneakerService,
    public auth: AuthService
  ) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.paramMap.get('id');
    const id = Number(idParam);
    if (!id || Number.isNaN(id)) {
      this.loading = false;
      this.errorMessage = 'Neispravan ID patike.';
      return;
    }

    this.sneakerService.getSneakerDetails(id).subscribe({
      next: (detail) => {
        this.sneaker = detail;
        this.activeImageIndex = 0;
        const firstAvailable = detail.sizes.find(s => s.quantity > 0);
        this.selectedSize = firstAvailable ? firstAvailable.size : null;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.errorMessage = err.status === 404
          ? 'Patika nije pronađena.'
          : 'Greška pri učitavanju detalja patike.';
      }
    });
  }

  prevImage(): void {
    if (!this.sneaker || this.sneaker.imageUrls.length <= 1) return;
    this.activeImageIndex =
      (this.activeImageIndex - 1 + this.sneaker.imageUrls.length) % this.sneaker.imageUrls.length;
  }

  nextImage(): void {
    if (!this.sneaker || this.sneaker.imageUrls.length <= 1) return;
    this.activeImageIndex = (this.activeImageIndex + 1) % this.sneaker.imageUrls.length;
  }

  selectImage(index: number): void {
    this.activeImageIndex = index;
  }
}
