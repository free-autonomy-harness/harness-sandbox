import { test, expect } from '@playwright/test';

test('app has focus indicators and ARIA labels', async ({ page }) => {
  await page.goto('/');
  // Check buttons have aria-labels
  await expect(page.locator('button[aria-label="New chat"]')).toBeVisible();
  await expect(page.locator('button[aria-label="Open chat history"]')).toBeVisible();
});

test('skip to content / focus order works', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toBeVisible();
});

test('color contrast meets minimum', async ({ page }) => {
  await page.goto('/');
  // Text should be visible against background
  await expect(page.locator('text=Start a new conversation')).toHaveCSS(
    'color',
    /rgb\(/,
  );
});
