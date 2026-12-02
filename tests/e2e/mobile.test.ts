import { test, expect } from '@playwright/test';

test('mobile layout renders correctly', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('text=Start a new conversation')).toBeVisible();
});

test('mobile menu toggle works', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/');
  const menuButton = page.locator('button[aria-label="Open chat history"]');
  await expect(menuButton).toBeVisible();
  await menuButton.click();
  await expect(page.locator('text=Chats')).toBeVisible();
});
