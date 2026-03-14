import {Routes} from '@angular/router';
import { DashboardComponent } from './dashboard';
import { LoginComponent } from './login';
import { WarRoomComponent } from './war-room';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'war-room', component: WarRoomComponent },
  { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
  { path: '**', redirectTo: '/dashboard' }
];
