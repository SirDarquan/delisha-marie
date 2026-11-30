import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { APP_PLUGINS, TAG_MANAGER_CONFIG, TagManagerService } from '@dm/library';
import { AppConfigService } from '../services/config.service';
import { provideGtm } from './tag-manager';

describe('provideGtm', () => {
  it('should provide TagManagerService as an APP_PLUGINS multi-provider and bind TAG_MANAGER_CONFIG', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AppConfigService,
          useValue: { GoogleTagManagerConfig: () => ({ id: 'GTM-TEST' }) },
        },
        provideGtm(),
      ],
    });

    const plugins = TestBed.inject(APP_PLUGINS);
    const service = TestBed.inject(TagManagerService);
    const configSource = TestBed.inject(TAG_MANAGER_CONFIG);

    expect(plugins).toBeDefined();
    expect(plugins).toContain(service);
    expect(typeof configSource === 'function' ? configSource() : configSource).toEqual({
      id: 'GTM-TEST',
    });
  });
});
