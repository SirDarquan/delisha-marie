import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { provideTagManager } from './tag-manager.providers';
import { TagManagerService } from './tag-manager.service';

describe('provideTagManager', () => {
  it('should register the root TagManagerService singleton in APP_PLUGINS', () => {
    TestBed.configureTestingModule({
      providers: [provideTagManager()],
    });

    const plugins = TestBed.inject(APP_PLUGINS);
    const service = TestBed.inject(TagManagerService);

    expect(plugins).toBeDefined();
    expect(plugins).toContain(service);
  });
});
