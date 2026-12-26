import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';

import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { CommonModule } from '@angular/common';

import {
  debounceTime,
  distinctUntilChanged,
  finalize,
} from 'rxjs';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { HttpErrorResponse } from '@angular/common/http';

import {
  Category,
  CategoryStatus,
} from '../../models/category.model';

import { CategoryService } from '../../services/category.service';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
  ],
  templateUrl: './categories.html',
  styleUrl: './categories.css',
})
export class CategoriesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly changeDetectorRef = inject(ChangeDetectorRef);
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  categories: Category[] = [];

  loading = false;
  submitting = false;
  updatingStatusId: number | null = null;
  deletingId: number | null = null;

  errorMessage = '';
  successMessage = '';

  searchTerm = '';
  selectedStatus: CategoryStatus | '' = '';

  isModalOpen = false;
  isEditMode = false;

  selectedCategory: Category | null = null;

  readonly categoryForm = this.fb.group({
    category_name: [
      '',
      [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(100),
      ],
    ],
    description: [
      '',
      [
        Validators.maxLength(1000),
      ],
    ],
  });

  ngOnInit(): void {
    this.loadCategories();
  }

  // ======================================
  // LOAD CATEGORIES
  // ======================================

  loadCategories(): void {
    this.loading = true;
    this.errorMessage = '';

    this.categoryService.getCategories({
      search: this.searchTerm,
      status: this.selectedStatus,
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.categories = response.categories ?? [];
          this.loading = false;
          this.changeDetectorRef.markForCheck();
        },
        error: (error: HttpErrorResponse) => {
          this.categories = [];
          this.loading = false;
          this.errorMessage = this.getErrorMessage(
            error,
            'Unable to load categories.',
          );
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load categories.'));
          this.changeDetectorRef.markForCheck();
        },
      });
  }

  // ======================================
  // SEARCH
  // ======================================

  onSearchChange(value: string): void {
    this.searchTerm = value;
    this.loadCategories();
  }

  // ======================================
  // STATUS FILTER
  // ======================================

  onStatusFilterChange(value: string): void {
    this.selectedStatus = value as CategoryStatus | '';
    this.loadCategories();
  }

  // ======================================
  // OPEN CREATE MODAL
  // ======================================

  openCreateModal(): void {
    this.isEditMode = false;
    this.selectedCategory = null;

    this.categoryForm.reset({
      category_name: '',
      description: '',
    });

    this.errorMessage = '';
    this.successMessage = '';
    this.isModalOpen = true;
  }

  // ======================================
  // OPEN EDIT MODAL
  // ======================================

  openEditModal(category: Category): void {
    this.isEditMode = true;
    this.selectedCategory = category;

    this.categoryForm.reset({
      category_name: category.category_name,
      description: category.description ?? '',
    });

    this.errorMessage = '';
    this.successMessage = '';
    this.isModalOpen = true;
  }

  // ======================================
  // CLOSE MODAL
  // ======================================

  closeModal(): void {
    if (this.submitting) {
      return;
    }

    this.isModalOpen = false;
    this.selectedCategory = null;
    this.categoryForm.reset();
  }

  // ======================================
  // CREATE / UPDATE CATEGORY
  // ======================================

  saveCategory(): void {
    this.categoryForm.markAllAsTouched();

    if (this.categoryForm.invalid || this.submitting) {
      return;
    }

    const categoryName =
      this.categoryForm.controls.category_name.value?.trim() ?? '';

    const description =
      this.categoryForm.controls.description.value?.trim() ?? '';

    if (!categoryName) {
      this.categoryForm.controls.category_name.setErrors({
        required: true,
      });
      return;
    }

    const payload = {
      category_name: categoryName,
      description,
    };

    this.submitting = true;
    this.errorMessage = '';

    const request = this.isEditMode && this.selectedCategory
      ? this.categoryService.updateCategory(
          this.selectedCategory.id,
          payload,
        )
      : this.categoryService.createCategory(payload);

    request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.submitting = false;
          this.isModalOpen = false;
          this.selectedCategory = null;

          this.successMessage = response.message;
          this.categoryForm.reset();

          this.loadCategories();
        },
        error: (error: HttpErrorResponse) => {
          this.submitting = false;
          this.errorMessage = this.getErrorMessage(
            error,
            'Unable to save category.',
          );
        },
      });
  }

  // ======================================
  // TOGGLE CATEGORY STATUS
  // ======================================

  toggleCategoryStatus(category: Category): void {
    if (this.updatingStatusId !== null) {
      return;
    }

    const newStatus: CategoryStatus =
      category.status === 'active' ? 'inactive' : 'active';

    this.updatingStatusId = category.id;
    this.errorMessage = '';

    this.categoryService.updateCategoryStatus(
      category.id,
      { status: newStatus },
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.updatingStatusId = null;
          this.successMessage = response.message;
          this.loadCategories();
        },
        error: (error: HttpErrorResponse) => {
          this.updatingStatusId = null;
          this.errorMessage = this.getErrorMessage(
            error,
            'Unable to update category status.',
          );
        },
      });
  }

  // ======================================
  // DELETE CATEGORY
  // ======================================

  deleteCategory(category: Category): void {
    if (this.deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${category.category_name}"?`,
    );

    if (!confirmed) {
      return;
    }

    this.deletingId = category.id;
    this.errorMessage = '';
    this.successMessage = '';

    this.categoryService.deleteCategory(category.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.deletingId = null;
          this.changeDetectorRef.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          this.successMessage = response.message;
          this.changeDetectorRef.markForCheck();
          this.loadCategories();
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage = this.getErrorMessage(
            error,
            'Failed to delete category. Please try again.',
          );
          this.changeDetectorRef.markForCheck();
        },
      });
  }

  // ======================================
  // FORM VALIDATION
  // ======================================

  get categoryNameControl() {
    return this.categoryForm.controls.category_name;
  }

  get descriptionControl() {
    return this.categoryForm.controls.description;
  }

  // ======================================
  // ERROR MESSAGE
  // ======================================

  private getErrorMessage(
    error: HttpErrorResponse,
    fallback: string,
  ): string {
    return error.error?.message || fallback;
  }

  // ======================================
  // CLEAR NOTIFICATIONS
  // ======================================

  clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }
}