import { Routes } from '@angular/router';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { AdminUsersComponent } from './components/admin-users/admin-users.component';
import { AdminFactoriesComponent } from './components/admin-factories/admin-factories.component';
import { SneakerCatalogComponent } from './components/sneaker-catalog/sneaker-catalog.component';
import { SneakerDetailComponent } from './components/sneaker-detail/sneaker-detail.component';
import { AdminSneakersComponent } from './components/admin-sneakers/admin-sneakers.component';
import { adminGuard } from './guards/admin.guard';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'sneakers', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'sneakers', component: SneakerCatalogComponent, canActivate: [authGuard] },
  { path: 'sneakers/:id', component: SneakerDetailComponent, canActivate: [authGuard] },
  { path: 'admin/users', component: AdminUsersComponent, canActivate: [adminGuard] },
  { path: 'admin/factories', component: AdminFactoriesComponent, canActivate: [adminGuard] },
  { path: 'admin/sneakers', component: AdminSneakersComponent, canActivate: [adminGuard] },
  { path: '**', redirectTo: 'sneakers' }
];
