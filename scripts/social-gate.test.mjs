import test from 'node:test';
import assert from 'node:assert/strict';
import { socialBackendEnabled } from '../lib/social/request.js';

const hosted = 'https://example-project.supabase.co';
const local = 'http://127.0.0.1:54321';

test('Production runs the social backend only when its flag is on', () => {
  assert.equal(socialBackendEnabled({ LIQUID_BOOKSHELF_SOCIAL_ENABLED: 'true', VERCEL_ENV: 'production', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'www.example.com'), true);
  assert.equal(socialBackendEnabled({ VERCEL_ENV: 'production', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'www.example.com'), false);
  assert.equal(socialBackendEnabled({ LIQUID_BOOKSHELF_SOCIAL_ENABLED: 'false', VERCEL_ENV: 'production', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'www.example.com'), false);
});

test('hosted Preview runs the social backend only when the flag is on', () => {
  assert.equal(socialBackendEnabled({ LIQUID_BOOKSHELF_SOCIAL_ENABLED: 'true', VERCEL_ENV: 'preview', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'preview.example.app'), true);
  assert.equal(socialBackendEnabled({ VERCEL_ENV: 'preview', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'preview.example.app'), false);
  assert.equal(socialBackendEnabled({ LIQUID_BOOKSHELF_SOCIAL_ENABLED: 'false', VERCEL_ENV: 'preview', NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: hosted }, 'preview.example.app'), false);
});

test('local development still requires a local database and local hostname', () => {
  const dev = { LIQUID_BOOKSHELF_SOCIAL_ENABLED: 'true', NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: local };
  assert.equal(socialBackendEnabled(dev, 'localhost'), true);
  assert.equal(socialBackendEnabled(dev, '192.168.1.20'), false);
  assert.equal(socialBackendEnabled({ ...dev, NEXT_PUBLIC_SUPABASE_URL: hosted }, 'localhost'), false);
  assert.equal(socialBackendEnabled({ ...dev, NODE_ENV: 'production' }, 'localhost'), false);
});
