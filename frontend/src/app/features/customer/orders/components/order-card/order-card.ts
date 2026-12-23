import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CustomerOrderHistoryItem } from '../../models/order.model';
import { CustomerOrderStatusComponent } from '../order-status/order-status';

@Component({
  selector: 'app-customer-order-card',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink, CustomerOrderStatusComponent],
  templateUrl: './order-card.html',
})
export class CustomerOrderCardComponent {
  @Input({ required: true }) order!: CustomerOrderHistoryItem;
}
