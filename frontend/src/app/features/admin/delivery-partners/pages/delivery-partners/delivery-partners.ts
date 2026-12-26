import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminService } from '../../../services/admin.service';
import { DeliveryPartner } from '../../../models/admin-delivery-partner.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  standalone: true,
  imports: [DatePipe, RouterLink],
  templateUrl: './delivery-partners.html',
})
export class DeliveryPartnersComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly toast = inject(ToastService);
  readonly partners = signal<DeliveryPartner[]>([]);
  readonly isLoading = signal(true);
  readonly actionId = signal<number | null>(null);
  readonly selectedStatus = signal('');
  readonly search = signal('');
  readonly message = signal('');
  readonly errorMessage = signal('');

  ngOnInit(): void { this.load(); }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.adminService.getDeliveryPartners(this.selectedStatus(), this.search(), 1, 100).subscribe({
      next: (response) => { this.partners.set(response.data); this.isLoading.set(false); },
      error: (error) => {
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load delivery partners.'));
        this.errorMessage.set(error.error?.message || 'Unable to load delivery partners.');
        this.isLoading.set(false);
      },
    });
  }

  setStatus(status: string): void { this.selectedStatus.set(status); this.load(); }
  onSearch(value: string): void { this.search.set(value); this.load(); }

  approve(partner: DeliveryPartner): void {
    this.actionId.set(partner.delivery_boy_id);
    this.adminService.approveDeliveryPartner(partner.delivery_boy_id).subscribe({
      next: (response) => { this.message.set(response.message); this.actionId.set(null); this.load(); },
      error: (error) => { this.errorMessage.set(error.error?.message || 'Unable to approve.'); this.actionId.set(null); },
    });
  }

  resend(partner: DeliveryPartner): void {
    this.actionId.set(partner.delivery_boy_id);
    this.adminService.resendDeliveryPartnerInvitation(partner.delivery_boy_id).subscribe({
      next: (response) => { this.message.set(response.message); this.actionId.set(null); },
      error: (error) => { this.errorMessage.set(error.error?.message || 'Unable to resend invitation.'); this.actionId.set(null); },
    });
  }

  verified(partner: DeliveryPartner): boolean {
    return partner.email_verified === true || Number(partner.email_verified) === 1;
  }
}
