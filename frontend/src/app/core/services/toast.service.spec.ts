import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ToastService);
  });

  it('creates success, error and warning notifications', () => {
    service.success('Saved');
    service.error('Unable to save');
    service.warning('Stock is low');

    expect(service.messages().map((toast) => toast.type)).toEqual([
      'success',
      'error',
      'warning',
    ]);
  });

  it('prevents duplicate identical notifications briefly', () => {
    service.success('Product created');
    service.success('Product created');

    expect(service.messages().length).toBe(1);
  });

  it('dismisses a notification', () => {
    service.info('Processing');
    const id = service.messages()[0].id;

    service.dismiss(id);

    expect(service.messages().length).toBe(0);
  });

  it('prefers meaningful backend messages and sanitizes technical content', () => {
    const meaningful = new HttpErrorResponse({
      status: 409,
      error: {
        success: false,
        message: 'Cannot delete this category because it has products associated with it.',
      },
    });
    expect(service.fromHttpError(meaningful)).toContain('Cannot delete');

    const technical = new HttpErrorResponse({
      status: 500,
      error: { message: 'SQLSTATE[42S02] /var/www/app/src/file.js' },
    });
    expect(service.fromHttpError(technical)).toBe('The server is temporarily unavailable. Please try again.');
  });
});
