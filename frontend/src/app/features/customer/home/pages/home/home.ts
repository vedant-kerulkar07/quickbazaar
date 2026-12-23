import { Component } from '@angular/core';

import { CategorySectionComponent } from
  '../../components/category-section/category-section';

@Component({
  selector: 'app-customer-home',
  standalone: true,
  imports: [
    CategorySectionComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {}