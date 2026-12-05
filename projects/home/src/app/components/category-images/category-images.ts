import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
  inject,
  signal,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink, Router } from '@angular/router';
import { prefixKitchenUrl } from '@dm/library';
import { FullCategory } from '../../models/category';

@Component({
  selector: 'dm-category-images',
  imports: [
    NgOptimizedImage,
    FormField,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    RouterLink,
  ],
  template: `
    <!-- Break-out Background with Categories and Search -->
    @if (categories().length > 0) {
      <section class="break-out bg-[var(--mat-sys-surface-container-low)] pt-16 pb-12 mb-20">
        <div class="into-the-box">
          <nav aria-label="Recipe categories" class="mb-12">
            <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-6">
              @for (cat of categories(); track cat.name) {
                <a
                  [routerLink]="prefixKitchenUrl(cat.url)"
                  [attr.aria-label]="'Browse ' + cat.name"
                  class="flex flex-col items-center group cursor-pointer transition-all duration-300 no-underline">
                  <div
                    class="relative w-full aspect-square overflow-hidden rounded-2xl shadow-sm border border-[var(--mat-sys-outline-variant)] bg-[var(--mat-sys-surface)]">
                    <img
                      [ngSrc]="cat.image"
                      [alt]="cat.name"
                      fill
                      priority
                      class="object-cover group-hover:scale-110 transition-transform duration-700"
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 12.5vw" />
                    <div
                      class="absolute inset-0 bg-black/5 group-hover:bg-transparent transition-colors duration-300"></div>
                  </div>
                  <div class="py-4 text-center w-full">
                    <span
                      class="font-extrabold text-[13px] uppercase tracking-wider block text-[var(--mat-sys-on-surface)] group-hover:text-[var(--mat-sys-primary)] transition-colors">
                      {{ cat.name }}
                    </span>
                  </div>
                </a>
              }
            </div>
          </nav>

          <!-- Premium Search Bar at the bottom of the breakout -->
          <div class="max-w-md mx-auto">
            <mat-form-field
              appearance="outline"
              subscriptSizing="dynamic"
              class="w-full search-field !rounded-full overflow-hidden bg-[var(--mat-sys-surface)] shadow-sm">
              <mat-icon matPrefix class="opacity-50">search</mat-icon>
              <input
                matInput
                [formField]="searchForm.query"
                placeholder="e.g. Chocolate Cake"
                (keyup.enter)="search()" />
              <button
                (click)="search()"
                mat-flat-button
                matSuffix
                class="!bg-[var(--mat-sys-primary)] !text-white !h-9 !rounded-full !mr-1 !px-6 hover:brightness-110 transition-all">
                Search
              </button>
            </mat-form-field>
          </div>
        </div>
      </section>
    }
  `,

  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryImages {
  protected readonly prefixKitchenUrl = prefixKitchenUrl;
  readonly categories = input.required<FullCategory[]>();
  readonly searchModel = signal({ query: '' });
  readonly searchForm = form(this.searchModel);
  private readonly router = inject(Router);

  get searchControl() {
    return {
      value: this.searchModel().query,
      setValue: (val: string) => this.searchModel.set({ query: val }),
    };
  }

  search() {
    const query = this.searchModel().query;
    if (query?.trim()) {
      void this.router.navigate(['/kitchen'], { queryParams: { q: query.trim() } });
    }
  }
}
