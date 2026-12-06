import { Routes } from '@angular/router';
import { AppComponent } from './app.component';
import { FlowersComponent } from './flowers.component';

export const routes: Routes = [
  { path: '', component: AppComponent },
  { path: 'flowers', component: FlowersComponent },
];
