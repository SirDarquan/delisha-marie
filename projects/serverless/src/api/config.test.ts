import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createRequestMock } from './test-utils';
import configRouter, { DEFAULT_KITCHEN_HOME_SETTINGS } from './config';

describe('configRouter', () => {
  let request: ReturnType<typeof createRequestMock>;

  beforeEach(() => {
    vi.clearAllMocks();
    request = createRequestMock(configRouter);
  });

  it('should return the config data with KitchenHome settings and environment', async () => {
    delete process.env['VERCEL_ENV'];
    delete process.env['KITCHEN_ALLOWED_IP'];
    const response = await request(null).get('/config');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['x-app-environment']).toBe('local');
    expect(response.headers['x-kitchen-allowed-ip']).toBeUndefined();
    expect(response.body).toHaveProperty('GoogleTagManager');
    expect(response.body).toHaveProperty('Sentry');
    expect(response.body.KitchenHome).toEqual(DEFAULT_KITCHEN_HOME_SETTINGS);
    expect(response.body).toHaveProperty('environment', 'local');
  });

  it('should return X-Kitchen-Allowed-Ip header when caller IP matches KITCHEN_ALLOWED_IP', async () => {
    const originalAllowedIp = process.env['KITCHEN_ALLOWED_IP'];
    process.env['KITCHEN_ALLOWED_IP'] = '203.0.113.42';

    const matchedResponse = await request(null)
      .get('/config')
      .set('x-vercel-forwarded-for', '203.0.113.42');
    expect(matchedResponse.status).toBe(200);
    expect(matchedResponse.headers['x-kitchen-allowed-ip']).toBe('true');

    const unmatchedResponse = await request(null)
      .get('/config')
      .set('x-vercel-forwarded-for', '198.51.100.9');
    expect(unmatchedResponse.status).toBe(200);
    expect(unmatchedResponse.headers['x-kitchen-allowed-ip']).toBeUndefined();

    const realIpResponse = await request(null)
      .get('/config')
      .set('x-real-ip', '::ffff:203.0.113.42');
    expect(realIpResponse.status).toBe(200);
    expect(realIpResponse.headers['x-kitchen-allowed-ip']).toBe('true');

    const { createMockRequest, createMockResponse } = await import('./test-utils');
    const arrayFwdReq = createMockRequest('/config', 'GET');
    arrayFwdReq.headers = { 'x-forwarded-for': ['203.0.113.42, 10.0.0.1'] };
    const arrayFwdRes = createMockResponse();
    await configRouter(
      arrayFwdReq,
      arrayFwdRes as unknown as import('@vercel/node').VercelResponse,
    );
    expect(arrayFwdRes.setHeader).toHaveBeenCalledWith('X-Kitchen-Allowed-Ip', 'true');

    const socketReq = createMockRequest('/config', 'GET');
    socketReq.headers = {};
    (socketReq as unknown as { socket?: { remoteAddress?: string } }).socket = {
      remoteAddress: '::ffff:203.0.113.42',
    };
    const socketRes = createMockResponse();
    await configRouter(socketReq, socketRes as unknown as import('@vercel/node').VercelResponse);
    expect(socketRes.setHeader).toHaveBeenCalledWith('X-Kitchen-Allowed-Ip', 'true');

    if (originalAllowedIp === undefined) {
      delete process.env['KITCHEN_ALLOWED_IP'];
    } else {
      process.env['KITCHEN_ALLOWED_IP'] = originalAllowedIp;
    }
  });

  it('should return 200 and X-App-Environment header for HEAD method', async () => {
    const originalVercelEnv = process.env['VERCEL_ENV'];
    const originalAllowedIp = process.env['KITCHEN_ALLOWED_IP'];
    process.env['VERCEL_ENV'] = 'production';
    process.env['KITCHEN_ALLOWED_IP'] = '203.0.113.42';
    const { createMockRequest, createMockResponse } = await import('./test-utils');
    const req = createMockRequest('/config', 'HEAD');
    req.headers = { ...req.headers, 'x-vercel-forwarded-for': '203.0.113.42' };
    const res = createMockResponse();

    await configRouter(req, res as unknown as import('@vercel/node').VercelResponse);

    expect(res.statusCode).toBe(200);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
    expect(res.setHeader).toHaveBeenCalledWith('X-App-Environment', 'live');
    expect(res.setHeader).toHaveBeenCalledWith('X-Kitchen-Allowed-Ip', 'true');
    expect(res.end).toHaveBeenCalled();

    if (originalVercelEnv === undefined) {
      delete process.env['VERCEL_ENV'];
    } else {
      process.env['VERCEL_ENV'] = originalVercelEnv;
    }
    if (originalAllowedIp === undefined) {
      delete process.env['KITCHEN_ALLOWED_IP'];
    } else {
      process.env['KITCHEN_ALLOWED_IP'] = originalAllowedIp;
    }
  });

  it('should return 404 for non-GET methods', async () => {
    const response = await request(null).post('/config').send();
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found' });
  });
});
