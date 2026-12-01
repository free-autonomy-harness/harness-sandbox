import { test, expect } from '@playwright/test';

test('app loads without whitescreen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('text=Start a new conversation')).toBeVisible();
});

test('console has no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  await page.goto('/');
  await page.waitForTimeout(2000);
  expect(errors).toHaveLength(0);
});

test('empty state shows starter chips', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('text=Explain quantum computing in simple terms')).toBeVisible();
  await expect(page.locator('text=Write a Python script to scrape a website')).toBeVisible();
});
