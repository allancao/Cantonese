import { expect, test, type Page } from "@playwright/test";

const TEST_EMAIL = process.env.E2E_USER_EMAIL;
const TEST_PASSWORD = process.env.E2E_USER_PASSWORD;

async function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("Failed to load resource")) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  return errors;
}

async function signIn(page: Page) {
  if (!TEST_EMAIL || !TEST_PASSWORD) {
    throw new Error("E2E_USER_EMAIL and E2E_USER_PASSWORD must be set for authenticated tests");
  }
  await page.goto("/login");
  await page.getByTestId("auth-email-input").fill(TEST_EMAIL);
  await page.getByTestId("auth-password-input").fill(TEST_PASSWORD);
  await page.getByTestId("auth-submit-btn").click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "JyutPlay" })).toBeVisible();
}

test.describe("JyutPlay Auth Gate & Public Pages", () => {
  test("unauthenticated visitors redirect to /login with iOS-safe form and zero overflow", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);

    await expect(page.getByRole("heading", { name: "JyutPlay" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
    await expect(page.getByTestId("auth-tab-signup")).toHaveCount(0);

    // iOS anti-zoom check: email & password inputs >= 16px
    const emailSize = await page
      .getByTestId("auth-email-input")
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(emailSize).toBeGreaterThanOrEqual(16);

    // Zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Invalid sign-in surfaces error cleanly
    await page.getByTestId("auth-email-input").fill("nobody-invalid@example.com");
    await page.getByTestId("auth-password-input").fill("wrongpassword");
    await page.getByTestId("auth-submit-btn").click();
    await expect(page.getByTestId("auth-error")).toBeVisible();

    // Public About page stays accessible without signing in
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: "How JyutPlay Works" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("JyutPlay Signed-In Learning & Unified Account Sync", () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, "Requires E2E_USER_EMAIL and E2E_USER_PASSWORD");

  test("signs in, renders Jyutping-first home & scene explorer, and completes round with cross-device Supabase sync", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await signIn(page);

    // Home checks
    await expect(page.getByTestId("passport-bar")).toBeVisible();
    await expect(page.getByTestId("scene-card-1")).toContainText("gin3 min6 tung4 uk1 kei2");
    await expect(page.getByTestId("scene-card-1")).toContainText("見面同屋企");

    // Sound guide & playable tone legend
    await page.getByTestId("sound-guide-toggle").click();
    await expect(page.getByText('like "y" in yes')).toBeVisible();
    await page.getByTestId("tone-tile-1").click();

    // Zero horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Scene Explorer checks
    await page.goto("/levels/1");
    await expect(page.getByRole("heading", { name: "First Hello & Family" })).toBeVisible();
    await expect(page.getByTestId("phrase-btn-S1-001")).toContainText("nei5");
    await expect(page.getByTestId("phrase-btn-S1-001")).toContainText("你好");
    await expect(page.getByText("Auntie Mei", { exact: true })).toBeVisible();

    // Complete a full conversational round
    await page.goto("/levels/1/session");
    const container = page.getByTestId("session-container");
    await expect(container).toBeVisible();

    for (let guard = 0; guard < 15; guard += 1) {
      if (await page.getByTestId("session-complete").isVisible()) break;
      const kind = await container.getAttribute("data-step-kind");

      if (kind === "intro") {
        await page.getByTestId("intro-continue-btn").click();
      } else if (kind === "listen-pick" || kind === "pick-cantonese" || kind === "dialogue-reply" || kind === "tone-quiz") {
        await page.locator('[data-correct="true"]').first().click();
        await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");
        await page.getByTestId("next-step-btn").click();
      } else if (kind === "match-pairs") {
        const leftButtons = page.locator('[data-testid^="match-left-"]');
        const count = await leftButtons.count();
        for (let i = 0; i < count; i += 1) {
          const leftBtn = leftButtons.nth(i);
          const testId = await leftBtn.getAttribute("data-testid");
          const wordId = testId!.replace("match-left-", "");
          await leftBtn.click();
          await page.getByTestId(`match-right-${wordId}`).click();
        }
        await expect(page.getByTestId("step-feedback")).toBeVisible();
        await page.getByTestId("next-step-btn").click();
      } else if (kind === "tile-build") {
        const tileBtns = page.locator('[data-testid^="tile-S"]');
        const count = await tileBtns.count();
        for (let i = 0; i < count; i += 1) {
          await tileBtns.nth(i).click();
        }
        await page.getByTestId("tile-check-btn").click();
        await expect(page.getByTestId("step-feedback")).toBeVisible();
        await page.getByTestId("next-step-btn").click();
      } else if (kind === "speak") {
        await page.getByTestId("skip-speak-btn").click();
      }
    }

    await expect(page.getByTestId("session-complete")).toBeVisible();

    // Force cloud sync on /sync and verify signed-in account info
    await page.goto("/sync");
    await expect(page.getByTestId("sync-account-email")).toContainText(TEST_EMAIL!);
    await page.getByTestId("sync-now-btn").click();
    await expect(page.getByTestId("sync-status")).toContainText("synced", { ignoreCase: true });

    // Cross-device proof: wipe localStorage completely and reload Home -> Supabase restores XP & Stamp!
    await page.evaluate(() => window.localStorage.clear());
    await page.goto("/");
    await expect(page.getByTestId("stamp-1")).toHaveAttribute("data-earned", "true");
    await expect(page.getByTestId("streak-pill")).toContainText("1d");
    const xpText = await page.getByTestId("xp-pill").textContent();
    expect(Number(xpText?.replace(/[^0-9]/g, "") ?? 0)).toBeGreaterThanOrEqual(40);

    // Verify Tone Detective & Dictation grading
    await page.goto("/levels/1/session?track=dictation");
    await expect(page.getByTestId("session-container")).toHaveAttribute("data-step-kind", "dictation");
    await page.getByTestId("dictation-input").fill("nei hou");
    await page.getByTestId("dictation-submit-btn").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "partial");

    // Sign out redirects back to /login
    await page.goto("/");
    await page.getByTestId("profile-switcher-btn").click();
    await page.getByTestId("sign-out-btn").click();
    await expect(page).toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  });
});
