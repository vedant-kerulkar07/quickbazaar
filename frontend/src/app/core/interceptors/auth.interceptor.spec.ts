import {
  HttpClient,
  HttpContext,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  API_ERROR_TOAST,
  API_SUPPRESS_SUCCESS_TOAST,
  SUPPRESS_API_TOAST,
  authInterceptor,
} from './auth.interceptor';
import { ToastService } from '../services/toast.service';

describe('authInterceptor toast integration', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let toast: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
  });

  afterEach(() => controller.verify());

  it('does not toast background GET errors unless explicitly opted in', () => {
    http.get('/api/poll').subscribe({ error: () => undefined });
    controller.expectOne('/api/poll').flush(
      { message: 'Temporary failure' },
      { status: 500, statusText: 'Server Error' },
    );
    expect(toast.messages()).toHaveLength(0);

    http.get('/api/poll-result').subscribe();
    controller.expectOne('/api/poll-result').flush({
      success: false,
      message: 'Polling result unavailable.',
    });
    expect(toast.messages()).toHaveLength(0);

    http.get('/api/foreground', {
      context: new HttpContext().set(API_ERROR_TOAST, true),
    }).subscribe({ error: () => undefined });
    controller.expectOne('/api/foreground').flush(
      { message: 'Unable to load details.' },
      { status: 500, statusText: 'Server Error' },
    );
    expect(toast.messages().map((item) => item.message)).toEqual(['Unable to load details.']);

    http.post('/api/network', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/network').error(new ProgressEvent('error'));
    expect(toast.messages().map((item) => item.message)).toEqual([
      'Unable to load details.',
      'Network connection error. Check your internet connection.',
    ]);
  });

  it('uses backend mutation messages and suppresses substep or polling notifications', () => {
    http.post('/api/products', {}).subscribe();
    controller.expectOne('/api/products').flush({
      success: true,
      message: 'Product created.',
    });
    expect(toast.messages().map((item) => item.message)).toContain('Product created.');

    http.post('/api/upload', {}, {
      context: new HttpContext().set(API_SUPPRESS_SUCCESS_TOAST, true),
    }).subscribe();
    controller.expectOne('/api/upload').flush({
      success: true,
      message: 'Upload complete.',
    });
    expect(toast.messages().map((item) => item.message)).not.toContain('Upload complete.');

    http.put('/api/location', {}, {
      context: new HttpContext().set(SUPPRESS_API_TOAST, true),
    }).subscribe({ error: () => undefined });
    controller.expectOne('/api/location').flush(
      { message: 'Network error' },
      { status: 500, statusText: 'Server Error' },
    );
    expect(toast.messages()).toHaveLength(1);
  });

  it('keeps invalid login credentials distinct from an expired authenticated session', () => {
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/auth/login').flush(
      { success: false, message: 'Invalid email or password.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    expect(toast.messages().map((item) => item.message)).toEqual([
      'Invalid email or password.',
    ]);

    http.patch('/api/owner/products/1', {}).subscribe({ error: () => undefined });
    controller.expectOne('/api/owner/products/1').flush(
      { message: 'Unauthorized' },
      { status: 401, statusText: 'Unauthorized' },
    );
    expect(toast.messages().map((item) => item.message)).toEqual([
      'Invalid email or password.',
      'Your session has expired. Please log in again.',
    ]);
  });
});
