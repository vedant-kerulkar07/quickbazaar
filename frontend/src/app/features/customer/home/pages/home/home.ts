import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CategorySectionComponent } from
  '../../components/category-section/category-section';
import { ProductShelfComponent } from
  '../../components/product-shelf/product-shelf';

@Component({
  selector: 'app-customer-home',
  standalone: true,
  imports: [
    RouterLink,
    CategorySectionComponent,
    ProductShelfComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {}