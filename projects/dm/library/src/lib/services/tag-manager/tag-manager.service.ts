import { isPlatformBrowser } from '@angular/common';
import { DOCUMENT, inject, PLATFORM_ID, Service } from '@angular/core';
import { AppPlugin } from '../plugins/plugin.token';
import { TAG_MANAGER_CONFIG } from './tag-manager.config';

interface TagManagerWindow extends Window {
  dataLayer?: Record<string, unknown>[];
}

const GTM_SCRIPT_TIMEOUT_MS = 3000;

@Service()
export class TagManagerService implements AppPlugin {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly config = inject(TAG_MANAGER_CONFIG, { optional: true });

  readonly id = 'tag-manager';
  readonly order = 10;

  private isLoaded = false;
  private loadPromise: Promise<boolean> | null = null;

  isEnabled(): boolean {
    return true;
  }

  async init(): Promise<void> {
    if (!this.resolveId()) {
      return;
    }

    try {
      await this.addGtmToDom();
    } catch (e) {
      console.warn('GTM Script failed to load', e);
    }
  }

  getDataLayer(): Record<string, unknown>[] {
    const win = this.getWindow();
    if (!win) {
      return [];
    }
    win.dataLayer ??= [];
    return win.dataLayer;
  }

  addGtmToDom(): Promise<boolean> {
    const gtmId = this.resolveId();
    if (!gtmId || !this.getWindow()) {
      return Promise.resolve(false);
    }
    if (this.isLoaded) {
      return Promise.resolve(true);
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    const scriptSrc = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
    if (this.document.querySelector(`script[src="${scriptSrc}"]`)) {
      this.isLoaded = true;
      return Promise.resolve(true);
    }

    this.pushOnDataLayer({
      'gtm.start': Date.now(),
      event: 'gtm.js',
    });

    this.loadPromise = this.loadScript(scriptSrc);
    return this.loadPromise;
  }

  async pushTag(item: Record<string, unknown>): Promise<void> {
    if (!this.resolveId() || !this.getWindow()) {
      return;
    }

    if (!this.isLoaded) {
      await this.addGtmToDom();
    }
    this.pushOnDataLayer(item);
  }

  private loadScript(scriptSrc: string): Promise<boolean> {
    return new Promise<boolean>((resolve, reject) => {
      const gtmScript = this.document.createElement('script');
      gtmScript.async = true;
      gtmScript.src = scriptSrc;

      const timeoutId = setTimeout(() => {
        this.loadPromise = null;
        reject(new Error('GTM timeout'));
      }, GTM_SCRIPT_TIMEOUT_MS);

      gtmScript.addEventListener('load', () => {
        clearTimeout(timeoutId);
        this.isLoaded = true;
        resolve(true);
      });
      gtmScript.addEventListener('error', (err) => {
        clearTimeout(timeoutId);
        this.loadPromise = null;
        reject(err instanceof Error ? err : new Error('Failed to load GTM script'));
      });

      this.document.head.insertBefore(gtmScript, this.document.head.firstChild);
    });
  }

  private resolveId(): string | null {
    const cfg = typeof this.config === 'function' ? this.config() : this.config;
    return cfg?.id ?? null;
  }

  private pushOnDataLayer(item: Record<string, unknown>): void {
    this.getDataLayer().push(item);
  }

  private getWindow(): TagManagerWindow | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }
    return this.document.defaultView as TagManagerWindow | null;
  }
}
