import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import {
  Manufacturer,
  SneakerCard,
  SneakerService,
  SneakerSizeItem
} from '../../services/sneaker.service';
import { AuthService } from '../../services/auth.service';
import { CursorPage } from '../../services/user.service';

interface PendingImage {
  file: File;
  previewUrl: string;
}

@Component({
  selector: 'app-admin-sneakers',
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="admin-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Upravljanje patikama</h1>
          <p class="page-subtitle">
            Kreiranje, izmena (optimistic locking + asinhrono čišćenje slika), fizičko brisanje i serverska pretraga
          </p>
        </div>
        <button (click)="openCreateModal()" class="btn-primary">+ Nova patika</button>
      </div>

      @if (feedbackMessage) {
        <div class="alert-success">
          <span>✓ {{ feedbackMessage }}</span>
          <button (click)="feedbackMessage = ''" class="alert-close">×</button>
        </div>
      }

      @if (globalError) {
        <div class="alert-error">
          <span>{{ globalError }}</span>
          <button (click)="globalError = ''" class="alert-close">×</button>
        </div>
      }

      <!-- Filters -->
      <div class="filter-card">
        <div class="filter-grid">
          <div class="filter-item">
            <label>Pretraga (Naziv ili brend)</label>
            <input
              type="text"
              [(ngModel)]="search"
              (keyup.enter)="applyFilters()"
              placeholder="Unesite naziv patike..."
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

          <div class="filter-actions">
            <button (click)="applyFilters()" class="btn-primary">Filtriraj</button>
            <button (click)="resetFilters()" class="btn-secondary">Resetuj</button>
          </div>
        </div>
      </div>

      <!-- Sneakers Table -->
      <div class="table-card">
        @if (loading) {
          <div class="table-loading">Učitavanje patika...</div>
        } @else if (sneakersPage && sneakersPage.content.length > 0) {
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Patika</th>
                  <th>Proizvođač</th>
                  <th>Dostupne veličine (top 5)</th>
                  <th>Slike</th>
                  <th>Dodato</th>
                  <th class="actions-col">Akcije</th>
                </tr>
              </thead>
              <tbody>
                @for (sneaker of sneakersPage.content; track sneaker.id) {
                  <tr>
                    <td class="sneaker-cell">
                      @if (sneaker.imageUrls.length > 0) {
                        <img [src]="sneaker.imageUrls[0]" [alt]="sneaker.name" class="table-thumb" />
                      } @else {
                        <div class="thumb-placeholder">👟</div>
                      }
                      <div>
                        <a [routerLink]="['/sneakers', sneaker.id]" class="sneaker-link">{{ sneaker.name }}</a>
                        <div class="sneaker-meta">ID: #{{ sneaker.id }} • v{{ sneaker.version }}</div>
                      </div>
                    </td>
                    <td>
                      <span class="badge-brand">{{ sneaker.manufacturerName }}</span>
                    </td>
                    <td>
                      <div class="size-chips">
                        @for (sz of sneaker.topSizes; track sz) {
                          <span class="size-chip">{{ sz }}</span>
                        }
                        @if (sneaker.totalAvailableSizes > sneaker.topSizes.length) {
                          <span class="size-chip size-more">
                            +{{ sneaker.totalAvailableSizes - sneaker.topSizes.length }}
                          </span>
                        }
                        @if (sneaker.topSizes.length === 0) {
                          <span class="empty-muted">Nema na stanju</span>
                        }
                      </div>
                    </td>
                    <td class="date-cell">{{ sneaker.imageUrls.length }}</td>
                    <td class="date-cell">{{ sneaker.createdAt | date:'dd.MM.yyyy HH:mm' }}</td>
                    <td class="actions-cell">
                      <button (click)="openEditModal(sneaker.id)" class="btn-edit">Izmeni</button>
                      <button (click)="confirmDelete(sneaker)" class="btn-delete">Obriši</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Cursor Pagination -->
          <div class="pagination-bar">
            <div class="pagination-info">
              Prikazano <strong>{{ sneakersPage.content.length }}</strong> patika
              (Stranica <strong>{{ pageIndex + 1 }}</strong>)
              @if (sneakersPage.estimatedTotal !== null) {
                <span> • ~{{ sneakersPage.estimatedTotal | number }} ukupno u bazi</span>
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
          <div class="table-empty">
            Nema patika koje odgovaraju izabranim kriterijumima.
          </div>
        }
      </div>

      <!-- Create / Edit Modal -->
      @if (showFormModal) {
        <div class="modal-backdrop" (click)="closeFormModal()">
          <div class="modal-card modal-lg" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2>{{ editingSneakerId !== null ? 'Izmena patike #' + editingSneakerId : 'Nova patika' }}</h2>
              <button (click)="closeFormModal()" class="modal-close">×</button>
            </div>

            @if (modalError) {
              <div class="alert-error modal-alert">
                <div>
                  {{ modalError }}
                  @if (conflictDetected && editingSneakerId !== null) {
                    <div class="conflict-action">
                      <button type="button" (click)="reloadLatestSneaker()" class="btn-warning">
                        ↻ Učitaj najnovije podatke
                      </button>
                    </div>
                  }
                </div>
              </div>
            }

            <form (ngSubmit)="saveSneaker()" #sneakerForm="ngForm">
              <div class="form-row">
                <div class="form-group flex-2">
                  <label for="sName">Naziv patike *</label>
                  <input
                    type="text"
                    id="sName"
                    name="name"
                    [(ngModel)]="formModel.name"
                    required
                    maxlength="255"
                    class="form-control"
                    placeholder="npr. Air Max 90 Infrared"
                  />
                </div>

                <div class="form-group flex-1">
                  <label for="sManufacturer">Proizvođač *</label>
                  <select
                    id="sManufacturer"
                    name="manufacturerId"
                    [(ngModel)]="formModel.manufacturerId"
                    required
                    class="form-control"
                  >
                    <option [ngValue]="null" disabled>Izaberite proizvođača</option>
                    @for (m of manufacturers; track m.id) {
                      <option [ngValue]="m.id">{{ m.name }}</option>
                    }
                  </select>
                </div>
              </div>

              <!-- Sizes selector (33..47) + quantity inputs -->
              <div class="form-group">
                <label>Dostupne veličine (kliknite za dodavanje/uklanjanje) *</label>
                <div class="size-toggle-grid">
                  @for (sz of allSizes; track sz) {
                    <button
                      type="button"
                      (click)="toggleSize(sz)"
                      class="size-toggle-btn"
                      [class.size-toggle-active]="hasSize(sz)"
                    >
                      {{ sz }}
                    </button>
                  }
                </div>

                @if (selectedSizes.length > 0) {
                  <div class="selected-sizes-list">
                    @for (item of selectedSizes; track item.size) {
                      <div class="size-qty-row">
                        <span class="size-qty-label">EU {{ item.size }}</span>
                        <input
                          type="number"
                          min="0"
                          [(ngModel)]="item.quantity"
                          [name]="'qty_' + item.size"
                          required
                          class="qty-input"
                          placeholder="Stanje"
                        />
                        <button type="button" (click)="toggleSize(item.size)" class="qty-remove" title="Ukloni">
                          ×
                        </button>
                      </div>
                    }
                  </div>
                } @else {
                  <p class="hint-warn">Izaberite bar jednu veličinu patike.</p>
                }
              </div>

              <!-- Images manager (min 2 images, uploaded directly to MinIO on submit) -->
              <div class="form-group">
                <label>
                  Slike patike (najmanje 2 slike, direktno na MinIO) *
                  <span class="img-count-badge">Ukupno: {{ totalImagesCount }}</span>
                </label>

                <input
                  type="file"
                  (change)="onImagesSelected($event)"
                  accept="image/*"
                  multiple
                  class="form-control file-input"
                />

                @if (existingImageUrls.length > 0 || pendingImages.length > 0) {
                  <div class="images-preview-grid">
                    @for (url of existingImageUrls; track url; let idx = $index) {
                      <div class="preview-tile">
                        <img [src]="url" alt="Postojeća slika" />
                        <span class="tile-tag">Sačuvana</span>
                        <button type="button" (click)="removeExistingImage(idx)" class="tile-remove" title="Ukloni">
                          ×
                        </button>
                      </div>
                    }
                    @for (p of pendingImages; track p.previewUrl; let idx = $index) {
                      <div class="preview-tile">
                        <img [src]="p.previewUrl" alt="Nova slika" />
                        <span class="tile-tag tile-new">Nova</span>
                        <button type="button" (click)="removePendingImage(idx)" class="tile-remove" title="Ukloni">
                          ×
                        </button>
                      </div>
                    }
                  </div>
                }

                @if (totalImagesCount < 2) {
                  <p class="hint-warn">Potrebno je da patika ima najmanje 2 slike.</p>
                }
              </div>

              @if (editingSneakerId !== null) {
                <p class="version-hint">
                  Trenutna verzija zapisa: <strong>v{{ editingVersion }}</strong> (optimistic locking zaštita)
                </p>
              }

              <div class="modal-footer">
                <button type="button" (click)="closeFormModal()" class="btn-secondary">Otkaži</button>
                <button
                  type="submit"
                  [disabled]="saving || !sneakerForm.form.valid || selectedSizes.length === 0 || totalImagesCount < 2"
                  class="btn-primary"
                >
                  @if (uploadingImages) {
                    Otpremanje slika na MinIO...
                  } @else if (saving) {
                    Čuvanje...
                  } @else {
                    {{ editingSneakerId !== null ? 'Sačuvaj izmene' : 'Kreiraj patiku' }}
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Delete Confirmation Modal -->
      @if (sneakerToDelete) {
        <div class="modal-backdrop" (click)="cancelDelete()">
          <div class="modal-card modal-sm" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2>Potvrda brisanja</h2>
              <button (click)="cancelDelete()" class="modal-close">×</button>
            </div>
            <p class="delete-text">
              Da li ste sigurni da želite trajno (fizički) da obrišete patiku
              <strong>{{ sneakerToDelete.name }}</strong> ({{ sneakerToDelete.manufacturerName }})
              i sve njene slike iz MinIO skladišta?
            </p>
            <div class="modal-footer">
              <button type="button" (click)="cancelDelete()" class="btn-secondary">Otkaži</button>
              <button type="button" (click)="executeDelete()" [disabled]="deleting" class="btn-danger">
                {{ deleting ? 'Brisanje...' : 'Obriši trajno' }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .admin-container {
      max-width: 1200px;
      margin: 30px auto;
      padding: 0 20px 40px;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
      flex-wrap: wrap;
    }
    .page-title {
      font-size: 26px;
      font-weight: 800;
      color: #111827;
      margin: 0 0 6px 0;
    }
    .page-subtitle {
      font-size: 14px;
      color: #6b7280;
      margin: 0;
    }
    .alert-success, .alert-error {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding: 12px 16px;
      border-radius: 8px;
      margin-bottom: 18px;
      font-size: 14px;
    }
    .alert-success {
      background: #ecfdf5;
      border: 1px solid #34d399;
      color: #065f46;
    }
    .alert-error {
      background: #fee2e2;
      border: 1px solid #f87171;
      color: #b91c1c;
    }
    .alert-close {
      background: none;
      border: none;
      font-size: 18px;
      cursor: pointer;
      color: inherit;
    }
    .filter-card {
      background: #ffffff;
      padding: 20px;
      border-radius: 10px;
      border: 1px solid #e5e7eb;
      margin-bottom: 24px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    }
    .filter-grid {
      display: grid;
      grid-template-columns: 2fr 1.2fr 1fr auto;
      gap: 14px;
      align-items: flex-end;
    }
    @media (max-width: 900px) {
      .filter-grid {
        grid-template-columns: 1fr;
      }
    }
    .filter-item label, .form-group label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #374151;
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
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
      box-shadow: 0 0 0 3px rgba(37,99,235,0.1);
    }
    .file-input {
      background: #f9fafb;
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
    .btn-primary:hover:not(:disabled) {
      background: #1d4ed8;
    }
    .btn-primary:disabled {
      opacity: 0.6;
      cursor: not-allowed;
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
    .btn-danger {
      background: #dc2626;
      color: white;
      border: none;
      padding: 9px 18px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-warning {
      background: #d97706;
      color: white;
      border: none;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .table-card {
      background: #ffffff;
      border-radius: 10px;
      border: 1px solid #e5e7eb;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
      overflow: hidden;
    }
    .table-responsive {
      overflow-x: auto;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 14px;
    }
    .data-table th {
      background: #f9fafb;
      padding: 14px 16px;
      font-weight: 600;
      color: #4b5563;
      border-bottom: 1px solid #e5e7eb;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .data-table td {
      padding: 12px 16px;
      border-bottom: 1px solid #f3f4f6;
      color: #374151;
      vertical-align: middle;
    }
    .sneaker-cell {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .table-thumb {
      width: 48px;
      height: 48px;
      border-radius: 8px;
      object-fit: cover;
      border: 1px solid #e5e7eb;
      flex-shrink: 0;
    }
    .thumb-placeholder {
      width: 48px;
      height: 48px;
      border-radius: 8px;
      background: #eff6ff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      flex-shrink: 0;
    }
    .sneaker-link {
      font-weight: 600;
      color: #111827;
      text-decoration: none;
    }
    .sneaker-link:hover {
      color: #2563eb;
      text-decoration: underline;
    }
    .sneaker-meta {
      font-size: 11px;
      color: #9ca3af;
      margin-top: 2px;
    }
    .badge-brand {
      display: inline-block;
      background: #eff6ff;
      color: #1d4ed8;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
    }
    .size-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .size-chip {
      background: #f3f4f6;
      border: 1px solid #e5e7eb;
      color: #1f2937;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .size-more {
      background: #dbeafe;
      color: #1d4ed8;
      border-color: #bfdbfe;
    }
    .empty-muted {
      font-size: 12px;
      color: #9ca3af;
    }
    .date-cell {
      color: #6b7280;
      font-size: 13px;
    }
    .actions-col, .actions-cell {
      text-align: right;
      white-space: nowrap;
    }
    .btn-edit {
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      padding: 5px 12px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      margin-right: 8px;
    }
    .btn-delete {
      background: #fef2f2;
      color: #dc2626;
      border: 1px solid #fecaca;
      padding: 5px 12px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .table-loading, .table-empty {
      padding: 40px;
      text-align: center;
      color: #6b7280;
    }
    .pagination-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      background: #f9fafb;
      border-top: 1px solid #e5e7eb;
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
    }
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(17, 24, 39, 0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 100;
      padding: 20px;
    }
    .modal-card {
      background: #ffffff;
      width: 100%;
      max-width: 660px;
      max-height: 90vh;
      overflow-y: auto;
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 20px 25px -5px rgba(0,0,0,0.15);
    }
    .modal-sm {
      max-width: 440px;
    }
    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 18px;
    }
    .modal-header h2 {
      margin: 0;
      font-size: 19px;
      font-weight: 700;
      color: #111827;
    }
    .modal-close {
      background: none;
      border: none;
      font-size: 24px;
      color: #6b7280;
      cursor: pointer;
    }
    .modal-alert {
      margin-bottom: 16px;
    }
    .conflict-action {
      margin-top: 10px;
    }
    .form-row {
      display: flex;
      gap: 12px;
    }
    .flex-2 {
      flex: 2;
    }
    .flex-1 {
      flex: 1;
    }
    .form-group {
      margin-bottom: 18px;
    }
    .size-toggle-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 12px;
    }
    .size-toggle-btn {
      padding: 6px 11px;
      border-radius: 6px;
      border: 1px solid #d1d5db;
      background: #ffffff;
      color: #374151;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .size-toggle-active {
      background: #2563eb;
      border-color: #2563eb;
      color: #ffffff;
    }
    .selected-sizes-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 8px;
      background: #f9fafb;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid #e5e7eb;
    }
    .size-qty-row {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      padding: 5px 8px;
      border-radius: 6px;
    }
    .size-qty-label {
      font-size: 12px;
      font-weight: 700;
      color: #111827;
      min-width: 42px;
    }
    .qty-input {
      width: 60px;
      padding: 4px 6px;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      font-size: 13px;
    }
    .qty-remove {
      background: none;
      border: none;
      color: #dc2626;
      font-size: 16px;
      cursor: pointer;
      margin-left: auto;
    }
    .img-count-badge {
      background: #eff6ff;
      color: #1d4ed8;
      padding: 2px 7px;
      border-radius: 4px;
      margin-left: 6px;
      font-size: 11px;
    }
    .images-preview-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .preview-tile {
      position: relative;
      height: 100px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #d1d5db;
      background: #f9fafb;
    }
    .preview-tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .tile-tag {
      position: absolute;
      bottom: 4px;
      left: 4px;
      background: rgba(17,24,39,0.75);
      color: #ffffff;
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .tile-new {
      background: #059669;
    }
    .tile-remove {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: none;
      background: rgba(220,38,38,0.9);
      color: white;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
    }
    .hint-warn {
      font-size: 12px;
      color: #b45309;
      margin: 6px 0 0 0;
    }
    .version-hint {
      font-size: 12px;
      color: #6b7280;
      margin: 4px 0 10px 0;
    }
    .delete-text {
      color: #374151;
      font-size: 14px;
      line-height: 1.5;
      margin: 0 0 20px 0;
    }
    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 20px;
    }
  `]
})
export class AdminSneakersComponent implements OnInit, OnDestroy {
  allSizes = Array.from({ length: 15 }, (_, i) => 33 + i); // 33..47
  manufacturers: Manufacturer[] = [];

  search = '';
  manufacturerId = 'ALL';
  sizeFilter = 'ALL';

  pageSize = 10;
  pageIndex = 0;
  cursorStack: Array<{ createdAt: string | null; id: number | null }> = [{ createdAt: null, id: null }];
  sneakersPage: CursorPage<SneakerCard> | null = null;
  loading = false;

  feedbackMessage = '';
  globalError = '';

  // Form modal state
  showFormModal = false;
  editingSneakerId: number | null = null;
  editingVersion: number | null = null;
  formModel: { name: string; manufacturerId: number | null } = { name: '', manufacturerId: null };
  selectedSizes: SneakerSizeItem[] = [];
  existingImageUrls: string[] = [];
  pendingImages: PendingImage[] = [];
  uploadingImages = false;
  saving = false;
  modalError = '';
  conflictDetected = false;

  // Delete modal state
  sneakerToDelete: SneakerCard | null = null;
  deleting = false;

  constructor(
    private sneakerService: SneakerService,
    private authService: AuthService
  ) {}

  get totalImagesCount(): number {
    return this.existingImageUrls.length + this.pendingImages.length;
  }

  ngOnInit(): void {
    this.sneakerService.getManufacturers().subscribe({
      next: (list) => (this.manufacturers = list),
      error: () => {}
    });
    this.loadSneakers();
  }

  ngOnDestroy(): void {
    this.revokeAllPendingPreviews();
  }

  private revokeAllPendingPreviews(): void {
    for (const p of this.pendingImages) {
      URL.revokeObjectURL(p.previewUrl);
    }
    this.pendingImages = [];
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
      false,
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
        this.globalError = 'Neuspešno učitavanje patika.';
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

  hasSize(sz: number): boolean {
    return this.selectedSizes.some(s => s.size === sz);
  }

  toggleSize(sz: number): void {
    const idx = this.selectedSizes.findIndex(s => s.size === sz);
    if (idx >= 0) {
      this.selectedSizes.splice(idx, 1);
    } else {
      this.selectedSizes.push({ size: sz, quantity: 5 });
      this.selectedSizes.sort((a, b) => a.size - b.size);
    }
  }

  onImagesSelected(event: any): void {
    const files: FileList | undefined = event.target.files;
    if (!files || files.length === 0) return;

    const maxBytes = 5 * 1024 * 1024;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) {
        this.modalError = `Fajl "${file.name}" nije validna slika.`;
        continue;
      }
      if (file.size > maxBytes) {
        this.modalError = `Slika "${file.name}" premašuje 5MB.`;
        continue;
      }
      this.pendingImages.push({
        file,
        previewUrl: URL.createObjectURL(file)
      });
    }
    event.target.value = '';
  }

  removeExistingImage(index: number): void {
    this.existingImageUrls.splice(index, 1);
  }

  removePendingImage(index: number): void {
    const removed = this.pendingImages.splice(index, 1)[0];
    if (removed) {
      URL.revokeObjectURL(removed.previewUrl);
    }
  }

  openCreateModal(): void {
    this.revokeAllPendingPreviews();
    this.editingSneakerId = null;
    this.editingVersion = null;
    this.formModel = {
      name: '',
      manufacturerId: this.manufacturers.length > 0 ? this.manufacturers[0].id : null
    };
    this.selectedSizes = [
      { size: 40, quantity: 10 },
      { size: 41, quantity: 10 },
      { size: 42, quantity: 10 },
      { size: 43, quantity: 10 },
      { size: 44, quantity: 10 }
    ];
    this.existingImageUrls = [];
    this.modalError = '';
    this.conflictDetected = false;
    this.showFormModal = true;
  }

  openEditModal(sneakerId: number): void {
    this.revokeAllPendingPreviews();
    this.modalError = '';
    this.conflictDetected = false;

    this.sneakerService.getSneakerDetails(sneakerId).subscribe({
      next: (detail) => {
        this.editingSneakerId = detail.id;
        this.editingVersion = detail.version;
        this.formModel = {
          name: detail.name,
          manufacturerId: detail.manufacturerId
        };
        this.selectedSizes = detail.sizes.map(s => ({ ...s }));
        this.existingImageUrls = [...detail.imageUrls];
        this.showFormModal = true;
      },
      error: (err) => {
        this.globalError = err.status === 404
          ? 'Patika više ne postoji ili je već obrisana.'
          : 'Greška pri učitavanju detalja patike.';
        this.loadSneakers();
      }
    });
  }

  reloadLatestSneaker(): void {
    if (this.editingSneakerId === null) return;
    this.openEditModal(this.editingSneakerId);
  }

  closeFormModal(): void {
    this.showFormModal = false;
    this.modalError = '';
    this.conflictDetected = false;
    this.revokeAllPendingPreviews();
  }

  saveSneaker(): void {
    if (!this.formModel.manufacturerId || this.selectedSizes.length === 0 || this.totalImagesCount < 2) {
      return;
    }

    this.saving = true;
    this.modalError = '';
    this.conflictDetected = false;

    const uploadObservables = this.pendingImages.map(p =>
      this.authService.getPresignedUrl(p.file.name).pipe(
        switchMap(presigned =>
          this.authService.uploadImageToMinio(presigned.uploadUrl, p.file).pipe(
            map(() => presigned.fileUrl)
          )
        )
      )
    );

    if (uploadObservables.length > 0) {
      this.uploadingImages = true;
    }

    const uploads$ = uploadObservables.length > 0 ? forkJoin(uploadObservables) : of([] as string[]);

    uploads$.pipe(
      switchMap((uploadedUrls) => {
        this.uploadingImages = false;
        const allImageUrls = [...this.existingImageUrls, ...uploadedUrls];
        const basePayload = {
          name: this.formModel.name,
          manufacturerId: this.formModel.manufacturerId!,
          sizes: this.selectedSizes,
          imageUrls: allImageUrls
        };

        if (this.editingSneakerId === null) {
          return this.sneakerService.createSneaker(basePayload);
        }
        return this.sneakerService.updateSneaker(this.editingSneakerId, {
          ...basePayload,
          version: this.editingVersion ?? 0
        });
      })
    ).subscribe({
      next: (saved) => {
        this.uploadingImages = false;
        this.saving = false;
        const wasEdit = this.editingSneakerId !== null;
        this.closeFormModal();
        this.feedbackMessage = wasEdit
          ? `Patika "${saved.name}" je uspešno izmenjena (v${saved.version}).`
          : `Patika "${saved.name}" je uspešno kreirana.`;
        this.globalError = '';
        if (wasEdit) {
          this.loadSneakers();
        } else {
          this.applyFilters();
        }
      },
      error: (err) => {
        this.uploadingImages = false;
        this.saving = false;
        if (err.status === 409) {
          this.conflictDetected = true;
          this.modalError = err.error?.error || 'Patika je u međuvremenu izmenjena. Osvežite podatke pre čuvanja.';
        } else if (err.status === 404) {
          this.closeFormModal();
          this.globalError = err.error?.error || 'Patika više ne postoji.';
          this.loadSneakers();
        } else {
          this.modalError = this.extractError(err, 'Greška pri čuvanju patike.');
        }
      }
    });
  }

  confirmDelete(sneaker: SneakerCard): void {
    this.sneakerToDelete = sneaker;
  }

  cancelDelete(): void {
    this.sneakerToDelete = null;
  }

  executeDelete(): void {
    if (!this.sneakerToDelete) return;
    const target = this.sneakerToDelete;
    this.deleting = true;

    this.sneakerService.deleteSneaker(target.id).subscribe({
      next: () => {
        this.deleting = false;
        this.sneakerToDelete = null;
        this.feedbackMessage = `Patika "${target.name}" je trajno obrisana (povezane slike se brišu asinhrono).`;
        this.globalError = '';
        this.loadSneakers();
      },
      error: (err) => {
        this.deleting = false;
        this.sneakerToDelete = null;
        this.globalError = err.status === 404
          ? (err.error?.error || `Patika "${target.name}" više ne postoji ili je već obrisana.`)
          : this.extractError(err, 'Greška pri brisanju patike.');
        this.loadSneakers();
      }
    });
  }

  private extractError(err: any, fallback: string): string {
    if (err.error && typeof err.error === 'object') {
      if (err.error.error) return err.error.error;
      const firstKey = Object.keys(err.error)[0];
      if (firstKey) return err.error[firstKey];
    }
    return fallback;
  }
}
