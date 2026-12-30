import { chromium } from "playwright-core";
import parse from "./abyss-parse";

const root="https://forum.netmarble.com/raven2/";
export async function collect(){
  const linux = process.platform==="linux";
  const binary = linux ? (await import("@sparticuz/chromium")).default : null;
  const browser=await chromium.launch(binary ? {
    args:binary.args, executablePath:await binary.executablePath(),headless:true
  } : {channel:"chrome",headless:true});
  const timer=setTimeout(()=>{void browser.close().catch(()=>{})},75000);
  try {
    const context=await browser.newContext({locale:"ko-KR",timezoneId:"Asia/Seoul",serviceWorkers:"block"});
    await context.route("**/*",route=>{
      const r=route.request();
      const u=new URL(r.url());
      if(u.protocol!=="https:" || !/(^|\.)netmarble\.(com|net)$/.test(u.hostname) ||
        ["image","font","media"].includes(r.resourceType())) return route.abort();
      return route.continue();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(16000);
    await page.goto(root+"list/41/1",{waitUntil:"domcontentloaded"});
    const links=page.locator("a").filter({hasText:/어비스.*2층.*5층.*매칭/});
    await links.nth(1).waitFor();
    const urls=await links.evaluateAll(as=>[...new Set(as.map(a=>(a as HTMLAnchorElement).href))]
      .filter(u=>/^https:\/\/forum\.netmarble\.com\/raven2\/view\/41\/\d+$/.test(u)).slice(0,3));
    const rows: ReturnType<typeof parse>[]=[];
    for (const url of urls){
      await page.goto(url,{waitUntil:"domcontentloaded"});
      await page.locator("table").filter({hasText:"럭스"}).first().waitFor();
      const raw=await page.evaluate(()=>({
        url:location.href,
        lines:document.body.innerText.split("\n").map(x=>x.trim()).filter(x=>/매칭 기간|점검 후|주차 어비스/.test(x)),
        tables:[...document.querySelectorAll("table")].filter(t=>t.offsetWidth)
          .map(t=>[...t.rows].map(r=>[...r.cells].map(c=>c.innerText.trim())))
      }));
      rows.push(parse(raw));
    }
    rows.sort((a,b)=>a.two[0].localeCompare(b.two[0]));
    const today=new Date(Date.now()+32400000).toISOString().slice(0,10);
    if(rows.length<2 || rows.some((n,i)=>i && rows[i-1].two[1]!==n.two[0]) ||
       !rows.some(n=>n.two[0]<=today && today<n.two[1])) throw Error("Check official dates");
    return rows;
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
