import { test, expect } from '@playwright/test';

test('gateway health endpoint responds', async ({ request, baseURL }) => {
  const response = await request.get(new URL('/health', baseURL).toString());
  expect(response.ok()).toBe(true);
});

test.skip('fundraising UI loads (requires authenticated Twenty session)', async () => {
  // Scaffold only:
  // - This UI is gated behind Twenty auth.
  // - When we decide the auth strategy for E2E (API key cookie vs login UI),
  //   replace this with a real flow test for /fundraising.
});

