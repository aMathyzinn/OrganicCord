import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route(/https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/(stickers|attachments)\//, (route) => route.fulfill({
    contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" rx="24" fill="#5865f2"/><circle cx="80" cy="80" r="40" fill="#fff"/></svg>',
  }));
  await page.goto("/tests/browser/fixture.html");
  await expect(page.getByRole("textbox", { name: "Mensagem", exact: true })).toBeVisible();
});

test("renders nested Components V2, protects spoilers and avoids duplicated attachments", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.evaluate(() => (window as any).__fixture.richMessage());
  const row = page.locator('[data-message-row="100000000000001005"]');
  await expect(row.getByRole("heading", { name: "Components V2 ready" })).toBeVisible();
  await expect(row.getByText("Formatted message")).toBeVisible();
  await expect(row.locator(".message-component-container")).toHaveCount(1);
  await expect(row.getByText("[mensagem vazia]", { exact: true })).toHaveCount(0);
  await expect(row.getByText("Hidden secret")).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Baixar photo.png" })).toHaveCount(1);
  await expect(row.getByRole("button", { name: "Disabled action" })).toBeDisabled();
  await expect(row.getByText("Componente ainda não suportado (tipo 99)")).toBeVisible();
  await row.getByRole("button", { name: "Interact", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__fixture.state().interactions)).toMatchObject([{ applicationId: "987654321098765432", messageFlags: 32768, componentType: 2 }]);
  await row.getByRole("button", { name: "Mostrar spoiler" }).click();
  await expect(row.getByText("Hidden secret")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 760 });
  await expect(row.getByText("Formatted message")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await row.locator(".message-component-container").first().evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "test-results/components-v2-mobile.png" });
  expect(errors).toEqual([]);
});

test("displays all four sticker formats without an empty message label", async ({ page }) => {
  await page.evaluate(() => (window as any).__fixture.stickerMessage());
  const row = page.locator('[data-message-row="100000000000001006"]');
  for (const name of ["Wave sticker", "Animated sticker", "Lottie sticker", "GIF sticker"]) {
    await expect(row.getByRole("img", { name: `Sticker: ${name}`, exact: true })).toBeVisible();
  }
  await expect(row.locator("[data-lottie] canvas")).toHaveCount(1);
  await expect.poll(() => row.locator("[data-lottie] canvas").evaluate((node: HTMLCanvasElement) => {
    const context = node.getContext("2d");
    return context?.getImageData(Math.floor(node.width / 2), Math.floor(node.height / 2), 1, 1).data[3];
  })).toBe(255);
  await expect(row.getByText("[mensagem vazia]", { exact: true })).toHaveCount(0);
});

test("selects and sends a sticker without text through the message API wrapper", async ({ page }) => {
  await page.getByRole("button", { name: "Stickers", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unavailable sticker:", exact: false })).toBeDisabled();
  await page.getByRole("textbox", { name: "Pesquisar stickers" }).fill("wave");
  await page.getByRole("button", { name: "Wave sticker", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remover sticker" })).toBeVisible();
  await page.getByRole("textbox", { name: "Mensagem", exact: true }).press("Enter");
  await expect.poll(() => page.evaluate(() => (window as any).__fixture.state().stickerRequests)).toMatchObject([{ content: "", stickerIds: ["123123123123123123"] }]);
  await expect(page.getByRole("button", { name: "Remover sticker" })).toHaveCount(0);
});

test("retains text and sticker after failure, retries, and clears selection on navigation", async ({ page }) => {
  await page.getByRole("button", { name: "Stickers", exact: true }).click();
  await page.getByRole("button", { name: "Wave sticker", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Mensagem", exact: true });
  await editor.fill("With sticker");
  await page.evaluate(() => (window as any).__fixture.failSend());
  await editor.press("Enter");
  await expect.poll(() => page.evaluate(() => (window as any).__fixture.state().stickerRequests.length)).toBe(1);
  await expect(page.getByRole("button", { name: "Remover sticker" })).toBeVisible();
  await expect(editor).toHaveText("With sticker");
  await editor.press("Enter");
  await expect.poll(() => page.evaluate(() => (window as any).__fixture.state().stickerRequests.length)).toBe(2);
  await expect(editor).toBeEmpty();
  await page.getByRole("button", { name: "Stickers", exact: true }).click();
  await page.getByRole("button", { name: "Wave sticker", exact: true }).click();
  await page.getByRole("button", { name: "Trocar conversa" }).click();
  await expect(page.getByRole("button", { name: "Remover sticker" })).toHaveCount(0);
});

test("provides an empty catalog state and media error fallback", async ({ page }) => {
  await page.route("**/stickers/123123123123123123.png", (route) => route.abort());
  await page.evaluate(() => (window as any).__fixture.stickerMessage());
  await expect(page.getByText("Sticker indisponível: Wave sticker")).toBeVisible();
  await page.getByRole("button", { name: "Stickers", exact: true }).click();
  await page.getByRole("combobox", { name: "Origem dos stickers" }).selectOption("packs");
  await expect(page.getByText("Nenhum sticker encontrado nesta origem.")).toBeVisible();
});

test("retries a catalog failure and respects reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Stickers", exact: true }).click();
  await page.evaluate(() => (window as any).__fixture.failCatalog());
  await page.getByRole("combobox", { name: "Origem dos stickers" }).selectOption("packs");
  await expect(page.getByRole("alert")).toContainText("Não foi possível carregar os stickers.");
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText("Nenhum sticker encontrado nesta origem.")).toBeVisible();
  await page.getByRole("combobox", { name: "Origem dos stickers" }).selectOption("guild");
  await expect(page.getByRole("button", { name: "Wave sticker", exact: true }).locator("canvas")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.getByRole("button", { name: "Wave sticker", exact: true }).locator("img")).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByRole("button", { name: "Wave sticker", exact: true }).locator("canvas")).toBeVisible();
  await page.screenshot({ path: "test-results/sticker-picker.png" });
});
