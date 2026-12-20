const assert = require("node:assert/strict");
const { test } = require("node:test");
const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const executablePath = process.env.FREELENS_EXECUTABLE;

test("Pod Search opens native Pods from the top bar and sidebar on a loopback fixture", { skip: !executablePath, timeout: 120_000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "freelens-bookmarks-test-"));
  const server = require('node:http').createServer((req,res)=>{
    const u = new URL(req.url,'http://localhost'), p=u.pathname;
    console.log(req.method,p);
    const meta=(name,namespace)=>({name,namespace,uid:(namespace||'')+name,resourceVersion:'1',creationTimestamp:new Date().toISOString()});
    const namespaces=['default','migration'];
    const pods=namespaces.flatMap(ns=>['profile-service-abc-123','profile-service-abc-456','payment-service-abc-000','other-profile-service-abc-777'].map(name=>({apiVersion:'v1',kind:'Pod',metadata:{...meta(name,ns),labels:{'pod-template-hash':'abc'},ownerReferences:[{kind:'ReplicaSet',apiVersion:'apps/v1',controller:true,name:name.slice(0,-4),uid:'rs-'+name.slice(0,-4)}]},spec:{containers:[{name:'app',image:'demo'}]},status:{phase:'Running',containerStatuses:[{name:'app',ready:true,restartCount:0,state:{running:{}}}]}})));
    let data={kind:'List',apiVersion:'v1',metadata:{resourceVersion:'1'},items:[]};
    if(p==='/version')data={major:'1',minor:'32',gitVersion:'v1.32.0',platform:'linux/amd64'};
    if(p==='/api')data={kind:'APIVersions',versions:['v1']};
    if(p==='/apis')data={kind:'APIGroupList',groups:[]};
    if(p==='/api/v1')data={kind:'APIResourceList',groupVersion:'v1',resources:['pods','namespaces','nodes','events'].map(name=>({name,kind:name[0].toUpperCase()+name.slice(1,-1),namespaced:['pods','events'].includes(name),verbs:['list','get','watch']}))};
    if(p.endsWith('reviews'))data={status:{allowed:true,resourceRules:[{verbs:['*'],resources:['*'],apiGroups:['*']}],nonResourceRules:[]}};
    if(p==='/api/v1/namespaces')Object.assign(data,{kind:'NamespaceList',items:namespaces.map(name=>({kind:'Namespace',apiVersion:'v1',metadata:meta(name),status:{phase:'Active'}}))});
    if(p.endsWith('/pods'))Object.assign(data,{kind:'PodList',items:pods.filter(x=>!p.includes('namespaces/')||p.includes('/'+x.metadata.namespace+'/'))});
    const pod = pods.find(item => p === `/api/v1/namespaces/${item.metadata.namespace}/pods/${item.metadata.name}`);
    if (pod) data = pod;
    res.writeHead(200,{'Content-Type':'application/json'});
    if(u.searchParams.has('watch'))return res.flushHeaders();
    res.end(JSON.stringify(data));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  await fs.mkdir(path.join(directory,'.kube'),{recursive:true});
  await fs.writeFile(path.join(directory,'.kube/config'),JSON.stringify({kind:'Config',apiVersion:'v1',clusters:[{name:'demo',cluster:{server:'http://127.0.0.1:'+server.address().port}}],users:[{name:'demo',user:{token:'demo'}}],contexts:[{name:'demo',context:{cluster:'demo',user:'demo'}}],'current-context':'demo'}));
  console.log(directory);
  await fs.mkdir(path.join(directory,'Freelens'),{recursive:true});
  await fs.writeFile(path.join(directory,'Freelens/lens-user-store.json'),JSON.stringify({__internal__:{migrations:{version:'0.1.0'}},preferences:{syncKubeconfigEntries:[{filePath:path.join(directory,'.kube/config')}]}}));
  let app;
  let page;
  const errors = [];
  const hostLogs = [];
  const launch = async () => {
    app = await electron.launch({
      executablePath,
      args: [`--user-data-dir=${path.join(directory, "chromium")}`],
      env: { ...process.env, HOME: directory, KUBECONFIG: path.join(directory, ".kube/config"), FREELENS_INTEGRATION_TESTING_DIR: directory },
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
    await installField.fill(process.env.FREELENS_EXTENSION_PACKAGE ?? path.resolve(__dirname, ".."));
    await page.getByRole("button", { name: /^Install$/i }).click();
    if (!process.env.FREELENS_EXTENSION_PACKAGE) await page.getByRole("button", { name: /^Install$/i }).nth(1).click();
    await page.getByText("Enabled", { exact: true }).waitFor({ timeout: 20_000 });
    await page.getByText("close", { exact: true }).first().click();
    await installField.waitFor({ state: "hidden" });
    for (const close of await page.locator(".Notifications").getByText("close", { exact: true }).all()) await close.click();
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
    page.setDefaultTimeout(6000);
    await page.getByRole("button",{name:"Add Pod Search"}).click();
    await page.locator(".editor select").waitFor(); assert.deepEqual(await page.locator(".editor select").locator("option").allTextContents(),["demo"]);
    for(const [name,value] of [['Name','Profile'],['Namespace','migration'],['Service name','profile-service']])await page.getByLabel(name,{exact:true}).fill(value);
    await page.getByRole('button',{name:'Save',exact:true}).click();
    await page.getByRole('button',{name:'Profile',exact:true}).click();
    await page.waitForTimeout(5500);
    for(const f of page.frames())console.log('FRAME',f.url(),(await f.locator('body').innerText()).slice(-1000));
    await page.screenshot({path:path.join(directory, "pods.png")});
    const frame=page.frames().find(f=>f.url().includes('/pods'));
    assert.ok(frame);
    const body=await frame.locator('body').innerText();
    assert.match(body,/profile-service-abc-123/);
    assert.match(body,/profile-service-abc-456/);
    assert.doesNotMatch(body,/payment-service-abc/);
    assert.match(body,/Namespace: migration/);
    assert.doesNotMatch(body,/\ndefault\n/);
    assert.match(body,/other-profile-service-abc-777/);
    const input=frame.locator('input:visible');
    console.log('INPUTS',await input.evaluateAll(xs=>xs.map(x=>[x.placeholder,x.value])));
    const search=frame.getByPlaceholder('Search Pods...');
    await search.fill('payment-service-');
    await frame.getByText('payment-service-abc-000',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Open bookmarks',exact:true}).click();
    await page.getByRole('button',{name:'Profile',exact:true}).click();
    await page.waitForTimeout(1300);
    console.log('REOPEN',frame.url(),await search.inputValue());
    assert.equal(await search.inputValue(),'profile-service-');
    await search.fill("payment-service-");
    await frame.getByText('payment-service-abc-000',{exact:true}).waitFor();
    await frame.getByText("Bookmarks",{exact:true}).first().click();
    await frame.getByRole('button',{name:'Profile',exact:true}).click();
    await page.waitForTimeout(1100);
    console.log('SIDEBAR',frame.url(),await search.inputValue());
    assert.equal(await search.inputValue(),'profile-service-');
    await frame.getByText("profile-service-abc-123",{exact:true}).click({button:"right"});
    const action=frame.getByText(/Add Pod Search Bookmark$/);
    await action.waitFor();
    assert.equal(await frame.getByText(/Bookmark\.\.\.$/).count(), 0);
    await page.waitForTimeout(350);
    await page.screenshot({path:path.join(directory, "menu.png")});
    await action.click();
    const field=name=>frame.getByLabel(name,{exact:true});
    await field("Service name").waitFor();
    assert.equal(await field("Service name").inputValue(),"profile-service");
    assert.equal(await field("Namespace").inputValue(),"migration");
    assert.equal(await field("Name").inputValue(),"profile-service");
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(directory, "form.png")});
    await field("Name").fill("Edited search");
    await field("Namespace").fill("default");
    await field("Service name").fill("payment-service");
    await frame.getByRole("button",{name:"Save",exact:true}).click();
    await field("Service name").waitFor({state:"hidden"});
    await frame.getByText("Bookmarks",{exact:true}).first().click();
    await frame.getByRole("button",{name:"Edited search",exact:true}).click();
    await frame.getByText("payment-service-abc-000",{exact:true}).waitFor();
    await frame.getByText("Namespace: default",{exact:true}).waitFor();
    assert.equal(await search.inputValue(),"payment-service-");
    assert.equal(await frame.getByText("profile-service-abc-123",{exact:true}).count(),0);
    await frame.getByText("payment-service-abc-000", {exact: true}).click();
    await frame.getByText("Termination Grace Period", { exact: true }).waitFor();
    assert.equal(await frame.locator('[aria-label="Bookmark resource"]').count(), 0);
    assert.ok(await page.getByRole("button", { name: "Open bookmarks", exact: true }).isVisible());
    await page.screenshot({path: path.join(directory, "pod-details.png")});
    console.log("Pod context menu, prefill, edit, save and reopen passed");
    console.log(`Pod Search test evidence: ${directory}`);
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
    server.closeAllConnections(); server.close(); if (app) await app.close();
  }
});
