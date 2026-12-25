// Mounted only on the sponsor loopback fixture. Exercise the actual picker, actions and storage bytes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { swipe } from "./dialog-scroll.browser.mjs";

const cap = 2 * 1024 * 1024;
const fixture = (name,mimeType,buffer) => ({name,mimeType,buffer});

async function samples() {
  const width=2400, height=1200;
  const mark=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1200">
    <rect x="140" y="100" width="2120" height="1000" rx="200" fill="#103956"/>
    <path d="M620 860 950 290h190L810 860zm320 0 330-570h190l-330 570z" fill="#eec96a"/>
    <path d="M1290 860 1610 290h190l-320 570z" fill="#fff"/></svg>`);
  const png=await sharp(mark).png({compressionLevel:0}).toBuffer();
  // Deterministic high-entropy image data exercises real encoders, not padded small files.
  const rgb=Buffer.alloc(width*height*3);
  let n=1;
  for(let i=0;i<rgb.length;i++) {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    rgb[i]=n>>>24;
  }
  const pixels=()=>sharp(rgb,{raw:{width,height,channels:3}});
  const jpeg=await pixels().withMetadata({orientation:6}).jpeg({quality:100,chromaSubsampling:"4:4:4"}).toBuffer();
  const webp=await pixels().ensureAlpha().composite([{input:mark,blend:"dest-in"}]).webp({lossless:true}).toBuffer();
  const large=[fixture("summit.png","image/png",png),fixture("turned.jpg","image/jpeg",jpeg),fixture("contrast.webp","image/webp",webp)];
  for (const f of large) assert(f.buffer.length>cap && f.buffer.length<=8*cap);
  const small=[];
  for (const type of ["png","jpeg","webp"]) {
    small.push(fixture("mini."+type,"image/"+type,await sharp(mark).resize(240).toFormat(type).toBuffer()));
  }
  small.push(fixture("vector.svg","image/svg+xml",mark));
  const compact=fixture("compact.png","image/png",await sharp(mark).resize(1100).png({compressionLevel:0}).toBuffer());
  assert(compact.buffer.length>cap);
  return {large,small,compact};
}

async function checkBytes(record,source,digest,optimized) {
  const {body,type,path}=record;
  assert.equal(createHash("sha256").update(body).digest("hex"),digest);
  assert(body.length>0 && body.length<=cap);
  if (!optimized) {
    assert.equal(type,source.mimeType);
    assert(body.equals(source.buffer));
  }
  const {width,height,format,hasAlpha}=await sharp(body).metadata();
  assert.equal(type,format==="svg"?"image/svg+xml":"image/"+format);
  assert(path.endsWith("."+(format==="jpeg"?"jpg":format)));
  if (optimized) {
    const rotated=source.mimeType==="image/jpeg";
    const original=await sharp(source.buffer).metadata();
    const ratio=original.width/original.height;
    assert.equal(rotated?height/width:width/height,ratio);
    assert(Math.max(width,height)<=Math.min(1600,original.width));
    if (source.name==="compact.png") assert.deepEqual([width,height],[1100,550]);
    if (!rotated) {
      assert(hasAlpha);
      const rgba=await sharp(body).ensureAlpha().raw().toBuffer();
      assert.equal(rgba[3],0);
      assert.equal(rgba[(Math.floor(height/2)*width+Math.floor(width/2))*4+3],255);
    }
  }
  console.log("PASS",source.name,source.buffer.length,"=>",type,body.length,width,height,"alpha",hasAlpha);
}

export async function checkLogos({p,ctx,editor,rows,add,expectDialog,capture,choose,uploads,writes,failUpload}) {
  const cdp=await ctx.newCDPSession(p);
  const {large,small,compact}=await samples();
  const name=editor.getByRole("textbox").first(), manual=editor.getByRole("textbox").last();
  const picker=editor.locator("input[type=file]"), submit=editor.locator("[type=submit]");
  const preview=editor.locator(".sp-preview img"), feedback=editor.getByRole("status");
  const ready=async()=>{
    await editor.locator("[type=submit]:enabled").waitFor();
    await preview.evaluate(img=>img.decode());
    assert.match(await preview.getAttribute("src"),/^blob:/);
  };
  const open=async(edit=false)=>{
    await rows.first().locator(".sp-edit:enabled").waitFor();
    if (edit) await rows.first().locator(".sp-edit").click();
    else await add();
    await editor.waitFor();
    if (!edit) await name.fill("Summit Studio");
  };
  const send=async(source,optimized)=>{
    const hash=await preview.evaluate(async img=>{
      const bytes=await (await fetch(img.src)).arrayBuffer();
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
    });
    const before=[uploads.length,writes.length];
    await submit.click();
    await editor.locator("form").evaluate(form=>form.requestSubmit());
    await editor.waitFor({state:"detached"});
    assert.deepEqual([uploads.length,writes.length],before.map(n=>n+1));
    await checkBytes(uploads.at(-1),source,hash,optimized);
    assert(writes.at(-1).body.logo_url.endsWith(uploads.at(-1).path.replace("/object/","/object/public/")));
  };
  const manualUrl="/team-logos/ksw-lc.png";
  await p.evaluate(()=>{
    const urls=new Set();
    const create=URL.createObjectURL.bind(URL), revoke=URL.revokeObjectURL.bind(URL);
    URL.createObjectURL=file=>{const url=create(file);urls.add(url);return url;};
    URL.revokeObjectURL=url=>{urls.delete(url);revoke(url);};
    window.fixtureUrls=urls;
  });
  for (const [width,height] of [[390,844],[1280,650]]) {
    const touch=width===390;
    await p.setViewportSize({width,height});
    await cdp.send("Emulation.setTouchEmulationEnabled",{enabled:touch});
    if (!touch) await choose("en");
    for (const edit of [false,true]) {
      await open(edit);
      await manual.fill(manualUrl);
      await picker.setInputFiles(large[0]);
      await ready();
      const label=await feedback.innerText();
      assert.match(label,touch?/ปรับขนาดแล้ว/:/Optimized/);
      assert.match(label,/PNG.*MiB.*→.*PNG.*KiB/);
      await editor.locator("h2").click();
      const scroll=editor.locator(".sp-body");
      const root=await p.evaluate(()=>scrollY);
      for(let i=0;i<6 && await scroll.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight>1);i++){
        await swipe(p,cdp,touch,await scroll.boundingBox());
      }
      assert(await editor.evaluate(el=>{
        const rect=s=>el.querySelector(s).getBoundingClientRect();
        return rect(".sp-settings").bottom<=rect("footer").top && rect("header").top>=0 &&
          rect("footer").bottom<=innerHeight && el.scrollWidth<=el.clientWidth;
      }));
      assert.equal(await p.evaluate(()=>scrollY),root);
      await capture((touch?"mobile":"desktop")+(edit?"-edit":"-add"));
      if (edit || touch) {
        await send(large[0],true);
        assert.equal(writes.at(-1).method,edit?"PATCH":"POST");
      }
      else await expectDialog(()=>p.keyboard.press("Escape"),true);
      await p.waitForFunction(()=>window.fixtureUrls.size===0);
    }
  }

  for (const file of [...large.slice(1),compact,...small]) {
    await open(true);
    await picker.setInputFiles(file);
    await ready();
    await send(file,file.buffer.length>cap);
  }
  await open();
  await manual.fill(manualUrl);
  // Simulate a PNG-only encoder: the first real output is still too large, so reduce dimensions.
  await p.evaluate(()=>{
    const encode=HTMLCanvasElement.prototype.toBlob;
    window.encodedSizes=[];
    HTMLCanvasElement.prototype.toBlob=function(callback){
      encode.call(this,blob=>{window.encodedSizes.push(blob.size);callback(blob);},"image/png");
    };
    window.restoreEncoder=()=>{HTMLCanvasElement.prototype.toBlob=encode;};
  });
  await picker.setInputFiles(large[2]);
  await ready();
  const sizes=await p.evaluate(()=>{window.restoreEncoder();return window.encodedSizes;});
  assert(sizes[0]>cap && sizes.at(-1)<=cap && sizes.length<=4);
  console.log("PASS PNG fallback byte checks",sizes);
  await send(large[2],true);
  await open();
  await manual.fill(manualUrl);
  const reject=async(input,pattern)=>{
    const before=[uploads.length,writes.length];
    await picker.setInputFiles(input);
    await editor.getByRole("alert").filter({hasText:pattern}).waitFor();
    assert(await submit.isDisabled());
    await editor.locator("form").evaluate(form=>form.requestSubmit());
    assert.equal(await name.inputValue(),"Summit Studio");
    assert.equal(await manual.inputValue(),manualUrl);
    assert.deepEqual([uploads.length,writes.length],before);
  };
  await reject(fixture("large.svg","image/svg+xml",Buffer.alloc(cap+1)),/SVG must/);
  await reject(fixture("broken.jpg","image/jpeg",large[1].buffer.subarray(0,600)),/Cannot read/);
  await reject(fixture("broken.svg","image/svg+xml",Buffer.from("<broken>")),/Cannot read/);
  await reject(fixture("other.gif","image/gif",Buffer.alloc(32)),/Logo must/);
  const wide=await sharp({create:{width:8200,height:12,channels:3,background:"red"}}).png().toBuffer();
  await reject(fixture("wide.png","image/png",wide),/8192/);
  assert.equal(await preview.getAttribute("src"),manualUrl);
  await editor.getByText("Cancel file selection").click();
  assert(await submit.isEnabled());

  // Pause the real canvas callback to deliver an obsolete completion deterministically.
  await p.evaluate(()=>{
    const encode=HTMLCanvasElement.prototype.toBlob;
    window.pauseNext=()=>{
      HTMLCanvasElement.prototype.toBlob=function(callback,...args) {
        HTMLCanvasElement.prototype.toBlob=encode;
        encode.call(this,blob=>{window.resumeEncoding=(fail)=>{delete window.resumeEncoding;callback(fail?null:blob);};},...args);
      };
    };
  });
  const pause=async()=>{
    const before=[uploads.length,writes.length];
    await p.evaluate(()=>window.pauseNext());
    await picker.setInputFiles(large[0]);
    await p.waitForFunction(()=>!!window.resumeEncoding);
    assert.match(await feedback.innerText(),/Preparing/);
    assert(await submit.isDisabled());
    await editor.locator("form").evaluate(form=>form.requestSubmit());
    assert.deepEqual([uploads.length,writes.length],before);
  };
  await pause();
  await capture("desktop-processing");
  await picker.setInputFiles(small[2]);
  await ready();
  const draft=await preview.getAttribute("src");
  await p.evaluate(()=>window.resumeEncoding());
  await p.waitForFunction(()=>window.fixtureUrls.size===1);
  assert.equal(await preview.getAttribute("src"),draft);
  await pause();
  await p.evaluate(()=>window.resumeEncoding(true));
  await editor.getByRole("alert").filter({hasText:/compressed/}).waitFor();
  assert(await submit.isDisabled());
  assert.equal(await preview.getAttribute("src"),draft);
  await editor.getByText("Cancel file selection").click();
  await editor.getByText("Use Logo URL instead").click();
  await p.waitForFunction(()=>window.fixtureUrls.size===0);
  const count=uploads.length;
  await submit.click();
  await editor.waitFor({state:"detached"});
  assert.equal(uploads.length,count);
  assert.equal(writes.at(-1).body.logo_url,manualUrl);

  await open(true);
  await pause();
  await expectDialog(()=>p.keyboard.press("Escape"),true);
  await editor.waitFor({state:"detached"});
  await open(true);
  const original=await preview.getAttribute("src");
  await p.evaluate(()=>window.resumeEncoding());
  await p.waitForFunction(()=>window.fixtureUrls.size===0);
  assert.equal(await preview.getAttribute("src"),original);
  await picker.setInputFiles(large[0]);
  await ready();
  failUpload(true);
  const previous=writes.length;
  await submit.click();
  await editor.getByRole("alert").filter({hasText:/upload failed/i}).waitFor();
  assert.equal(writes.length,previous);
  failUpload(false);
  await send(large[0],true);
  await p.waitForFunction(()=>window.fixtureUrls.size===0);
  await cdp.detach();
  console.log("PASS invalid selections, size guard, draft, cancel, stale callback, encode failure, URL fallback, locks, retry and URL cleanup");
}
