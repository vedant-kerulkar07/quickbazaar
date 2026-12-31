import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CategorySectionComponent } from
  '../../components/category-section/category-section';
import { ProductShelfComponent } from
  '../../components/product-shelf/product-shelf';
import { ShopDiscoveryComponent } from
  '../../components/shop-discovery/shop-discovery';

@Component({
  selector: 'app-customer-home',
  standalone: true,
  imports: [
    RouterLink,
    CategorySectionComponent,
    ShopDiscoveryComponent,
    ProductShelfComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {}