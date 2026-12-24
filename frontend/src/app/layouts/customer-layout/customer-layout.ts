import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { CustomerHeaderComponent } from
  '../../features/customer/home/components/customer-header/customer-header';

@Component({
  selector: 'app-customer-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    CustomerHeaderComponent,
  ],
  templateUrl: './customer-layout.html',
  styleUrl: './customer-layout.css',
})
export class CustomerLayoutComponent {
  readonly currentYear = new Date().getFullYear();
}