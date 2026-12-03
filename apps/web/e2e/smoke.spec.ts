import { expect, test } from "@playwright/test";

test("la landing affiche l'accroche et mène à l'inscription", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Le monde entier, au prix le plus fou.");
  await page.getByRole("link", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/inscription$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Crée ton compte");
});

test("l'inscription valide le nom et le mot de passe avant tout appel", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill("lea@exemple.ch");
  await page.getByLabel("Mot de passe", { exact: false }).first().fill("court");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Indique ton nom.")).toBeVisible();
  await expect(page.getByText("Le mot de passe doit faire au moins 8 caractères.")).toBeVisible();
});

test("le lien magique exige un e-mail", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Recevoir un lien par e-mail" }).click();
  await expect(page.getByText("Indique d'abord ton e-mail, on y envoie le lien.")).toBeVisible();
});

test("le profil redirige vers la connexion sans session", async ({ page }) => {
  await page.goto("/app/profil");
  await expect(page).toHaveURL(/\/connexion\?suite=%2Fapp%2Fprofil$/);
});

test("/dev/ui montre les composants sans débordement horizontal", async ({ page }) => {
  await page.goto("/dev/ui");
  await expect(page.getByRole("heading", { name: "Cartes d'embarquement" })).toBeVisible();
  await expect(page.getByRole("meter", { name: "Deal Score" }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
