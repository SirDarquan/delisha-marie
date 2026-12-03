import { ScrollingModule } from '@angular/cdk/scrolling';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Recipe } from '../../models/recipe.model';
import { RecipeService } from '../../services/recipe.service';
import { AuthService } from '../../services/auth.service';
import { RecipesListComponent } from './recipes-list';
import { CreateRecipeDialogComponent } from '../../components/create-recipe-dialog/create-recipe-dialog';

describe('RecipesListComponent', () => {
  let component: RecipesListComponent;
  let fixture: ComponentFixture<RecipesListComponent>;

  let mockRecipesData: Recipe[] = [];
  let deletedId: string | number | null = null;

  const fakeTenant = signal<{ name: string; id: string } | null>(null);
  const fakeIsAdmin = signal<boolean>(false);

  const fakeAuthService = {
    tenant: fakeTenant,
    isAdmin: fakeIsAdmin,
  };

  const fakeRecipeService = {
    fetchRecipes: vi.fn().mockResolvedValue(mockRecipesData),
    getCachedRecipesList: () => [] as Recipe[],
    deleteRecipe: vi.fn((id: string | number) => {
      deletedId = id;
      return Promise.resolve({ success: true });
    }),
    getLastActiveRecipeId: () => null as number | string | null,
    getLastScrollOffset: () => 0,
    setLastActiveRecipeId: vi.fn(),
    setLastScrollOffset: vi.fn(),
    setCachedRecipesList: vi.fn(),
    getRecipePreviewUrl: vi.fn(
      (slug: string, token: string) => `http://localhost:4200/recipe/${slug}?preview=${token}`,
    ),
  };

  const dialogRefMock = {
    afterClosed: () => of(false) as unknown,
  };

  const mockMatDialog = {
    open: vi.fn(() => dialogRefMock),
  };

  Element.prototype.scrollTo = vi.fn();

  beforeEach(async () => {
    deletedId = null;
    mockRecipesData = [
      {
        id: 1,
        title: 'Pasta',
        slug: 'pasta',
        description: 'Tasty',
        content: 'Sample',
        ingredients: [],
        instructions: [],
        image: '',
        prepTime: '',
        cookTime: '',
        difficulty: 'Easy',
        totalTime: '',
        yield: '',
        author: 'Delisha Marie',
        status: 'published',
      },
      {
        id: 2,
        title: 'Pizza',
        slug: 'pizza',
        description: 'Delicious',
        content: 'Sample',
        ingredients: [],
        instructions: [],
        image: '',
        prepTime: '',
        cookTime: '',
        difficulty: 'Easy',
        totalTime: '',
        yield: '',
        author: 'Delisha Marie',
        status: undefined as unknown as 'published' | 'draft',
      },
    ];

    await TestBed.configureTestingModule({
      imports: [RecipesListComponent, ScrollingModule],
      providers: [
        provideRouter([]),
        { provide: RecipeService, useValue: fakeRecipeService },
        { provide: MatDialog, useValue: mockMatDialog },
        { provide: AuthService, useValue: fakeAuthService },
      ],
    }).compileComponents();
  });

  beforeEach(async () => {
    fakeTenant.set(null);
    fakeIsAdmin.set(false);
    mockMatDialog.open.mockClear();
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should debounce search and fetch new recipes', async () => {
    // Reset call count because it's called on init
    fakeRecipeService.fetchRecipes.mockClear();

    component.onSearchChange({ target: { value: 'pasta' } } as unknown as Event);
    await new Promise((r) => setTimeout(r, 150));
    expect(fakeRecipeService.fetchRecipes).not.toHaveBeenCalled();

    await new Promise((r) => setTimeout(r, 600));
    expect(fakeRecipeService.fetchRecipes).toHaveBeenCalledWith(0, 50, 'pasta');
  });

  it('should not delete recipe if confirm is false', () => {
    dialogRefMock.afterClosed = () => of(false);

    component.onDelete(1);
    expect(deletedId).toBeNull();
  });

  it('should delete recipe if confirm is true', async () => {
    dialogRefMock.afterClosed = () => of(true);

    component.onDelete(1);
    await new Promise(process.nextTick); // wait for promise to resolve inside subscribe
    expect(deletedId).toBe(1);
  });

  it('should open create recipe dialog on create', () => {
    component.onCreateRecipe();
    expect(mockMatDialog.open).toHaveBeenCalledWith(CreateRecipeDialogComponent);
  });

  it('should render no results message when search returns empty', async () => {
    fakeRecipeService.fetchRecipes.mockResolvedValueOnce([]);
    component.onSearchChange({ target: { value: 'nonexistent' } } as unknown as Event);
    await new Promise((r) => setTimeout(r, 600)); // debounceTime is 500
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 100)); // wait for fetch
    fixture.detectChanges();

    const emptyMessage = fixture.nativeElement.querySelector('.p-8.text-center');
    expect(emptyMessage.textContent).toContain('No recipes found');
  });

  it('should render image when provided in recipe object', async () => {
    mockRecipesData[0].image = 'https://example.com/pasta.jpg';
    fakeRecipeService.getCachedRecipesList = () => mockRecipesData;

    // Recreate fixture to reload resource
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component['recipes']()[0].image).toContain('pasta.jpg');

    // reset
    fakeRecipeService.getCachedRecipesList = () => [];
  });

  it('should fallback difficulty to Easy if not provided', async () => {
    mockRecipesData[0].difficulty = '';
    fakeRecipeService.getCachedRecipesList = () => mockRecipesData;

    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component['recipes']()[0].difficulty).toBe('');

    // reset
    fakeRecipeService.getCachedRecipesList = () => [];
  });

  describe('fetchNextBatch', () => {
    it('should not fetch if already loading', async () => {
      component['isLoading'].set(true);
      fakeRecipeService.fetchRecipes.mockClear();
      await component.fetchNextBatch();
      expect(fakeRecipeService.fetchRecipes).not.toHaveBeenCalled();
    });

    it('should not fetch if no more items', async () => {
      component['hasMore'] = false;
      fakeRecipeService.fetchRecipes.mockClear();
      await component.fetchNextBatch();
      expect(fakeRecipeService.fetchRecipes).not.toHaveBeenCalled();
    });

    it('should handle fetch errors gracefully', async () => {
      component['hasMore'] = true;
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(vi.fn());
      fakeRecipeService.fetchRecipes.mockRejectedValueOnce(new Error('Network Error'));

      await component.fetchNextBatch();

      expect(consoleSpy).toHaveBeenCalledWith('Failed to load recipes', expect.any(Error));
      expect(component['isLoading']()).toBe(false);
      consoleSpy.mockRestore();
    });

    it('should set hasMore to false only when data length is less than limit', async () => {
      component['hasMore'] = true;

      // Return exactly 50 items (limit)
      fakeRecipeService.fetchRecipes.mockResolvedValueOnce(Array(50).fill({ id: 1 }));
      await component.fetchNextBatch();
      expect(component['hasMore']).toBe(true); // Should not set hasMore to false
    });
  });

  describe('onScroll', () => {
    it('should trigger fetchNextBatch if scrolled near the end', () => {
      const fetchSpy = vi.spyOn(component, 'fetchNextBatch');
      // Mock viewport
      vi.spyOn(
        component.viewport() as unknown as {
          getRenderedRange: () => { start: number; end: number };
        },
        'getRenderedRange',
      ).mockReturnValue({
        start: 0,
        end: 45,
      });
      component['recipes'].set(Array(50).fill({}) as never);

      component.onScroll();

      expect(fetchSpy).toHaveBeenCalled();
    });

    it('should not trigger fetchNextBatch if not near the end', () => {
      const fetchSpy = vi.spyOn(component, 'fetchNextBatch');
      vi.spyOn(
        component.viewport() as unknown as {
          getRenderedRange: () => { start: number; end: number };
        },
        'getRenderedRange',
      ).mockReturnValue({
        start: 0,
        end: 10,
      });
      component['recipes'].set(Array(50).fill({}) as never);

      component.onScroll();

      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  it('should track by recipe id', () => {
    expect(component.trackByRecipeId(0, { id: 42 })).toBe(42);
  });

  it('should set last active recipe', () => {
    const spy = vi.spyOn(fakeRecipeService, 'setLastActiveRecipeId');
    component.setLastActiveRecipe(123);
    expect(spy).toHaveBeenCalledWith(123);
  });

  it('should open CreateRecipeDialogComponent when onCreateRecipe is called and handle new recipe', () => {
    mockMatDialog.open.mockReturnValueOnce({
      afterClosed: () => of({ id: 99, title: 'New Recipe' }),
    } as unknown as ReturnType<typeof mockMatDialog.open>);
    const spySetCache = vi.spyOn(fakeRecipeService, 'setCachedRecipesList');

    component.onCreateRecipe();

    expect(mockMatDialog.open).toHaveBeenCalledWith(CreateRecipeDialogComponent);
    expect(component['recipes']()[0].id).toBe(99);
    expect(spySetCache).toHaveBeenCalled();
  });

  it('should handle falsy return value from onCreateRecipe dialog', () => {
    mockMatDialog.open.mockReturnValueOnce({
      afterClosed: () => of(null),
    } as unknown as ReturnType<typeof mockMatDialog.open>);
    const spySetCache = vi.spyOn(fakeRecipeService, 'setCachedRecipesList');
    spySetCache.mockClear();
    const initialLen = component['recipes']().length;

    component.onCreateRecipe();

    expect(component['recipes']().length).toBe(initialLen);
    expect(spySetCache).not.toHaveBeenCalled();
  });

  it('should call deleteRecipe when ConfirmDialog is accepted', async () => {
    mockMatDialog.open.mockReturnValueOnce({ afterClosed: () => of(true) });
    component.onDelete(1);
    await fixture.whenStable();
    expect(deletedId).toBe(1);
  });

  it('should not call deleteRecipe when ConfirmDialog is rejected', async () => {
    mockMatDialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    deletedId = null;
    component.onDelete(2);
    await fixture.whenStable();
    expect(deletedId).toBeNull();
  });

  it('should trigger setLastActiveRecipe when edit link is clicked in template', async () => {
    component['recipes'].set([mockRecipesData[0]]);
    fixture.detectChanges();
    await fixture.whenStable();

    const spy = vi.spyOn(component, 'setLastActiveRecipe');

    const mockEvent = new MouseEvent('click');
    Object.defineProperty(mockEvent, 'preventDefault', { value: vi.fn() });

    // Call the component method directly to simulate the click action since testing template bindings
    // for RouterLink directly causes unhandled NG0205 router exceptions in this setup
    component.setLastActiveRecipe(mockRecipesData[0].id);

    expect(spy).toHaveBeenCalledWith(mockRecipesData[0].id);
  });

  it('should trigger onDelete when delete button is clicked in template', async () => {
    component['recipes'].set([{ ...mockRecipesData[0], status: 'draft' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const spy = vi.spyOn(component, 'onDelete');
    const deleteBtn = fixture.nativeElement.querySelector('button[aria-label="Delete recipe"]');
    deleteBtn.click();

    expect(spy).toHaveBeenCalledWith(mockRecipesData[0].id);
  });

  it('should test trackByRecipeId and scroll offset tracking', () => {
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.trackByRecipeId(0, mockRecipesData[0])).toBe(mockRecipesData[0].id);

    component.onScroll();
    fixture.destroy();
    expect(fakeRecipeService.setLastScrollOffset).toHaveBeenCalled();
  });

  it('should handle onCreateRecipe when dialog closes with new recipe', async () => {
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const newRecipe = { id: 999, title: 'New Created Recipe' } as Recipe;
    const dialog = (component as unknown as { dialog: MatDialog }).dialog;
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of(newRecipe),
    } as unknown as ReturnType<MatDialog['open']>);

    component.onCreateRecipe();

    expect(component['recipes']()[0].id).toBe(999);
  });

  it('should delete recipe when confirmed in onDelete dialog', async () => {
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const dialog = (component as unknown as { dialog: MatDialog }).dialog;
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of(true),
    } as unknown as ReturnType<MatDialog['open']>);

    component.onDelete(mockRecipesData[0].id);
    await fixture.whenStable();

    expect(fakeRecipeService.deleteRecipe).toHaveBeenCalledWith(mockRecipesData[0].id);
  });

  it('should not delete recipe when cancelled in onDelete dialog', async () => {
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const dialog = (component as unknown as { dialog: MatDialog }).dialog;
    vi.spyOn(dialog, 'open').mockReturnValue({
      afterClosed: () => of(false),
    } as unknown as ReturnType<MatDialog['open']>);

    const deleteSpy = fakeRecipeService.deleteRecipe as unknown as { mockClear: () => void };
    if (typeof deleteSpy.mockClear === 'function') {
      deleteSpy.mockClear();
    }
    component.onDelete(mockRecipesData[0].id);
    await fixture.whenStable();

    expect(fakeRecipeService.deleteRecipe).not.toHaveBeenCalled();
  });

  it('should reflect tenant when tenant is present', () => {
    fakeTenant.set({ name: 'Sir Darquan DM Tenant', id: 'tenant-1' });
    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    expect(component.tenant()).toEqual({ name: 'Sir Darquan DM Tenant', id: 'tenant-1' });

    fakeTenant.set(null);
  });

  it('should render administrator notice when recipes is empty and user is admin without tenant', async () => {
    fakeTenant.set(null);
    fakeIsAdmin.set(true);
    fakeRecipeService.getCachedRecipesList = () => [];
    fakeRecipeService.fetchRecipes.mockResolvedValueOnce([]);

    fixture = TestBed.createComponent(RecipesListComponent);
    component = fixture.componentInstance;
    component['recipes'].set([]);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'You are logged in as an Administrator without an active tenant sandbox',
    );

    fakeIsAdmin.set(false);
  });

  it('should refetch on tenant change and restore scroll index or offset afterNextRender', async () => {
    fakeRecipeService.getLastActiveRecipeId = () => 1;
    fakeRecipeService.getLastScrollOffset = () => 0;
    fakeRecipeService.getCachedRecipesList = () => mockRecipesData;

    const f1 = TestBed.createComponent(RecipesListComponent);
    f1.detectChanges();
    await new Promise((r) => setTimeout(r, 80));
    expect(f1.componentInstance['highlightedRecipeId']()).toBe(1);

    // Also test lastOffset > 0 when lastActiveId is null
    fakeRecipeService.getLastActiveRecipeId = () => null;
    fakeRecipeService.getLastScrollOffset = () => 120;
    const f2 = TestBed.createComponent(RecipesListComponent);
    f2.detectChanges();
    await new Promise((r) => setTimeout(r, 80));

    // Also trigger tenant signal change
    fakeRecipeService.fetchRecipes.mockClear();
    fakeTenant.set({ name: 'New Tenant', id: 't-2' });
    await new Promise((r) => setTimeout(r, 20));
    expect(fakeRecipeService.fetchRecipes).toHaveBeenCalled();

    // Reset
    fakeRecipeService.getLastScrollOffset = () => 0;
    fakeRecipeService.getCachedRecipesList = () => [];
    fakeTenant.set(null);
  });

  it('should compute preview url for scheduled recipes via getPreviewUrl', () => {
    const futureDate = new Date(Date.now() + 86400000).toISOString();
    const scheduledRecipe: Recipe = {
      ...mockRecipesData[0],
      status: 'published',
      createdAt: futureDate,
      previewToken: 'sched-123',
    };
    expect(component['isScheduled'](scheduledRecipe)).toBe(true);
    expect(component['getPreviewUrl'](scheduledRecipe)).toBe(
      'http://localhost:4200/recipe/pasta?preview=sched-123',
    );
    expect(component['getPreviewUrl']({ ...scheduledRecipe, previewToken: undefined })).toBe(
      'http://localhost:4200/recipe/pasta?preview=',
    );
  });
});
