
import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';

import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { CategoryService } from '../../services/category.service';
import { Category } from '../../models/category.model';
import { ToastService } from '../../../../../core/services/toast.service';

@Component({
  selector: 'app-category-drawer',
  standalone: true,
  imports: [],
  templateUrl: './category-drawer.html',
  styleUrl: './category-drawer.css',
})
export class CategoryDrawerComponent implements OnInit, OnDestroy {
  private readonly categoryService = inject(CategoryService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  @ViewChild('drawerTrigger') private drawerTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;

  readonly categories = signal<Category[]>([]);
  readonly isOpen = signal(false);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');

  private previousBodyOverflow = '';
  private previousBodyPosition = '';
  private previousBodyTop = '';
  private previousBodyWidth = '';
  private previousScrollY = 0;

  ngOnInit(): void {
    this.loadCategories();
  }

  ngOnDestroy(): void {
    this.restorePageScroll();
  }

  loadCategories(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    this.categoryService
      .getCategories(1, 50)
      .pipe(finalize(() => this.isLoading.set(false)))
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

  openDrawer(): void {
    if (this.isOpen()) return;

    this.previousScrollY = window.scrollY;

    const body = document.body;

    this.previousBodyOverflow = body.style.overflow;
    this.previousBodyPosition = body.style.position;
    this.previousBodyTop = body.style.top;
    this.previousBodyWidth = body.style.width;

    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${this.previousScrollY}px`;
    body.style.width = '100%';

    this.isOpen.set(true);
    window.setTimeout(() => this.closeButton?.nativeElement.focus(), 0);
  }

  closeDrawer(): void {
    if (!this.isOpen()) return;

    this.isOpen.set(false);
    this.restorePageScroll();
    window.setTimeout(() => this.drawerTrigger?.nativeElement.focus(), 0);
  }

  private restorePageScroll(): void {
    const body = document.body;

    body.style.overflow = this.previousBodyOverflow;
    body.style.position = this.previousBodyPosition;
    body.style.top = this.previousBodyTop;
    body.style.width = this.previousBodyWidth;

    if (this.previousScrollY > 0) {
      window.scrollTo(0, this.previousScrollY);
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: Event): void {
    if ((event as KeyboardEvent).key === 'Escape' && this.isOpen()) {
      this.closeDrawer();
    }
  }

  openCategory(category: Category): void {
    this.closeDrawer();

    this.router.navigate([
      '/customer/category',
      category.slug,
    ]);
  }

  categoryIcon(
    categoryName: string
  ): 'produce' | 'dairy' | 'generic' {
    const name = categoryName.toLowerCase();

    if (/fruit|vegetable|produce/.test(name)) {
      return 'produce';
    }

    if (/dairy|milk|breakfast|egg/.test(name)) {
      return 'dairy';
    }

    return 'generic';
  }
}
