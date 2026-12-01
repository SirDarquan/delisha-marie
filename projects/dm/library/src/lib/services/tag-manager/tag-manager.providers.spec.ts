import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../config/app-config.service';
import { APP_PLUGINS } from '../plugins/plugin.token';
import { TAG_MANAGER_CONFIG } from './tag-manager.config';
import { provideTagManager } from './tag-manager.providers';
import { TagManagerService } from './tag-manager.service';

describe('provideTagManager', () => {
  it('should register TagManagerService in APP_PLUGINS and bind TAG_MANAGER_CONFIG to AppConfigService by default', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AppConfigService,
          useValue: { GoogleTagManagerConfig: () => ({ id: 'GTM-DEFAULT' }) },
        },
        provideTagManager(),
      ],
    });

    const plugins = TestBed.inject(APP_PLUGINS);
    const service = TestBed.inject(TagManagerService);
    const configSource = TestBed.inject(TAG_MANAGER_CONFIG);

    expect(plugins).toBeDefined();
    expect(plugins).toContain(service);
    expect(typeof configSource === 'function' ? configSource() : configSource).toEqual({
      id: 'GTM-DEFAULT',
    });
  });

  it('should provide TAG_MANAGER_CONFIG when a custom configFactory is supplied', () => {
    TestBed.configureTestingModule({
      providers: [provideTagManager(() => computed(() => ({ id: 'GTM-FACTORY' })))],
    });

    const plugins = TestBed.inject(APP_PLUGINS);
    const service = TestBed.inject(TagManagerService);
    const configSource = TestBed.inject(TAG_MANAGER_CONFIG);

    expect(plugins).toContain(service);
    expect(typeof configSource === 'function' ? configSource() : configSource).toEqual({
      id: 'GTM-FACTORY',
    });
  });
});
