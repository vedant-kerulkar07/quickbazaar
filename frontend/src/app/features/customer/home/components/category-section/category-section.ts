import {
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';

import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { CategoryService } from
  '../../services/category.service';

import { Category } from
  '../../models/category.model';

import { ErrorStateComponent } from
  '../../../shared/components/error-state/error-state';
import { ToastService } from
  '../../../../../core/services/toast.service';


@Component({
  selector: 'app-category-section',
  standalone: true,
  imports: [
    ErrorStateComponent,
  ],
  templateUrl: './category-section.html',
  styleUrl: './category-section.css',
})
export class CategorySectionComponent implements OnInit {
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly categories = signal<Category[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.categoryService
      .getCategories(1, 50)
      .pipe(
        finalize(() => this.isLoading.set(false))
      )
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.categories.set(response.data);
          } else {
            this.errorMessage.set(
              response.message || 'Unable to load categories.'
            );
            this.toast.error(response.message || 'Unable to load categories.');
          }
        },
        error: (error) => {
          this.toast.error(this.toast.fromHttpError(error, 'Unable to load categories. Please try again.'));
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load categories. Please try again.'
          );
        },
      });
  }

  openCategory(category: Category): void {
    this.router.navigate([
      '/customer/category',
      category.slug,
    ]);
  }

  categoryIcon(categoryName: string): 'produce' | 'dairy' | 'snacks' | 'beverages' | 'care' | 'household' | 'bakery' | 'staples' | 'generic' {
    const name = categoryName.toLowerCase();
    if (/fruit|vegetable|produce|grocery/.test(name)) return 'produce';
    if (/dairy|milk|breakfast|egg/.test(name)) return 'dairy';
    if (/snack|chip|popcorn|biscuit/.test(name)) return 'snacks';
    if (/beverage|drink|juice|water/.test(name)) return 'beverages';
    if (/personal|care|beauty|cosmetic/.test(name)) return 'care';
    if (/house|clean|home/.test(name)) return 'household';
    if (/bakery|bread|cake/.test(name)) return 'bakery';
    if (/staple|rice|grain|pulse|flour/.test(name)) return 'staples';
    return 'generic';
  }
}