import { test, expect } from "@playwright/test";
test("three independent participant devices, preview, and finish during remix", async ({browser}) => {
  const base = process.env.ESTRO_JAM_TEST_URL;
  test.skip(!base, "Set ESTRO_JAM_TEST_URL to a configured test deployment.");
  test.setTimeout(120000);
  const contexts = await Promise.all(Array.from({length:4},()=>browser.newContext({baseURL:base})));
  try {
    const [host,...phones] = await Promise.all(contexts.map(c=>c.newPage()));
    await host.goto("/jam");
    await host.locator("#challenge").fill("TEST ONLY: If a river could join a workshop, what would it contribute?");
    await host.locator('input[value="5_min"]').check();
    await host.getByRole("button",{name:"Create Jam"}).click();
    await host.waitForURL(/\/jam\/[^/]+\/control/);
    const code=host.url().split("/").at(-2)!;
    await Promise.all(phones.map(async (p,i)=>{await p.goto("/join?code="+code);await p.locator("#nickname").fill("Test "+(i+1));await p.getByRole("button",{name:"Join",exact:true}).click();await p.waitForURL(/\/play$/);}));
    await host.getByRole("button",{name:"Start Jam",exact:true}).click();
    const ideas=["Seasonal flood memory","Fish as indicators","Repairable monitoring stations"];
    await Promise.all(phones.map(async (p,i)=>{await p.locator("textarea").fill(ideas[i]);await p.getByRole("button",{name:"Drop",exact:true}).click();await expect(p.getByText("Dropped",{exact:true})).toBeVisible({timeout:20000});}));
    await host.getByRole("link",{name:"Preview results"}).click();
    for(const idea of ideas) await expect(host.getByText(idea,{exact:true})).toBeVisible();
    await host.getByRole("link",{name:"Back to control"}).click();
    await host.getByRole("button",{name:"Continue",exact:true}).click();
    await phones[0].locator("textarea").fill("Combine observations with community flood diaries.");
    await phones[0].getByRole("button",{name:"Remix",exact:true}).click();
    await expect(phones[0].getByText("Remixed",{exact:true})).toBeVisible();
    host.once("dialog",d=>void d.accept());
    await host.getByRole("button",{name:"Finish & view results"}).click();
    await expect(host.getByText("Final results",{exact:true})).toBeVisible();
    await expect(host.getByText("Combine observations with community flood diaries.",{exact:true})).toBeVisible();
    for(const p of phones) await expect(p.getByText("Jam complete.",{exact:true})).toBeVisible({timeout:25000});
  } finally {await Promise.all(contexts.map(c=>c.close()));}
});
