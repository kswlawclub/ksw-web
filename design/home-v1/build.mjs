// Local design artifact, not an app route. Read only images already used on public KSW surfaces.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArrowUpRight, ArrowRight, Menu, X, Images, UsersRound, BookOpen, Flag, Handshake } from "lucide-react";
import sharp from "sharp";

const here = new URL("./",import.meta.url), out = new URL("private-preview/",here);
await mkdir(out,{recursive:true,mode:0o700});
const asset = async (path,width) => "data:image/webp;base64," + (await sharp(await readFile(new URL("../../public/"+path,here))).resize({width,withoutEnlargement:true}).webp({quality:83}).toBuffer()).toString("base64");
const photo = name => asset("images/ksw-highlights/highlight-"+name+".jpg",1440);
const [crest,action,huddle,side,life] = await Promise.all([asset("team-logos/ksw-lc.png",112),photo("action"),photo("team-huddle"),photo("matchday"),photo("celebration")]);
const css=await readFile(new URL("home.css",here),"utf8"),js=await readFile(new URL("interact.js",here),"utf8");
const iconLicense=await readFile(new URL("../../node_modules/lucide-react/LICENSE",here),"utf8");
const icon=(type,size=20)=>renderToStaticMarkup(createElement(type,{size,strokeWidth:1.7,"aria-hidden":true}));
const destinations={gallery:["แกลเลอรี","ภาพกิจกรรมและชีวิตข้างสนาม",Images],team:["ทีมของเรา","สมาชิกและทีมผู้ฝึกสอน",UsersRound],chronicle:["บันทึกการแข่งขัน","เรื่องราวในสนามของชมรม",BookOpen],partners:["พันธมิตร","ผู้สนับสนุนและช่องทางร่วมงาน",Handshake],member:["Member Access","ทางเข้าสำหรับสมาชิก",UsersRound]};
const link=(id,label,cls="")=>`<button type="button" class="${cls}" data-details="${id}">${label}</button>`;
const arrow=icon(ArrowUpRight,17);
const wordmark=`<a href="#top" class="brand"><img src="${crest}" alt=""><span>KSW L.C.<small>LAWYERS CLUB</small></span></a>`;
const story=(num,img,alt,title,subtitle)=>`<article class="story"><img loading="lazy" src="${img}" alt="${alt}"><div><span class="kicker">FIELD NOTES / ${num}</span><h3>${title}</h3><p>${subtitle}</p>${link("gallery","ดูภาพกิจกรรม "+arrow,"text-link")}</div></article>`;
for(const style of ["A","B"]){
  const editorial=style==="A";
  const notice=`<aside id="notice" aria-label="ตัวอย่างประกาศ"><i>${icon(Flag,18)}</i><button class="notice-copy" data-details="event"><small>ประกาศตัวอย่าง</small><strong>นัดพบข้างสนาม ${arrow}</strong></button><button id="dismiss" aria-label="ปิดประกาศ" title="ปิดประกาศ">${icon(X,18)}</button></aside>`;
  const hero=`<section class="hero"><img class="cover" fetchpriority="high" src="${editorial?action:huddle}" alt="${editorial?"จังหวะแย่งบอลในสนาม":"สมาชิกทีมยืนล้อมวงก่อนลงสนาม"}"><div class="hero-inner"><div class="eyeline"><b></b>${editorial?"THE CLUB JOURNAL":"THE CLUBHOUSE"}</div><h1>${editorial?"KSW L.C.":"ทนายความ<br>คลองสามวา"}</h1><p>${editorial?"ชมรมฟุตบอลทนายความคลองสามวา":"จากเพื่อนร่วมวิชาชีพ สู่เพื่อนร่วมทีม"}</p>${editorial?`<a class="hero-cta" href="#club">รู้จักชมรม ${icon(ArrowRight,17)}</a>`:""}</div><span class="plate">KSW / ${editorial?"TOUCHLINE":"TEAM SPIRIT"}</span></section>`;
  const shortcuts=`<nav aria-label="สำรวจชมรม" class="shortcuts">${["gallery","team","chronicle"].map(id=>link(id,icon(destinations[id][2])+destinations[id][0])).join("")}</nav>`;
  const journal=`<section id="journal" class="section journal"><div class="section-head"><div><div class="kicker">${editorial?"02":"01"} / FIELD NOTES</div><h2>ชีวิตข้างสนาม</h2></div>${link("gallery","แกลเลอรี "+arrow,"text-link")}</div><div class="stories">${story("01",side,"สมาชิกชมรมฟังการพูดคุยข้างสนาม","เสียงจากข้างสนาม","บรรยากาศและกำลังใจในวันลงเล่น")}${story("02",life,"กิจกรรมพบปะร่วมโต๊ะของชมรม","หลังเสียงนกหวีด","มิตรภาพที่เดินทางต่อหลังจบเกม")}</div></section>`;
  const club=`<section id="club" class="section club"><div class="kicker">${editorial?"01":"02"} / OUR CLUB</div><h2>นอกห้องพิจารณา<br><em>เราคือทีมเดียวกัน</em></h2><p>ชุมชนฟุตบอลนักกฎหมายที่รวมการแข่งขัน มิตรภาพ และเครือข่ายวิชาชีพไว้ในสนามเดียวกัน</p>${link("team","พบกับทีมของเรา "+arrow,"text-link")}</section>`;
  const partners=`<section class="section partners"><div><div class="kicker">03 / OUR PARTNERS</div><h2>ขอบสนามมีเพื่อนเสมอ</h2><p>รู้จักพันธมิตรที่ร่วมสนับสนุนกิจกรรมของชมรม</p></div>${link("partners","พันธมิตรของเรา "+arrow,"text-link")}</section>`;
  const dialogText={...Object.fromEntries(Object.entries(destinations).map(([k,[v,b]])=>[k,[v,b+" · ตัวอย่างปลายทาง ไม่เชื่อมต่อระบบจริง"]])),event:["นัดพบข้างสนาม","ตัวอย่างประกาศกิจกรรมเท่านั้น ยังไม่มีกำหนดการจริง"]};
  const head=`<!doctype html><html lang="th"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'"><title>KSW L.C. / Concept ${style}</title><style>${css}</style><body class="v${style}" id="top"><a class="skip" href="#main">ข้ามไปเนื้อหา</a>`;
  const header=`<header><div class="mast">${wordmark}<nav class="desk" aria-label="เมนูหลัก">${Object.keys(destinations).slice(0,4).map(id=>link(id,destinations[id][0])).join("")}</nav><button id="menu" aria-label="เปิดเมนู" aria-haspopup="dialog" aria-controls="navigation">${icon(Menu,24)}</button></div></header>`;
  const dialogs=`<dialog id="navigation" aria-labelledby="nav-title"><div class="dialog-top"><h2 id="nav-title">สำรวจ KSW</h2><button data-close aria-label="ปิดเมนู">${icon(X)}</button></div><nav>${Object.keys(destinations).slice(0,4).map(id=>link(id,destinations[id][0]+arrow)).join("")}</nav></dialog><dialog id="detail" aria-labelledby="detail-title"><div class="dialog-top"><small>DESIGN PREVIEW / ${style}</small><button data-close aria-label="ปิดรายละเอียด">${icon(X)}</button></div><img id="event-image" hidden src="${side}" alt="ภาพประกอบจากข้างสนามของชมรม"><h2 id="detail-title"></h2><p id="detail-body"></p></dialog>`;
  const html=head+header+`<main id="main">`+hero+(editorial?"":shortcuts)+notice+(editorial?club+journal:journal+club)+partners+`</main><footer><div>${wordmark}<small>ต้นแบบ ${style} · เนื้อหาประกอบการออกแบบ</small></div><nav>${link("chronicle","บันทึกการแข่งขัน "+arrow)}${link("member","Member Access "+arrow)}</nav></footer>`+dialogs+`<script>const details=${JSON.stringify(dialogText)};\n${js}</script></body></html>`;
  await writeFile(new URL(style+".html",out),html.replace("</body>",`<script type="text/plain" id="icon-license">${iconLicense}</script></body>`),{mode:0o600});
}
