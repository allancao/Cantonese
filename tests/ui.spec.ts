import { expect, test, type Page } from "@playwright/test";

async function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      // Ignore benign Supabase offline/network errors in offline CI environments
      const text = msg.text();
      if (!text.includes("supabase.co") && !text.includes("Failed to load resource")) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  return errors;
}

test.describe("JyutPlay Conversational Cantonese Platform", () => {
  test("home page renders scenes, passport, sound guide, and playable tone legend without overflow", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "JyutPlay" })).toBeVisible();
    await expect(page.getByTestId("passport-bar")).toBeVisible();
    await expect(page.getByTestId("scene-card-1")).toBeVisible();
    await expect(page.getByTestId("scene-card-6")).toBeVisible();

    // Open English speaker's Jyutping cheat sheet
    await page.getByTestId("sound-guide-toggle").click();
    await expect(page.getByText('like "y" in yes')).toBeVisible();

    // Script toggle on Home updates scene cards and stays single-line with >= 44px touch height
    const charToggle = page.getByTestId("script-toggle-characters");
    const charBox = await charToggle.boundingBox();
    expect(charBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(charBox?.height ?? 999).toBeLessThanOrEqual(52);
    await page.getByTestId("script-toggle-jyutping").click();
    await expect(page.getByTestId("scene-card-1")).toContainText("gin3 min6 tung4 uk1 kei2");

    // Tone legend tiles are interactive buttons
    await expect(page.getByTestId("tone-tile-1")).toBeVisible();
    await expect(page.getByTestId("tone-tile-6")).toBeVisible();
    await page.getByTestId("tone-tile-1").click();

    // Check zero horizontal overflow (critical for mobile iOS Safari!)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test("creating and switching learner profiles isolates progress cleanly", async ({ page }) => {
    await page.goto("/");

    // Default unified learner profile
    await expect(page.getByTestId("profile-switcher-btn")).toContainText("Learner");
    await expect(
      page.getByText("Learn real conversational Hong Kong Cantonese from English")
    ).toBeVisible();

    // Add a second profile and confirm switch
    await page.getByTestId("profile-switcher-btn").click();
    await expect(page.getByTestId("profile-drawer")).toBeVisible();
    await page.getByTestId("add-profile-btn").click();
    await page.getByTestId("new-profile-name").fill("Allan");
    await page.getByTestId("save-profile-btn").click();

    await expect(page.getByTestId("profile-switcher-btn")).toContainText("Allan");
  });

  test("scene explorer shows colloquial phrases, mini-dialogues, and script toggle works", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await page.goto("/levels/1");

    await expect(page.getByRole("heading", { name: "First Hello & Family" })).toBeVisible();
    await expect(page.getByTestId("start-play-mix")).toBeVisible();
    await expect(page.getByTestId("start-tone-lab")).toBeVisible();
    await expect(page.getByTestId("start-dictation-drill")).toBeVisible();

    // Colloquial Cantonese checks (baa4 baa1, maa4 maa1, sai3 lou2)
    await expect(page.getByTestId("phrase-btn-S1-011")).toContainText("baa4");
    await expect(page.getByTestId("phrase-btn-S1-011")).toContainText("baa1");
    await expect(page.getByTestId("phrase-btn-S1-015")).toContainText("細佬");

    // Tap phrase to play audio
    await page.getByTestId("phrase-btn-S1-001").click();

    // Script toggle switches to Jyutping-first cleanly
    await page.getByTestId("script-toggle-jyutping").click();
    await expect(page.getByTestId("script-toggle-jyutping")).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Mini-conversations preview is present
    await expect(page.getByText("Auntie Mei", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("completes an entire multi-modal Kid Play round end-to-end and unlocks Passport Stamp & XP", async ({
    page,
  }) => {
    const errors = await collectErrors(page);
    await page.goto("/levels/1/session");

    const container = page.getByTestId("session-container");
    await expect(container).toBeVisible();

    // Drive every step in the round dynamically until completion screen appears
    for (let guard = 0; guard < 15; guard += 1) {
      const doneVisible = await page.getByTestId("session-complete").isVisible();
      if (doneVisible) break;

      const kind = await container.getAttribute("data-step-kind");

      if (kind === "intro") {
        await page.getByTestId("intro-continue-btn").click();
        continue;
      }

      if (kind === "listen-pick" || kind === "pick-cantonese") {
        await page.locator('[data-correct="true"]').first().click();
        await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");
        await page.getByTestId("next-step-btn").click();
        continue;
      }

      if (kind === "match-pairs") {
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
        continue;
      }

      if (kind === "tile-build") {
        const tileBtns = page.locator('[data-testid^="tile-S"]');
        const count = await tileBtns.count();
        for (let i = 0; i < count; i += 1) {
          await tileBtns.nth(i).click();
        }
        await page.getByTestId("tile-check-btn").click();
        await expect(page.getByTestId("step-feedback")).toBeVisible();
        await page.getByTestId("next-step-btn").click();
        continue;
      }

      if (kind === "dialogue-reply") {
        await page.locator('[data-correct="true"]').first().click();
        await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");
        await page.getByTestId("next-step-btn").click();
        continue;
      }

      if (kind === "tone-quiz") {
        await page.locator('[data-correct="true"]').first().click();
        await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");
        await page.getByTestId("next-step-btn").click();
        continue;
      }

      if (kind === "speak") {
        await page.getByTestId("skip-speak-btn").click();
        continue;
      }
    }

    // Verify completion screen + newly unlocked Passport Stamp!
    await expect(page.getByTestId("session-complete")).toBeVisible();
    await expect(page.getByTestId("stamp-unlocked-banner")).toContainText("Family Heart");

    // Return home and confirm XP, streak, and stamp persisted!
    await page.getByRole("link", { name: "All scenes" }).click();
    await expect(page.getByTestId("stamp-1")).toHaveAttribute("data-earned", "true");
    await expect(page.getByTestId("streak-pill")).toContainText("1d");
    const xpText = await page.getByTestId("xp-pill").textContent();
    expect(Number(xpText?.replace(/[^0-9]/g, "") ?? 0)).toBeGreaterThanOrEqual(40);
    expect(errors).toEqual([]);
  });

  test("Tone Detective track and Dictation Drill grade tones accurately", async ({ page }) => {
    const errors = await collectErrors(page);

    // 1. Tone Detective track
    await page.goto("/levels/2/session?track=tones");
    await expect(page.getByTestId("session-container")).toHaveAttribute("data-step-kind", "tone-quiz");
    await page.locator('[data-correct="true"]').first().click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "correct");

    // 2. Dictation Drill track — verify partial tone feedback ("nei hou" missing tones)
    await page.goto("/levels/1/session?track=dictation");
    await expect(page.getByTestId("session-container")).toHaveAttribute("data-step-kind", "dictation");
    const input = page.getByTestId("dictation-input");
    // iOS anti-zoom check: computed font-size >= 16px
    const fontSize = await input.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);

    await input.fill("nei hou");
    await page.getByTestId("dictation-submit-btn").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-verdict", "partial");
    expect(errors).toEqual([]);
  });

  test("About and Sync pages render cleanly and validate sync codes", async ({ page }) => {
    const errors = await collectErrors(page);
    await page.goto("/about");
    await expect(page.getByRole("heading", { name: "How JyutPlay Works" })).toBeVisible();
    await expect(page.getByText("native-style audio", { exact: false })).toBeVisible();

    await page.goto("/sync");
    await expect(page.getByTestId("sync-code-display")).toBeVisible();
    const code = (await page.getByTestId("sync-code-display").textContent())?.trim() ?? "";
    expect(code).toMatch(/^[0-9a-f-]{36}$/i);

    await page.getByPlaceholder("paste the sync code here").fill("not-a-uuid");
    await page.getByRole("button", { name: "Sync with this code" }).click();
    await expect(page.getByTestId("sync-status")).toContainText("doesn't look like a sync code");
    expect(errors).toEqual([]);
  });
});
