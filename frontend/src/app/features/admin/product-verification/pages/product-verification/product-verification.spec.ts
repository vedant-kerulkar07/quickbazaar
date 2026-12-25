import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';

import {
  AdminProductVerificationActionResponse,
  AdminProductVerificationDetails,
  AdminProductVerificationListItem,
  AdminProductVerificationListResponse,
} from '../../../models/admin-product-verification.model';
import { AdminService } from '../../../services/admin.service';
import { AdminProductVerificationComponent } from './product-verification';

describe('AdminProductVerificationComponent', () => {
  let fixture: ComponentFixture<AdminProductVerificationComponent>;
  let component: AdminProductVerificationComponent;
  let adminService: {
    getProductVerifications: ReturnType<typeof vi.fn>;
    getProductVerificationById: ReturnType<typeof vi.fn>;
    approveProductVerification: ReturnType<typeof vi.fn>;
    rejectProductVerification: ReturnType<typeof vi.fn>;
    requestProductCorrection: ReturnType<typeof vi.fn>;
    retryProductVerification: ReturnType<typeof vi.fn>;
  };

  const record: AdminProductVerificationListItem = {
    product_id: 21,
    product_name: 'Basmati Rice',
    product_image: '/uploads/rice.jpg',
    category_id: 3,
    category_name: 'Pantry',
    price: 120,
    discount_price: null,
    unit: 'kg',
    stock_quantity: 5,
    product_status: 'active',
    product_revision_number: 4,
    shop_id: 8,
    shop_name: 'Local Market',
    shop_slug: 'local-market',
    shop_owner_id: 7,
    shop_owner_name: 'Shop Owner',
    shop_owner_email: 'owner@example.test',
    verification_id: 34,
    verification_status: 'NEEDS_ADMIN_REVIEW',
    revision_number: 4,
    ai_score: 0.92,
    model_name: 'vision-model',
    reasons_json: ['Image uncertain.'],
    warnings_json: [],
    suggestions_json: null,
    admin_decision: null,
    updated_at: '2026-01-01T00:00:00.000Z',
    is_current_revision: true,
  };

  const details: AdminProductVerificationDetails = {
    ...record,
    product_slug: 'basmati-rice',
    description: 'Premium rice.',
    revision_hash: 'a'.repeat(64),
    product_revision_hash: 'a'.repeat(64),
    product_created_at: '2026-01-01T00:00:00.000Z',
    product_updated_at: '2026-01-01T00:00:00.000Z',
    shop_owner_phone: null,
    attempt_count: 1,
    mandatory_checks_passed: false,
    ai_result_json: {
      overall_score: 0.92,
      mandatory_checks: { name: true, image: false },
      name_suggestion: 'Basmati rice',
      description_suggestion: 'Premium rice.',
      suggested_category_id: 3,
      category_match: true,
      image_assessment: {
        relevant: true,
        clear: false,
        uncertain: true,
        details: 'The label is unclear.',
      },
      quantity_assessment: {
        consistent: true,
        uncertain: false,
        details: 'The quantity looks consistent.',
      },
      reasons: ['Image uncertain.'],
      warnings: ['Check label clarity.'],
      uncertainties: ['Unable to read the package label.'],
      recommendation: 'NEEDS_REVIEW',
    },
    admin_id: null,
    admin_note: null,
    decided_at: null,
    last_error_code: null,
    submitted_at: '2026-01-01T00:00:00.000Z',
    verification_updated_at: '2026-01-01T00:00:00.000Z',
    history: [{
      id: 1,
      revision_number: 4,
      revision_hash: 'a'.repeat(64),
      event_type: 'SUBMITTED',
      event_status: 'PENDING_AI',
      attempt_number: null,
      ai_score: null,
      model_name: null,
      original_snapshot_json: {
        product_name: 'Basmati Rice',
        description: 'Premium rice.',
        product_image: '/uploads/rice.jpg',
        category_id: 3,
        price: '120.00',
        unit: 'kg',
      },
      ai_result_json: null,
      reasons_json: null,
      warnings_json: null,
      suggestions_json: null,
      admin_id: null,
      admin_decision: null,
      admin_note: null,
      error_code: null,
      created_at: '2026-01-01T00:00:00.000Z',
      decided_at: null,
    }],
  };

  const queueResponse = (
    data: AdminProductVerificationListItem[] = [record]
  ): AdminProductVerificationListResponse => ({
    success: true,
    message: 'Loaded',
    data,
    pagination: { total: data.length, page: 1, limit: 20, totalPages: data.length ? 1 : 0 },
    queue: 'review',
  });

  const actionResponse: AdminProductVerificationActionResponse = {
    success: true,
    message: 'Decision saved.',
    data: {
      product_id: 21,
      verification_status: 'ADMIN_APPROVED',
      admin_decision: 'ADMIN_APPROVED',
    },
  };

  beforeEach(async () => {
    adminService = {
      getProductVerifications: vi.fn().mockReturnValue(of(queueResponse())),
      getProductVerificationById: vi.fn().mockReturnValue(of({
        success: true,
        message: 'Details',
        data: details,
      })),
      approveProductVerification: vi.fn().mockReturnValue(of(actionResponse)),
      rejectProductVerification: vi.fn().mockReturnValue(of(actionResponse)),
      requestProductCorrection: vi.fn().mockReturnValue(of(actionResponse)),
      retryProductVerification: vi.fn().mockReturnValue(of({
        ...actionResponse,
        data: { product_id: 21, verification_status: 'PENDING_AI', job_status: 'pending' },
      })),
    };

    await TestBed.configureTestingModule({
      imports: [AdminProductVerificationComponent],
      providers: [{ provide: AdminService, useValue: adminService }],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminProductVerificationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads the review queue and renders product details in the list', () => {
    expect(adminService.getProductVerifications).toHaveBeenCalledWith({
      queue: 'review',
      status: '',
      search: '',
      page: 1,
      limit: 20,
    });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Basmati Rice');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Awaiting Admin review');
  });

  it('loads the AI_FAILED queue and filters decision history by status', () => {
    adminService.getProductVerifications.mockReturnValue(of(queueResponse([{
      ...record,
      verification_status: 'AI_FAILED',
    }])));
    component.selectQueue('failed');
    expect(adminService.getProductVerifications).toHaveBeenLastCalledWith({
      queue: 'failed',
      status: '',
      search: '',
      page: 1,
      limit: 20,
    });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('AI Failed');
    component.selectQueue('history');
    component.statusFilter.set('ADMIN_REJECTED');
    component.loadQueue();
    expect(adminService.getProductVerifications).toHaveBeenLastCalledWith({
      queue: 'history',
      status: 'ADMIN_REJECTED',
      search: '',
      page: 1,
      limit: 20,
    });
  });

  it('loads product details, AI assessment, suggestions, and history', async () => {
    component.selectProduct(record);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(adminService.getProductVerificationById).toHaveBeenCalledWith(21);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('The label is unclear.');
    expect(text).toContain('Basmati rice');
    expect(text).toContain('Complete verification history');
    expect(text).toContain('Shop Owner');
  });

  it('submits an approval with the optional Admin note and refreshes the selected detail', async () => {
    component.selectProduct(record);
    component.openDecision('approve');
    component.decisionText.set('Reviewed the image.');
    component.confirmDecision();
    await fixture.whenStable();

    expect(adminService.approveProductVerification).toHaveBeenCalledWith(21, 'Reviewed the image.');
    expect(adminService.getProductVerificationById).toHaveBeenCalledTimes(2);
    expect(component.successMessage()).toBe('Decision saved.');
    expect(component.decisionDialog()).toBeNull();
  });

  it('requires a rejection reason and prevents the decision when blank', () => {
    component.selectProduct(record);
    component.openDecision('reject');
    component.confirmDecision();

    expect(component.decisionError()).toBe('Rejection reason is required.');
    expect(adminService.rejectProductVerification).not.toHaveBeenCalled();
  });

  it('requires correction instructions and submits them when present', async () => {
    component.selectProduct(record);
    component.openDecision('correction');
    component.decisionText.set('Add a clear unit size.');
    component.confirmDecision();
    await fixture.whenStable();

    expect(adminService.requestProductCorrection).toHaveBeenCalledWith(21, 'Add a clear unit size.');
  });

  it('offers retry only for AI_FAILED and submits through the backend service', async () => {
    const failedDetails = { ...details, verification_status: 'AI_FAILED' as const };
    adminService.getProductVerificationById.mockReturnValue(of({
      success: true,
      message: 'Failed detail',
      data: failedDetails,
    }));
    component.selectProduct(record);
    component.openDecision('retry');
    component.confirmDecision();
    await fixture.whenStable();

    expect(adminService.retryProductVerification).toHaveBeenCalledWith(21, null);
    expect(component.successMessage()).toBe('Decision saved.');
  });

  it('prevents duplicate action submissions while a request is pending', () => {
    const pending = new Subject<AdminProductVerificationActionResponse>();
    adminService.approveProductVerification.mockReturnValue(pending);
    component.selectProduct(record);
    component.openDecision('approve');
    component.confirmDecision();
    component.confirmDecision();

    expect(adminService.approveProductVerification).toHaveBeenCalledTimes(1);
    expect(component.actionLoading()).toBe(true);
    pending.next(actionResponse);
    pending.complete();
  });

  it('shows loading, empty, and error states', async () => {
    const pending = new Subject<AdminProductVerificationListResponse>();
    adminService.getProductVerifications.mockReturnValue(pending);
    component.loadQueue();
    expect(component.loading()).toBe(true);
    pending.next(queueResponse([]));
    pending.complete();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No products in this queue');

    adminService.getProductVerifications.mockReturnValue(
      throwError(() => new HttpErrorResponse({
        status: 503,
        error: { message: 'Queue unavailable.' },
      }))
    );
    component.loadQueue();
    fixture.detectChanges();
    expect(component.errorMessage()).toBe('Queue unavailable.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Could not load this queue');
  });
});
