import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  resource,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BreadcrumbItem,
  Breadcrumbs,
  deslugify,
  prefixKitchenUrl,
  RecipeGrid,
  RefineBy,
  RefineByItem,
} from '@dm/library';
import { ColoredHeaderComponent } from '../../../components/colored-header/colored-header';
import { Recipe, RecipeService } from '../../../services/recipe.service';
import { RecipeIndexService } from '../recipe-index/recipe-index.service';

@Component({
  selector: 'dm-recipe-list',
  imports: [Breadcrumbs, RefineBy, RecipeGrid, ColoredHeaderComponent],
  template: `
    <div class="into-the-box pt-12 pb-4">
      <!-- Dynamic Breadcrumbs -->
      <dml-breadcrumbs [items]="breadcrumbItems()" class="block mb-8" />

      <!-- Page Header -->
      <dm-colored-header [title]="displayTitle()" size="small" />

      <!-- SubCategory listing -->
      <dml-refine-by [items]="subCategories()" class="block mb-12" />

      <!-- Recipe Grid -->
      <dml-recipe-grid
        [recipes]="displayedRecipes()"
        [columns]="4"
        [variant]="'card-link'"
        [recipeBasePath]="'/kitchen/recipe'"
        [pageSize]="pageSize"
        [currentPage]="currentPage()"
        [totalItems]="totalItems()"
        [isLoading]="isLoading()"
        [showPagination]="true"
        (pageChange)="onPageChange($event)" />
    </div>
  `,

  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeList {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly recipeService = inject(RecipeService);
  private readonly indexService = inject(RecipeIndexService);
  private readonly document = inject(DOCUMENT);

  private readonly _params = toSignal(this.route.params);

  readonly pageSize = 12;

  readonly currentPage = computed(() => {
    const p = this._params()?.['page'];
    return p ? Number.parseInt(p, 10) : 1;
  });

  readonly categorySlug = computed(() => this._params()?.['category']);
  readonly subCategorySlug = computed(() => this._params()?.['subcategory']);

  private readonly collectionSegment = computed(() => {
    this._params();
    const cleanPath = this.router.url.split('?')[0].replace(/^\/kitchen(?=\/|$)/, '');
    return cleanPath.split('/').find((s) => !!s);
  });

  // Reactive data fetching trigger
  private readonly _dataTrigger = computed(() => {
    return {
      page: this.currentPage(),
      cat: this.categorySlug(),
      sub: this.subCategorySlug(),
      method: this.collectionSegment() || 'recipes',
    };
  });

  // MODERN: No 'from', no 'switchMap', no 'toObservable'.
  // Using resource() to handle Promise-based fetching reactively.
  // Using 'params' for the reactive source as per Angular v21 types.
  private readonly _recipeResource = resource({
    params: () => this._dataTrigger(),
    loader: ({ params: t }) =>
      this.recipeService.getRecipes(t.page, this.pageSize, t.method, t.cat, t.sub),
  });

  private readonly _previousRecipes = signal<Recipe[]>([]);
  readonly recipes = computed(() => this._recipeResource.value()?.items || []);
  readonly totalItems = computed(() => this._recipeResource.value()?.total || 0);
  readonly totalPages = computed(() => Math.ceil(this.totalItems() / this.pageSize));
  readonly isLoading = computed(() => this._recipeResource.isLoading());

  readonly displayedRecipes = computed(() => {
    const current = this.recipes();
    if (current.length > 0) return current;
    if (this.isLoading() && this._previousRecipes().length > 0) return this._previousRecipes();
    return current;
  });

  private readonly _updatePreviousEffect = effect(() => {
    const items = this.recipes();
    if (items.length > 0) {
      untracked(() => {
        this._previousRecipes.set(items);
      });
    }
  });

  private readonly _prefetchNextPageEffect = effect(() => {
    const total = this.totalItems();
    const trigger = this._dataTrigger();
    const pageSize = this.pageSize;

    if (total > trigger.page * pageSize) {
      this.recipeService.prefetchRecipes(
        trigger.page + 1,
        pageSize,
        trigger.method,
        trigger.cat,
        trigger.sub,
      );
    }
  });

  // Determine the root type based on the official path segments
  readonly rootType = computed(() => {
    const root = this.collectionSegment();

    if (root === 'the-best-recipes') return 'The Best Recipes';
    if (root === 'special-diets') return 'Special Diets';
    if (root === 'holiday' || root === 'holidays') return 'Holidays';
    if (root === 'methods') return 'Methods';
    if (root === 'tag') return 'Tags';
    if (root === 'recipes') return 'Recipes';

    return 'Recipes';
  });

  private readonly _dataResource = resource({
    loader: () => this.indexService.getData(),
  });
  private readonly _data = computed(() => this._dataResource.value());

  readonly basePath = computed(() => {
    const url = this.router.url.split('?')[0];
    return url.replace(/\/page\/\d+$/, '');
  });

  readonly subCategories = computed(() => {
    const data = this._data();
    if (!data) return [];

    const catSlug = this.categorySlug();
    const subSlug = this.subCategorySlug();

    if (subSlug) return [];

    let list: { name: string; url: string; children?: RefineByItem[] }[] = [];
    const type = this.rootType();
    if (type === 'Recipes') list = data.categoriesList;
    else if (type === 'Methods') list = data.methodsList;
    else if (type === 'Holidays') list = data.holidays;
    else if (type === 'Special Diets') list = data.specialDiets;
    else if (type === 'The Best Recipes') list = data.bestRecipes;
    else if (type === 'Tags') list = data.ingredients;

    if (!catSlug) {
      return (list || []).map((item) => ({
        ...item,
        url: prefixKitchenUrl(item.url),
      }));
    }

    const currentCat = list?.find(
      (c: { name: string; url: string; children?: RefineByItem[] }) =>
        c.url.endsWith('/' + catSlug) || c.url.includes('/' + catSlug + '/'),
    );
    return (currentCat?.children || []).map((item) => ({
      ...item,
      url: prefixKitchenUrl(item.url),
    }));
  });

  readonly displayTitle = computed(() => {
    const sub = this.subCategorySlug();
    const cat = this.categorySlug();

    if (sub) return deslugify(sub);
    if (cat) return deslugify(cat);
    return this.rootType();
  });

  readonly breadcrumbItems = computed((): BreadcrumbItem[] => {
    const items: BreadcrumbItem[] = [
      { label: 'Home', url: '/' },
      { label: 'Kitchen', url: '/kitchen' },
    ];
    const root = this.rootType();
    const cat = this.categorySlug();
    const sub = this.subCategorySlug();

    const segment = this.collectionSegment();
    const rootUrl = `/kitchen/${segment || 'recipes'}`;
    items.push({
      label: root,
      url: sub || cat ? rootUrl : undefined,
    });

    if (cat) {
      const catLabel = deslugify(cat);
      const catUrl = sub ? this.basePath().split('/').slice(0, -1).join('/') : undefined;
      items.push({ label: catLabel, url: catUrl });
    }

    if (sub) {
      items.push({ label: deslugify(sub) });
    }

    const page = this.currentPage();
    if (page > 1) {
      const lastItem = items.at(-1);
      if (lastItem) {
        lastItem.url = this.basePath();
      }
      items.push({ label: `Page ${page}` });
    }

    return items;
  });

  onPageChange(p: number): void {
    void this.router.navigateByUrl(this.getPageUrl(p));
    const window = this.document.defaultView;
    window?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  getPageUrl(p: number): string {
    const base = this.basePath();
    return p === 1 ? base : `${base}/page/${p}`;
  }
}
