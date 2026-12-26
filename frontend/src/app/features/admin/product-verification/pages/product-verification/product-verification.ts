import { DatePipe, JsonPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { getApiAssetUrl } from '../../../../../core/config/api.config';
import {
  AdminProductSnapshot,
  AdminProductVerificationDetails,
  AdminProductVerificationHistoryEntry,
  AdminProductVerificationListItem,
  AdminProductVerificationQueue,
  AdminProductVerificationStatus,
} from '../../../models/admin-product-verification.model';
import { AdminService } from '../../../services/admin.service';
import { ToastService } from '../../../../../core/services/toast.service';

type VerificationAction = 'approve' | 'reject' | 'correction' | 'retry';

interface DecisionDialog {
  action: VerificationAction;
  title: string;
  description: string;
  fieldLabel: string;
  required: boolean;
}

@Component({
  selector: 'app-admin-product-verification',
  standalone: true,
  imports: [DatePipe, JsonPipe],
  templateUrl: './product-verification.html',
})
export class AdminProductVerificationComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private queueRequestId = 0;
  private detailsRequestId = 0;

  readonly queues: Array<{ id: AdminProductVerificationQueue; label: string }> = [
    { id: 'review', label: 'Review queue' },
    { id: 'failed', label: 'AI failed' },
    { id: 'history', label: 'Decision history' },
  ];
  readonly historyStatuses: AdminProductVerificationStatus[] = [
    'AUTO_APPROVED',
    'ADMIN_APPROVED',
    'ADMIN_REJECTED',
    'CORRECTION_REQUESTED',
  ];
  readonly activeQueue = signal<AdminProductVerificationQueue>('review');
  readonly statusFilter = signal<AdminProductVerificationStatus | ''>('');
  readonly searchText = signal('');
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly records = signal<AdminProductVerificationListItem[]>([]);
  readonly pagination = signal({
    total: 0,
    page: 1,
    limit: this.pageSize,
    totalPages: 0,
  });
  readonly selected = signal<AdminProductVerificationDetails | null>(null);
  readonly loading = signal(false);
  readonly detailsLoading = signal(false);
  readonly actionLoading = signal(false);
  readonly errorMessage = signal('');
  readonly detailsError = signal('');
  readonly successMessage = signal('');
  readonly decisionDialog = signal<DecisionDialog | null>(null);
  readonly decisionText = signal('');
  readonly decisionError = signal('');

  ngOnInit(): void {
    this.loadQueue();
  }

  loadQueue(): void {
    const requestId = ++this.queueRequestId;
    this.loading.set(true);
    this.errorMessage.set('');
    this.adminService.getProductVerifications({
      queue: this.activeQueue(),
      status: this.statusFilter(),
      search: this.searchText().trim(),
      page: this.page(),
      limit: this.pageSize,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        if (requestId !== this.queueRequestId) return;
        this.records.set(response.data);
        this.pagination.set(response.pagination);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (requestId !== this.queueRequestId) return;
        this.errorMessage.set(this.readError(error, 'Unable to load product verifications.'));
        this.toast.error(this.toast.fromHttpError(error, 'Unable to load product verifications.'));
        this.records.set([]);
        this.pagination.set({
          total: 0,
          page: this.page(),
          limit: this.pageSize,
          totalPages: 0,
        });
        this.loading.set(false);
      },
    });
  }

  selectQueue(queue: AdminProductVerificationQueue): void {
    if (this.activeQueue() === queue) return;
    this.activeQueue.set(queue);
    this.statusFilter.set('');
    this.page.set(1);
    this.selected.set(null);
    this.detailsRequestId += 1;
    this.detailsLoading.set(false);
    this.detailsError.set('');
    this.successMessage.set('');
    this.loadQueue();
  }

  updateSearch(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value);
    this.page.set(1);
    this.loadQueue();
  }

  updateStatus(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement)
      .value as AdminProductVerificationStatus | '');
    this.page.set(1);
    this.loadQueue();
  }

  updateDecisionText(event: Event): void {
    this.decisionText.set((event.target as HTMLTextAreaElement).value);
  }

  selectProduct(record: AdminProductVerificationListItem): void {
    this.selected.set(null);
    this.loadSelectedDetails(record.product_id);
  }

  previousPage(): void {
    if (this.page() <= 1) return;
    this.page.update((current) => current - 1);
    this.loadQueue();
  }

  nextPage(): void {
    if (this.page() >= this.pagination().totalPages) return;
    this.page.update((current) => current + 1);
    this.loadQueue();
  }

  openDecision(action: VerificationAction): void {
    if (this.actionLoading() || !this.selected() || !this.isCurrentRevision()) return;
    const config: Record<VerificationAction, DecisionDialog> = {
      approve: {
        action,
        title: 'Approve product',
        description: 'This will make the current product revision eligible for customers.',
        fieldLabel: 'Optional Admin note',
        required: false,
      },
      reject: {
        action,
        title: 'Reject product',
        description: 'The product will remain hidden. Provide a reason for the Shop Owner and audit history.',
        fieldLabel: 'Rejection reason',
        required: true,
      },
      correction: {
        action,
        title: 'Request corrections',
        description: 'The product will remain hidden until the Shop Owner submits a corrected revision.',
        fieldLabel: 'Correction instructions',
        required: true,
      },
      retry: {
        action,
        title: 'Retry AI verification',
        description: 'Queue a new verification attempt for this unchanged product revision.',
        fieldLabel: 'Optional retry note',
        required: false,
      },
    };
    if (action === 'retry' && this.selected()?.verification_status !== 'AI_FAILED') return;
    if (action !== 'retry' && this.selected()?.verification_status !== 'NEEDS_ADMIN_REVIEW') return;

    this.decisionText.set('');
    this.decisionError.set('');
    this.decisionDialog.set(config[action]);
  }

  cancelDecision(): void {
    if (this.actionLoading()) return;
    this.decisionDialog.set(null);
    this.decisionText.set('');
    this.decisionError.set('');
  }

  confirmDecision(): void {
    const detail = this.selected();
    const dialog = this.decisionDialog();
    if (!detail || !dialog || this.actionLoading()) return;
    const note = this.decisionText().trim();
    if (dialog.required && !note) {
      this.decisionError.set(`${dialog.fieldLabel} is required.`);
      return;
    }

    this.actionLoading.set(true);
    this.decisionError.set('');
    this.successMessage.set('');
    const request = this.getActionRequest(dialog.action, detail.product_id, note || null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.successMessage.set(response.message);
        this.decisionDialog.set(null);
        this.decisionText.set('');
        this.actionLoading.set(false);
        this.loadQueue();
        this.loadSelectedDetails(detail.product_id);
      },
      error: (error: unknown) => {
        this.decisionError.set(this.readError(error, 'Unable to complete the Admin decision.'));
        this.actionLoading.set(false);
      },
    });
  }

  getActionRequest(action: VerificationAction, productId: number, note: string | null) {
    switch (action) {
      case 'approve':
        return this.adminService.approveProductVerification(productId, note);
      case 'reject':
        return this.adminService.rejectProductVerification(productId, note ?? '');
      case 'correction':
        return this.adminService.requestProductCorrection(productId, note ?? '');
      case 'retry':
        return this.adminService.retryProductVerification(productId, note);
    }
  }

  isCurrentRevision(): boolean {
    return Boolean(this.selected() && this.selected()?.is_current_revision);
  }

  originalSnapshot(): AdminProductSnapshot | null {
    const detail = this.selected();
    if (!detail) return null;
    const revision = detail.history.find((entry) =>
      entry.revision_number === detail.revision_number &&
      entry.revision_hash === detail.revision_hash &&
      entry.original_snapshot_json
    );
    return revision?.original_snapshot_json ?? {
      product_name: detail.product_name,
      slug: detail.product_slug,
      description: detail.description,
      category_id: detail.category_id,
      price: detail.price,
      discount_price: detail.discount_price,
      unit: detail.unit,
      product_image: detail.product_image,
    };
  }

  imageUrl(path: string | null | undefined): string {
    return getApiAssetUrl(path ?? null);
  }

  scoreLabel(score: number | null): string {
    return score === null ? 'Not available' : `${Math.round(Number(score) * 100)} / 100`;
  }

  statusLabel(status: string): string {
    return status.replaceAll('_', ' ').toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .replace(/\bAi\b/g, 'AI');
  }

  statusClass(status: string): string {
    switch (status) {
      case 'AUTO_APPROVED':
      case 'ADMIN_APPROVED':
        return 'bg-emerald-50 text-emerald-800';
      case 'AI_FAILED':
      case 'ADMIN_REJECTED':
        return 'bg-rose-50 text-rose-800';
      case 'CORRECTION_REQUESTED':
        return 'bg-amber-50 text-amber-800';
      case 'NEEDS_ADMIN_REVIEW':
        return 'bg-violet-50 text-violet-800';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  resultReasons(): string[] {
    const result = this.selected()?.ai_result_json;
    return result?.reasons ?? this.selected()?.reasons_json ?? [];
  }

  resultWarnings(): string[] {
    const result = this.selected()?.ai_result_json;
    return result?.warnings ?? this.selected()?.warnings_json ?? [];
  }

  mandatoryChecks(): Array<{ name: string; passed: boolean }> {
    const checks = this.selected()?.ai_result_json?.mandatory_checks;
    return checks
      ? Object.entries(checks).map(([name, passed]) => ({ name, passed }))
      : [];
  }

  trackHistory(_index: number, entry: AdminProductVerificationHistoryEntry): number {
    return entry.id;
  }

  private loadSelectedDetails(productId: number): void {
    const requestId = ++this.detailsRequestId;
    this.detailsLoading.set(true);
    this.detailsError.set('');
    this.adminService.getProductVerificationById(productId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (requestId !== this.detailsRequestId) return;
          this.selected.set(response.data);
          this.detailsLoading.set(false);
        },
        error: (error: unknown) => {
          if (requestId !== this.detailsRequestId) return;
          this.detailsError.set(this.readError(error, 'Unable to refresh verification details.'));
          this.toast.error(this.toast.fromHttpError(error, 'Unable to refresh verification details.'));
          this.detailsLoading.set(false);
        },
      });
  }

  private readError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      return typeof message === 'string' ? message : fallback;
    }
    return fallback;
  }
}
