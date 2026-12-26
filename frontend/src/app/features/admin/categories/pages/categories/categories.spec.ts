import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { API_CONFIG } from '../../../../../core/config/api.config';
import { Category, CategoryListResponse } from '../../models/category.model';
import { CategoriesComponent } from './categories';

describe('CategoriesComponent deleteCategory', () => {
  let fixture: ComponentFixture<CategoriesComponent>;
  let component: CategoriesComponent;
  let httpTestingController: HttpTestingController;

  const category: Category = {
    id: 7,
    category_name: 'Produce',
    slug: 'produce',
    description: null,
    image: null,
    status: 'active',
    created_at: null,
    updated_at: null,
  };

  const categoryList = (categories: Category[]): CategoryListResponse => ({
    success: true,
    count: categories.length,
    categories,
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoriesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    httpTestingController = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CategoriesComponent);
    component = fixture.componentInstance;
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.detectChanges();

    httpTestingController.expectOne(
      `${API_CONFIG.baseUrl}/admin/categories`,
    ).flush(categoryList([category]));
    await fixture.whenStable();
  });

  afterEach(() => {
    httpTestingController.verify();
    vi.restoreAllMocks();
  });

  it('shows the HTTP 409 message, resets the button, and keeps the list unchanged', async () => {
    const backendMessage =
      'Cannot delete this category because it has products associated with it. Move or remove the products first.';

    component.deleteCategory(category);
    expect(component.deletingId).toBe(category.id);

    const deleteRequest = httpTestingController.expectOne({
      method: 'DELETE',
      url: `${API_CONFIG.baseUrl}/admin/categories/${category.id}`,
    });
    expect(deleteRequest.request.method).toBe('DELETE');

    const nativeElement = fixture.nativeElement as HTMLElement;
    component.deleteCategory(category);
    expect(window.confirm).toHaveBeenCalledTimes(1);

    deleteRequest.flush(
      { success: false, message: backendMessage },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();

    expect(component.deletingId).toBeNull();
    expect(component.errorMessage).toBe(backendMessage);
    expect(component.categories).toEqual([category]);
    const deleteButton = Array.from(
      nativeElement.querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => button.textContent?.trim() === 'Delete');
    expect(deleteButton).toBeDefined();
    expect(deleteButton?.disabled).toBe(false);
    expect(nativeElement.querySelector('[role="alert"]')?.textContent)
      .toContain(backendMessage);
    httpTestingController.expectNone(
      (request) => request.method === 'GET',
    );
  });

  it('resets deleting state and refreshes the list on success', async () => {
    component.deleteCategory(category);
    expect(component.deletingId).toBe(category.id);

    httpTestingController.expectOne({
      method: 'DELETE',
      url: `${API_CONFIG.baseUrl}/admin/categories/${category.id}`,
    }).flush({ success: true, message: 'Category deleted successfully' });

    httpTestingController.expectOne({
      method: 'GET',
      url: `${API_CONFIG.baseUrl}/admin/categories`,
    }).flush(categoryList([]));
    await fixture.whenStable();

    expect(component.deletingId).toBeNull();
    expect(component.successMessage).toBe('Category deleted successfully');
    expect(component.categories).toEqual([]);
  });

  it('shows other backend delete messages and clears them when retrying', async () => {
    component.deleteCategory(category);
    httpTestingController.expectOne({
      method: 'DELETE',
      url: `${API_CONFIG.baseUrl}/admin/categories/${category.id}`,
    }).flush(
      { success: false, message: 'Category is protected.' },
      { status: 403, statusText: 'Forbidden' },
    );
    await fixture.whenStable();

    expect(component.errorMessage).toBe('Category is protected.');

    component.deleteCategory(category);
    expect(component.errorMessage).toBe('');
    httpTestingController.expectOne({
      method: 'DELETE',
      url: `${API_CONFIG.baseUrl}/admin/categories/${category.id}`,
    }).flush(
      { success: false, message: 'Category was changed by another Admin.' },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();

    expect(component.errorMessage).toBe('Category was changed by another Admin.');
    expect(component.categories).toEqual([category]);
  });
});
