import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Factory, FactoryService } from '../../services/factory.service';
import { CursorPage } from '../../services/user.service';

@Component({
  selector: 'app-admin-factories',
  imports: [CommonModule, FormsModule],
  template: `
    <div class="admin-container">
      <div class="page-header">
        <div>
          <h1 class="page-title">Upravljanje fabrikama</h1>
          <p class="page-subtitle">
            Kreiranje, izmena (optimistic locking), fizičko brisanje i serverska pretraga fabrika
          </p>
        </div>
        <button (click)="openCreateModal()" class="btn-primary">+ Nova fabrika</button>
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

      <!-- Filter Controls (Server-side dynamic filtering across 3 parameters) -->
      <div class="filter-card">
        <div class="filter-grid">
          <div class="filter-item">
            <label>Tekstualna pretraga (Ime ili adresa)</label>
            <input
              type="text"
              [(ngModel)]="search"
              (keyup.enter)="applyFilters()"
              placeholder="Unesite naziv ili adresu fabrike..."
              class="form-control"
            />
          </div>

          <div class="filter-item">
            <label>Država</label>
            <select [(ngModel)]="country" (change)="onCountryFilterChange()" class="form-control">
              <option value="ALL">Sve države</option>
              @for (c of countries; track c) {
                <option [value]="c">{{ c }}</option>
              }
            </select>
          </div>

          <div class="filter-item">
            <label>Grad</label>
            <select [(ngModel)]="city" (change)="applyFilters()" class="form-control">
              <option value="ALL">Svi gradovi</option>
              @for (ct of cities; track ct) {
                <option [value]="ct">{{ ct }}</option>
              }
            </select>
          </div>

          <div class="filter-actions">
            <button (click)="applyFilters()" class="btn-primary">Filtriraj</button>
            <button (click)="resetFilters()" class="btn-secondary">Resetuj</button>
          </div>
        </div>
      </div>

      <!-- Factories Table -->
      <div class="table-card">
        @if (loading) {
          <div class="table-loading">Učitavanje fabrika...</div>
        } @else if (factoriesPage && factoriesPage.content.length > 0) {
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Fabrika</th>
                  <th>Adresa</th>
                  <th>Država</th>
                  <th>Grad</th>
                  <th>Kreirana</th>
                  <th class="actions-col">Akcije</th>
                </tr>
              </thead>
              <tbody>
                @for (factory of factoriesPage.content; track factory.id) {
                  <tr>
                    <td>
                      <div class="factory-name">{{ factory.name }}</div>
                      <div class="factory-meta">ID: #{{ factory.id }} • v{{ factory.version }}</div>
                    </td>
                    <td>{{ factory.address }}</td>
                    <td>
                      <span class="badge badge-country">{{ factory.country }}</span>
                    </td>
                    <td>{{ factory.city }}</td>
                    <td class="date-cell">{{ factory.createdAt | date:'dd.MM.yyyy HH:mm' }}</td>
                    <td class="actions-cell">
                      <button (click)="openEditModal(factory)" class="btn-edit">Izmeni</button>
                      <button (click)="confirmDelete(factory)" class="btn-delete">Obriši</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Keyset (Cursor) Pagination -->
          <div class="pagination-bar">
            <div class="pagination-info">
              Prikazano <strong>{{ factoriesPage.content.length }}</strong> fabrika
              (Stranica <strong>{{ pageIndex + 1 }}</strong>)
              @if (factoriesPage.estimatedTotal !== null) {
                <span> • ~{{ factoriesPage.estimatedTotal | number }} ukupno u bazi</span>
              }
            </div>

            <div class="pagination-buttons">
              <button
                (click)="previousPage()"
                [disabled]="pageIndex === 0 || loading"
                class="btn-page"
              >
                Prethodna
              </button>
              <span class="page-number">{{ pageIndex + 1 }}</span>
              <button
                (click)="nextPage()"
                [disabled]="!factoriesPage.hasNext || loading"
                class="btn-page"
              >
                Sledeća
              </button>
            </div>
          </div>
        } @else {
          <div class="table-empty">
            Nema fabrika koje odgovaraju izabranim kriterijumima pretrage.
          </div>
        }
      </div>

      <!-- Create / Edit Modal -->
      @if (showFormModal) {
        <div class="modal-backdrop" (click)="closeFormModal()">
          <div class="modal-card" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2>{{ editingFactoryId !== null ? 'Izmena fabrike #' + editingFactoryId : 'Nova fabrika' }}</h2>
              <button (click)="closeFormModal()" class="modal-close">×</button>
            </div>

            @if (modalError) {
              <div class="alert-error modal-alert">
                <div>
                  {{ modalError }}
                  @if (conflictDetected && editingFactoryId !== null) {
                    <div class="conflict-action">
                      <button type="button" (click)="reloadLatestFactory()" class="btn-warning">
                        ↻ Učitaj najnovije podatke
                      </button>
                    </div>
                  }
                </div>
              </div>
            }

            <form (ngSubmit)="saveFactory()" #factoryForm="ngForm">
              <div class="form-group">
                <label for="fName">Ime fabrike *</label>
                <input
                  type="text"
                  id="fName"
                  name="name"
                  [(ngModel)]="formModel.name"
                  required
                  maxlength="255"
                  class="form-control"
                  placeholder="npr. OnlyKicks Plant Belgrade"
                />
              </div>

              <div class="form-group">
                <label for="fAddress">Adresa *</label>
                <input
                  type="text"
                  id="fAddress"
                  name="address"
                  [(ngModel)]="formModel.address"
                  required
                  maxlength="255"
                  class="form-control"
                  placeholder="npr. Industrijska zona bb"
                />
              </div>

              <div class="form-row">
                <div class="form-group half">
                  <label for="fCountry">Država *</label>
                  <input
                    type="text"
                    id="fCountry"
                    name="country"
                    [(ngModel)]="formModel.country"
                    required
                    maxlength="255"
                    class="form-control"
                    placeholder="npr. Serbia"
                  />
                </div>

                <div class="form-group half">
                  <label for="fCity">Grad *</label>
                  <input
                    type="text"
                    id="fCity"
                    name="city"
                    [(ngModel)]="formModel.city"
                    required
                    maxlength="255"
                    class="form-control"
                    placeholder="npr. Novi Sad"
                  />
                </div>
              </div>

              @if (editingFactoryId !== null) {
                <p class="version-hint">
                  Trenutna verzija zapisa: <strong>v{{ editingVersion }}</strong> (optimistic locking zaštita)
                </p>
              }

              <div class="modal-footer">
                <button type="button" (click)="closeFormModal()" class="btn-secondary">Otkaži</button>
                <button
                  type="submit"
                  [disabled]="saving || !factoryForm.form.valid"
                  class="btn-primary"
                >
                  @if (saving) {
                    Čuvanje...
                  } @else {
                    {{ editingFactoryId !== null ? 'Sačuvaj izmene' : 'Kreiraj fabriku' }}
                  }
                </button>
              </div>
            </form>
          </div>
        </div>
      }

      <!-- Delete Confirmation Modal -->
      @if (factoryToDelete) {
        <div class="modal-backdrop" (click)="cancelDelete()">
          <div class="modal-card modal-sm" (click)="$event.stopPropagation()">
            <div class="modal-header">
              <h2>Potvrda brisanja</h2>
              <button (click)="cancelDelete()" class="modal-close">×</button>
            </div>
            <p class="delete-text">
              Da li ste sigurni da želite trajno (fizički) da obrišete fabriku
              <strong>{{ factoryToDelete.name }}</strong> ({{ factoryToDelete.city }}, {{ factoryToDelete.country }})?
            </p>
            <div class="modal-footer">
              <button type="button" (click)="cancelDelete()" class="btn-secondary">Otkaži</button>
              <button
                type="button"
                (click)="executeDelete()"
                [disabled]="deleting"
                class="btn-danger"
              >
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
      padding: 0 20px;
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
      padding: 0 4px;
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
      grid-template-columns: 2fr 1.2fr 1.2fr auto;
      gap: 16px;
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
      transition: background 0.2s;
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
    .btn-danger:hover:not(:disabled) {
      background: #b91c1c;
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
      padding: 14px 18px;
      font-weight: 600;
      color: #4b5563;
      border-bottom: 1px solid #e5e7eb;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .data-table td {
      padding: 14px 18px;
      border-bottom: 1px solid #f3f4f6;
      color: #374151;
      vertical-align: middle;
    }
    .factory-name {
      font-weight: 600;
      color: #111827;
    }
    .factory-meta {
      font-size: 11px;
      color: #9ca3af;
      margin-top: 2px;
    }
    .badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
    }
    .badge-country {
      background: #eff6ff;
      color: #1d4ed8;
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
    .btn-edit:hover {
      background: #dbeafe;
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
    .btn-delete:hover {
      background: #fee2e2;
    }
    .table-loading, .table-empty {
      padding: 40px;
      text-align: center;
      color: #6b7280;
      font-size: 15px;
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
      padding: 0 4px;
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
      max-width: 520px;
      border-radius: 12px;
      padding: 24px;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15);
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
    .form-group {
      margin-bottom: 15px;
    }
    .form-row {
      display: flex;
      gap: 12px;
    }
    .half {
      flex: 1;
    }
    .version-hint {
      font-size: 12px;
      color: #6b7280;
      margin: 4px 0 12px 0;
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
export class AdminFactoriesComponent implements OnInit {
  search = '';
  country = 'ALL';
  city = 'ALL';
  countries: string[] = [];
  cities: string[] = [];

  pageSize = 10;
  pageIndex = 0;
  cursorStack: Array<{ createdAt: string | null; id: number | null }> = [{ createdAt: null, id: null }];
  factoriesPage: CursorPage<Factory> | null = null;
  loading = false;

  feedbackMessage = '';
  globalError = '';

  // Create / Edit modal state
  showFormModal = false;
  editingFactoryId: number | null = null;
  editingVersion: number | null = null;
  formModel = { name: '', address: '', country: '', city: '' };
  saving = false;
  modalError = '';
  conflictDetected = false;

  // Delete modal state
  factoryToDelete: Factory | null = null;
  deleting = false;

  constructor(private factoryService: FactoryService) {}

  ngOnInit(): void {
    this.loadFilterOptions();
    this.loadFactories();
  }

  loadFilterOptions(): void {
    this.factoryService.getCountries().subscribe({
      next: (list) => (this.countries = list),
      error: () => {}
    });
    this.loadCitiesForCountry();
  }

  loadCitiesForCountry(): void {
    this.factoryService.getCities(this.country).subscribe({
      next: (list) => (this.cities = list),
      error: () => {}
    });
  }

  onCountryFilterChange(): void {
    this.city = 'ALL';
    this.loadCitiesForCountry();
    this.applyFilters();
  }

  loadFactories(): void {
    this.loading = true;
    const currentCursor = this.cursorStack[this.pageIndex] ?? { createdAt: null, id: null };

    this.factoryService.searchFactories(
      this.search,
      this.country,
      this.city,
      currentCursor.createdAt,
      currentCursor.id,
      this.pageSize
    ).subscribe({
      next: (page) => {
        this.factoriesPage = page;
        this.loading = false;
      },
      error: (err) => {
        console.error('Greška pri dobavljanju fabrika:', err);
        this.globalError = 'Neuspešno učitavanje fabrika.';
        this.loading = false;
      }
    });
  }

  applyFilters(): void {
    this.pageIndex = 0;
    this.cursorStack = [{ createdAt: null, id: null }];
    this.loadFactories();
  }

  resetFilters(): void {
    this.search = '';
    this.country = 'ALL';
    this.city = 'ALL';
    this.loadCitiesForCountry();
    this.applyFilters();
  }

  nextPage(): void {
    if (!this.factoriesPage?.hasNext || !this.factoriesPage.nextCursorCreatedAt || this.factoriesPage.nextCursorId === null) {
      return;
    }
    this.pageIndex++;
    this.cursorStack[this.pageIndex] = {
      createdAt: this.factoriesPage.nextCursorCreatedAt,
      id: this.factoriesPage.nextCursorId
    };
    this.loadFactories();
  }

  previousPage(): void {
    if (this.pageIndex === 0) {
      return;
    }
    this.pageIndex--;
    this.loadFactories();
  }

  openCreateModal(): void {
    this.editingFactoryId = null;
    this.editingVersion = null;
    this.formModel = { name: '', address: '', country: '', city: '' };
    this.modalError = '';
    this.conflictDetected = false;
    this.showFormModal = true;
  }

  openEditModal(factory: Factory): void {
    this.editingFactoryId = factory.id;
    this.editingVersion = factory.version;
    this.formModel = {
      name: factory.name,
      address: factory.address,
      country: factory.country,
      city: factory.city
    };
    this.modalError = '';
    this.conflictDetected = false;
    this.showFormModal = true;
  }

  closeFormModal(): void {
    this.showFormModal = false;
    this.modalError = '';
    this.conflictDetected = false;
  }

  reloadLatestFactory(): void {
    if (this.editingFactoryId === null) return;
    this.factoryService.getFactoryById(this.editingFactoryId).subscribe({
      next: (latest) => {
        this.editingVersion = latest.version;
        this.formModel = {
          name: latest.name,
          address: latest.address,
          country: latest.country,
          city: latest.city
        };
        this.modalError = '';
        this.conflictDetected = false;
        this.loadFactories();
      },
      error: (err) => {
        if (err.status === 404) {
          this.closeFormModal();
          this.globalError = 'Fabrika je u međuvremenu obrisana od strane drugog administratora.';
          this.loadFactories();
        } else {
          this.modalError = 'Neuspešno učitavanje najnovije verzije fabrike.';
        }
      }
    });
  }

  saveFactory(): void {
    this.saving = true;
    this.modalError = '';
    this.conflictDetected = false;

    if (this.editingFactoryId === null) {
      this.factoryService.createFactory(this.formModel).subscribe({
        next: (created) => {
          this.saving = false;
          this.closeFormModal();
          this.feedbackMessage = `Fabrika "${created.name}" je uspešno kreirana.`;
          this.globalError = '';
          this.loadFilterOptions();
          this.applyFilters();
        },
        error: (err) => {
          this.saving = false;
          this.modalError = this.extractError(err, 'Greška pri kreiranju fabrike.');
        }
      });
    } else {
      this.factoryService.updateFactory(this.editingFactoryId, {
        ...this.formModel,
        version: this.editingVersion ?? 0
      }).subscribe({
        next: (updated) => {
          this.saving = false;
          this.closeFormModal();
          this.feedbackMessage = `Fabrika "${updated.name}" je uspešno izmenjena (v${updated.version}).`;
          this.globalError = '';
          this.loadFilterOptions();
          this.loadFactories();
        },
        error: (err) => {
          this.saving = false;
          if (err.status === 409) {
            this.conflictDetected = true;
            this.modalError = err.error?.error || 'Fabrika je u međuvremenu izmenjena. Osvežite podatke pre čuvanja.';
          } else if (err.status === 404) {
            this.closeFormModal();
            this.globalError = err.error?.error || 'Fabrika više ne postoji.';
            this.loadFactories();
          } else {
            this.modalError = this.extractError(err, 'Greška pri izmeni fabrike.');
          }
        }
      });
    }
  }

  confirmDelete(factory: Factory): void {
    this.factoryToDelete = factory;
  }

  cancelDelete(): void {
    this.factoryToDelete = null;
  }

  executeDelete(): void {
    if (!this.factoryToDelete) return;
    const target = this.factoryToDelete;
    this.deleting = true;

    this.factoryService.deleteFactory(target.id).subscribe({
      next: () => {
        this.deleting = false;
        this.factoryToDelete = null;
        this.feedbackMessage = `Fabrika "${target.name}" je trajno obrisana.`;
        this.globalError = '';
        this.loadFilterOptions();
        this.loadFactories();
      },
      error: (err) => {
        this.deleting = false;
        this.factoryToDelete = null;
        if (err.status === 404) {
          this.globalError = err.error?.error || `Fabrika "${target.name}" više ne postoji ili je već obrisana.`;
        } else {
          this.globalError = this.extractError(err, 'Greška pri brisanju fabrike.');
        }
        this.loadFactories();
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
