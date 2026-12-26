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
  test("unauthenticated visitors redirect to /login and About explains standards & 50% speed", async ({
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

    // Public About page documents CEFR/ACTFL gates and 100%/75%/50% speed
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: "How JyutPlay Works" })).toBeVisible();
    await expect(page.getByText("CEFR (Pre-A1", { exact: false })).toBeVisible();
    await expect(page.getByText("50%", { exact: false }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("JyutPlay Standards, Chronological Gates, 50% Speed & Repetition", () => {
  test.skip(!TEST_EMAIL || !TEST_PASSWORD, "Requires E2E_USER_EMAIL and E2E_USER_PASSWORD");

  test("enforces scene & phrase gates, cycles 100%/75%/50% speed, unlocks Stage 2, and syncs via Supabase", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await signIn(page);

    // Home checks: CEFR/ACTFL standing, single Continue CTA, Scene 1 unlocked, Scene 2 locked
    await expect(page.getByTestId("current-standard-badge")).toContainText("CEFR Pre-A1");
    await expect(page.getByTestId("home-continue-btn")).toBeVisible();
    await expect(page.getByTestId("scene-card-1")).toHaveAttribute("data-locked", "false");
    await expect(page.getByTestId("scene-card-2")).toHaveAttribute("data-locked", "true");

    // Direct navigation to locked Scene 2 shows gate guard with Cert Test skip option
    await page.goto("/levels/2");
    await expect(page.getByTestId("scene-locked-gate")).toBeVisible();
    await expect(page.getByTestId("locked-scene-cert-btn")).toBeVisible();

    // Adaptive placement evaluation intro loads cleanly for first-time users
    await page.goto("/placement");
    await expect(page.getByTestId("placement-intro")).toBeVisible();
    await page.getByTestId("placement-start-btn").click();
    await expect(page.getByTestId("placement-session")).toBeVisible();
    await expect(page.getByTestId("placement-probe-badge")).toContainText("L3");

    // Scene 1 Explorer: clear mastery explanation, Stage 1 unlocked, Stage 2 locked
    await page.goto("/levels/1");
    await expect(page.getByTestId("mastery-explainer")).toContainText("0→5");
    await expect(page.getByTestId("take-cert-test-link")).toBeVisible();
    await expect(page.getByTestId("phrase-stage-1")).toHaveAttribute("data-unlocked", "true");
    await expect(page.getByTestId("phrase-stage-2")).toHaveAttribute("data-unlocked", "false");

    // Extra difficulty/speed/drill options stay neatly tucked inside the optional drawer
    await page.getByTestId("more-practice-toggle").click();
    await page.getByTestId("difficulty-intermediate").click();
    await expect(page.getByTestId("difficulty-intermediate")).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await page.getByTestId("difficulty-beginner").click();
    const speedBtn = page.getByTestId("slow-speed-btn");
    await expect(speedBtn).toHaveAttribute("data-speed", "1");
    await speedBtn.click();
    await expect(speedBtn).toHaveAttribute("data-speed", "0.75");
    await speedBtn.click();
    await expect(speedBtn).toHaveAttribute("data-speed", "0.5");
    await speedBtn.click();
    await expect(speedBtn).toHaveAttribute("data-speed", "1");

    // Repetition intensity toggle inside drawer works cleanly
    await page.getByTestId("rep-level-2").click();
    await expect(page.getByTestId("rep-level-2")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("rep-level-1").click();

    // Complete Stage 1 round -> unlocks Stage 2
    await page.goto("/levels/1/session?stage=1&reps=1");
    const container = page.getByTestId("session-container");
    await expect(container).toBeVisible();
    // Collapsible tone reference reveals English meanings on demand
    await page.getByTestId("session-tone-toggle").click();
    await expect(page.getByTestId("tone-tile-1")).toContainText("poem");
    await page.getByTestId("session-tone-toggle").click();

    for (let guard = 0; guard < 20; guard += 1) {
      if (await page.getByTestId("session-complete").isVisible()) break;
      const kind = await container.getAttribute("data-step-kind");

      if (kind === "intro") {
        await page.getByTestId("intro-continue-btn").click();
      } else if (
        kind === "listen-pick" ||
        kind === "pick-cantonese" ||
        kind === "dialogue-reply" ||
        kind === "tone-quiz"
      ) {
        if (kind === "dialogue-reply") {
          await expect(page.getByTestId("dialogue-english-prompt")).toBeVisible();
        }
        await page.locator('[data-correct="true"]').first().click();
        await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");
        // Verify sticky bottom Continue button is immediately inside viewport without scrolling
        const nextBtnBox = await page.getByTestId("next-step-btn").boundingBox();
        const vp = page.viewportSize();
        expect(nextBtnBox).not.toBeNull();
        expect(vp).not.toBeNull();
        expect(nextBtnBox!.y + nextBtnBox!.height).toBeLessThanOrEqual(vp!.height + 1);
        if (kind === "pick-cantonese") {
          await expect(page.locator('[data-testid^="option-english-"]').first()).toBeVisible();
        }
        await page.getByTestId("next-step-btn").click();
      } else if (kind === "match-pairs") {
        // Verify all match-pairs tiles share uniform height across both columns
        const allTiles = page.locator('[data-testid="match-pairs-grid"] button');
        const heights = await allTiles.evaluateAll((els) =>
          els.map((el) => Math.round(el.getBoundingClientRect().height))
        );
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);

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
    await expect(page.getByTestId("completion-mastery-box")).toBeVisible();
    await expect(page.getByTestId("stage-unlocked-banner")).toContainText("Stage 2 Unlocked");

    // Stage 2 is now unlocked in Scene 1 Explorer
    await page.goto("/levels/1");
    await expect(page.getByTestId("phrase-stage-2")).toHaveAttribute("data-unlocked", "true");

    // Extra Repetition track launches cleanly from More practice options drawer
    await page.getByTestId("more-practice-toggle").click();
    await page.getByTestId("start-repeat-drill").click();
    await expect(page.getByTestId("session-container")).toBeVisible();

    // Sign out redirects cleanly back to /login
    await page.goto("/");
    await page.getByTestId("profile-switcher-btn").click();
    await page.getByTestId("sign-out-btn").click();
    await expect(page).toHaveURL(/\/login/);
    expect(errors).toEqual([]);
  });
});
