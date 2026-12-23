import { test, expect } from '@playwright/test';

test.describe('Home Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('loads successfully with hero section', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Modern healthcare');
    await expect(page.locator('text=built around you.')).toBeVisible();
  });

  test('shows service cards', async ({ page }) => {
    await expect(page.locator('text=Comprehensive Care')).toBeVisible();
    await expect(page.locator('text=General Checkups').first()).toBeVisible();
    await expect(page.locator('text=Emergency Care').first()).toBeVisible();
    await expect(page.locator('text=Mental Health').first()).toBeVisible();
  });

  test('navigation works', async ({ page }) => {
    await page.click('text=Book Appointment');
    await expect(page).toHaveURL(/.*appointments/);
  });

  test('category filter works', async ({ page }) => {
    await page.click('button:has-text("Mental Health")');
    await expect(page.locator('text=Mental Health & Behavioral Wellness')).toBeVisible();
    await expect(page.locator('text=General Checkups & Primary Care')).not.toBeVisible();
  });

  test('search functionality works', async ({ page }) => {
    await page.fill('input[placeholder*="Search"]', 'Cardiology');
    await page.press('input[placeholder*="Search"]', 'Enter');
    await expect(page).toHaveURL(/.*cardiology/);
  });

  test('testimonials are visible', async ({ page }) => {
    await expect(page.locator('text=Trusted by thousands of families')).toBeVisible();
    await expect(page.locator('text=Maya Patel')).toBeVisible();
  });

  test('FAQ accordion works', async ({ page }) => {
    // Use the second FAQ which is closed by default (first one is open by default)
    const faqButton = page.locator('button:has-text("What happens after I book an appointment?")');
    await expect(faqButton).toBeVisible();
    await faqButton.click({ force: true });
    // Wait for the answer panel to appear
    await expect(page.locator('div.border-t:has-text("calendar invite")')).toBeVisible({ timeout: 10000 });
  });

  test('theme toggle works', async ({ page }) => {
    const themeButton = page.locator('button[aria-label="Toggle color theme"]');
    await themeButton.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });
});

test.describe('Responsive Design', () => {
  test('mobile navigation works', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    const menuButton = page.locator('button[aria-label="Toggle menu"]');
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    // Target links inside the mobile drawer (has border-t and specific classes)
    await expect(page.locator('.lg\\:hidden a:has-text("Services")')).toBeVisible();
    await expect(page.locator('.lg\\:hidden a:has-text("Doctors")')).toBeVisible();
  });
});