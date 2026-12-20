const assert = require("node:assert/strict");
const { test } = require("node:test");
const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const executablePath = process.env.FREELENS_EXECUTABLE;

test("Freelens installs the extension and persists URL CRUD and pinned state", { skip: !executablePath, timeout: 120_000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "freelens-bookmarks-test-"));
  await fs.mkdir(path.join(directory, "Freelens"), {recursive:true});
  await fs.writeFile(path.join(directory,"Freelens/lens-user-store.json"), JSON.stringify({
    __internal__:{migrations:{version:"0.1.0"}}, preferences:{syncKubeconfigEntries:[]}
  }));
  const storeFile = path.join(directory, "Freelens/extension-store/freelens-bookmarks-local/bookmarks.json");
  await fs.mkdir(path.dirname(storeFile), { recursive: true });
  const legacy = { id: "legacy", name: "Legacy link", pinned: false,
    target: { type: "url", url: "https://example.org/path?token=fixture-only" } };
  await fs.writeFile(storeFile, JSON.stringify({ schemaVersion: 1, manualOrder: true, bookmarks: [legacy] }));
  let app;
  let page;
  const errors = [];
  const hostLogs = [];
  const launch = async () => {
    app = await electron.launch({
      executablePath,
      args: [`--user-data-dir=${path.join(directory, "chromium")}`],
      env: { ...process.env, HOME: directory, KUBECONFIG: path.join(directory, "no-kubeconfig"), FREELENS_INTEGRATION_TESTING_DIR: directory },
      timeout: 45_000,
    });
    app.process().stdout?.on("data", (data) => hostLogs.push(String(data)));
    app.process().stderr?.on("data", (data) => hostLogs.push(String(data)));
    await app.firstWindow();
    page = app.windows().find((window) => window.url().startsWith("https://renderer.freelens.app:"))
      ?? await app.waitForEvent("window", { predicate: async (window) => {
        await window.waitForURL("https://renderer.freelens.app:*/**");
        return true;
      }, timeout: 30_000 });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") hostLogs.push(message.text());
    });
    await page.waitForLoadState("domcontentloaded");
    await page.locator("body").filter({ hasText: /Freelens|Catalog|Welcome/ }).waitFor();
  };
  try {
    await launch();
    await app.evaluate(({ Menu }) => {
      const find = (menu) => {
        for (const item of menu?.items ?? []) {
          if (/^extensions(?:\.{3}|…)?$/i.test(item.label.replaceAll("&", ""))) return item;
          const nested = find(item.submenu);
          if (nested) return nested;
        }
      };
      const item = find(Menu.getApplicationMenu());
      if (!item) throw new Error("Extensions menu item was not found");
      item.click();
    });
    const installField = page.getByPlaceholder(/extension|package|path|name/i).first();
    if (process.env.FREELENS_PREVIOUS_PACKAGE) {
      assert.ok(process.env.FREELENS_EXTENSION_PACKAGE, "An upgrade test requires both package paths");
      await installField.fill(process.env.FREELENS_PREVIOUS_PACKAGE);
      await page.getByRole("button", { name: /^Install$/i }).click();
      await page.getByText("Enabled", { exact: true }).waitFor({ timeout: 20_000 });
    }
    await installField.fill(process.env.FREELENS_EXTENSION_PACKAGE ?? path.resolve(__dirname, ".."));
    await page.getByRole("button", { name: /^Install$/i }).click();
    if (!process.env.FREELENS_EXTENSION_PACKAGE) await page.getByRole("button", { name: /^Install$/i }).nth(1).click();
    if (process.env.FREELENS_PREVIOUS_PACKAGE) {
      await page.getByRole("button", { name: "Replace", exact: true }).click();
      await page.getByText(require("../package.json").version, { exact: true }).waitFor({ timeout: 20_000 });
    }
    await page.getByText("Enabled", { exact: true }).waitFor({ timeout: 20_000 });
    await page.getByText("close", { exact: true }).first().click();
    await installField.waitFor({ state: "hidden" });
    const notifications = page.locator(".Notifications").getByText("close", { exact: true });
    while (await notifications.count()) await notifications.first().click();
    const topBarButton = page.getByRole("button", { name: "Open bookmarks", exact: true });
    await topBarButton.waitFor();
    const buttonStyle = await topBarButton.evaluate((element) => {
      const style = getComputedStyle(element);
      return { opacity: style.opacity, color: style.color, background: style.backgroundColor, native: element.classList.contains("Button") };
    });
    assert.equal(buttonStyle.native, true);
    assert.equal(buttonStyle.opacity, "1");
    assert.notEqual(buttonStyle.color, "rgba(0, 0, 0, 0)");
    assert.notEqual(buttonStyle.background, "rgba(0, 0, 0, 0)");
    await page.screenshot({ path: path.join(directory, "topbar.png") });
    await topBarButton.click();
    await page.getByRole("heading", { name: "Bookmarks", exact: true }).waitFor({ timeout: 20_000 });
    const save = page.getByRole("button", { name: "Save", exact: true });
    const urlField = page.getByLabel("URL", { exact: true });
    const search = page.getByRole("searchbox", { name: "Search bookmarks" });
    await page.getByText("https://example.org/…", { exact: true }).waitFor({ timeout: 5000 });
    assert.equal((await page.locator("body").innerText()).includes("fixture-only"), false);
    await search.fill("fixture-only");
    await page.getByText("No bookmarks", { exact: true }).waitFor();
    await search.fill("");
    await page.getByRole("button", { name: "Edit Legacy link" }).click();
    assert.equal(await urlField.inputValue(), "");
    assert.equal(await urlField.getAttribute("placeholder"), "https://example.org/…");
    await page.getByLabel("Name", { exact: true }).fill("Hidden link");
    await save.click();
    await page.getByRole("button", { name: "Edit Hidden link" }).click();
    await urlField.fill("https://example.org/#/return?access_token=demo");
    assert.equal(await save.isDisabled(), true);
    await urlField.fill("https://example.org/clean");
    await save.click();
    await page.getByText("https://example.org/clean", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Remove Hidden link" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByText("No bookmarks", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Add URL" }).click();
    await page.getByLabel("Name", { exact: true }).fill("QA bookmark");
    await page.getByLabel("URL", { exact: true }).fill("javascript:alert(1)");
    assert.equal(await page.getByRole("button", { name: "Save", exact: true }).isDisabled(), true);
    await page.getByLabel("URL", { exact: true }).fill("https://example.com/?token=demo");
    const warning = page.getByText(/This URL may contain credentials/);
    await warning.waitFor({timeout:5000});
    assert.equal(await save.isDisabled(), true);
    assert.equal(await urlField.getAttribute("type"), "password");
    await urlField.press("Enter");
    assert.equal(await warning.isVisible(), true);
    await page.getByLabel("URL", { exact: true }).fill("https://example.com/bookmarks-qa");
    await warning.waitFor({state:"hidden",timeout:5000});
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "QA bookmark", exact: true }).waitFor();
    await page.getByRole("button", { name: "Pin bookmark", exact: true }).click();
    await page.getByRole("button", { name: "Unpin bookmark", exact: true }).waitFor();
    await page.getByRole("button", { name: "Edit QA bookmark", exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill("Renamed bookmark");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Renamed bookmark", exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "Search bookmarks" }).fill("not-a-bookmark");
    await page.getByText("No bookmarks", { exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "Search bookmarks" }).fill("RENAMED");
    await page.getByRole("button", { name: "Renamed bookmark", exact: true }).waitFor();
    await page.getByRole("searchbox", { name: "Search bookmarks" }).fill("");
    await page.getByRole("checkbox", { name: "Pinned", exact: true }).check();
    await page.getByRole("button", { name: "Renamed bookmark", exact: true }).waitFor();
    await page.getByRole("checkbox", { name: "Pinned", exact: true }).uncheck();
    const rows = () => page.locator(".freelens-bookmarks .row");
    const names = () => rows().locator(".name").allTextContents();
    for (const name of ["Alpha", "Zulu"]) {
      await page.getByRole("button", {name:"Add URL"}).click();
      await page.getByLabel("Name",{exact:true}).fill(name);
      await page.getByLabel("URL",{exact:true}).fill("https://example.com/"+name);
      await page.getByRole("button",{name:"Save",exact:true}).click();
      await page.getByRole("button",{name,exact:true}).waitFor();
    }
    const grip = (name) => page.getByRole("button",{name:"Reorder "+name,exact:true});
    await grip("Zulu").dragTo(rows().nth(1));
    await rows().nth(1).locator(".name").filter({hasText:"Zulu"}).waitFor({timeout:4000});
    assert.deepEqual(await names(),["Renamed bookmark","Zulu","Alpha"]);
    await grip("Zulu").dragTo(rows().first());
    assert.deepEqual(await names(),["Renamed bookmark","Zulu","Alpha"]);
    await grip("Zulu").press("ArrowDown");
    await rows().last().locator(".name").filter({hasText:"Zulu"}).waitFor({timeout:4000});
    await grip("Zulu").press("ArrowUp");
    await rows().nth(1).locator(".name").filter({hasText:"Zulu"}).waitFor({timeout:4000});
    await page.screenshot({ path: path.join(directory, "desktop.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator(".freelens-bookmarks.page").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
    await page.screenshot({ path: path.join(directory, "mobile.png") });
    await app.close();
    app = undefined;
    await launch();
    await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
    await page.getByRole("button", { name: "Renamed bookmark", exact: true }).waitFor({ timeout: 20_000 });
    await page.getByRole("button", { name: "Unpin bookmark", exact: true }).waitFor();
    assert.deepEqual(await names(),["Renamed bookmark","Zulu","Alpha"]);
    for (const name of ["Alpha","Zulu"]) {
      await page.getByRole("button",{name:"Remove "+name,exact:true}).click();
      await page.getByRole("button",{name:"Remove",exact:true}).click();
      await grip(name).waitFor({state:"hidden"});
    }
    await page.getByRole("button", { name: "Remove Renamed bookmark", exact: true }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByText("No bookmarks", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(`Desktop test evidence: ${directory}`);
  } catch (error) {
    console.error("Desktop failure:", error);
    console.error("Host errors:", hostLogs.filter((line) => /error|bookmarks/i.test(line)).join("\n").slice(-16000));
    if (app) console.error("Open windows:", app.windows().map((window) => window.url()));
    if (page && !page.isClosed()) {
      console.error((await page.locator("body").innerText()).slice(0, 6000));
      await page.screenshot({ path: path.join(directory, "failure.png") }).catch(() => {});
    }
    throw error;
  } finally {
    if (app) await app.close();
  }
});
