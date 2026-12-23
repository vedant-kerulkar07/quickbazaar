import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CategoryDrawerComponent } from
  '../category-drawer/category-drawer';

@Component({
  selector: 'app-customer-header',
  standalone: true,
  imports: [
    RouterLink,
    CategoryDrawerComponent,
  ],
  templateUrl: './customer-header.html',
  styleUrl: './customer-header.css',
})
export class CustomerHeaderComponent {}