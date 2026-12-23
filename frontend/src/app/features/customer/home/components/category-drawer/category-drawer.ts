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

@Component({
  selector: 'app-category-drawer',
  standalone: true,
  imports: [],
  templateUrl: './category-drawer.html',
  styleUrl: './category-drawer.css',
})
export class CategoryDrawerComponent implements OnInit {
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);

  readonly categories = signal<Category[]>([]);
  readonly isOpen = signal(false);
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
          }
        },
        error: (error) => {
          this.errorMessage.set(
            error.error?.message ||
              'Unable to load categories. Please try again.'
          );
        },
      });
  }

  openDrawer(): void {
    this.isOpen.set(true);
  }

  closeDrawer(): void {
    this.isOpen.set(false);
  }

  openCategory(category: Category): void {
    this.closeDrawer();

    this.router.navigate([
      '/customer/category',
      category.slug,
    ]);
  }

  categoryIcon(categoryName: string): 'produce' | 'dairy' | 'generic' {
    const name = categoryName.toLowerCase();
    if (/fruit|vegetable|produce/.test(name)) return 'produce';
    if (/dairy|milk|breakfast|egg/.test(name)) return 'dairy';
    return 'generic';
  }
}