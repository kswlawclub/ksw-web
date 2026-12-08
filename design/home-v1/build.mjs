// Offline-only. No live reads, requests, route or application bindings.
import {readFile, writeFile, mkdir} from "node:fs/promises";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {ArrowRight, ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Flag, Images, Menu, UsersRound, X} from "lucide-react";
import sharp from "sharp";

const here=new URL("./",import.meta.url), out=new URL("private-preview/",here);
await mkdir(out,{recursive:true,mode:0o700});
const localText=file=>readFile(new URL(file,here),"utf8");
async function asset(path,width,trim=false){
  const image=sharp(await readFile(new URL("../../public/"+path,here)));
  if(trim) image.trim();
  return "data:image/webp;base64,"+(await image.resize({width,withoutEnlargement:true}).webp({quality:84}).toBuffer()).toString("base64");
}
const photo=(name,width)=>asset("images/ksw-highlights/highlight-"+name+".jpg",width);
const [crest,huddle,action,side,life,css,js,license]=await Promise.all([
  asset("team-logos/ksw-lc.png",280,true),photo("team-huddle",1500),photo("action",1240),photo("matchday",840),photo("celebration",840),
  localText("home.css"),localText("interact.js"),localText("../../node_modules/lucide-react/LICENSE"),
]);
const icon=(type,size=20)=>renderToStaticMarkup(createElement(type,{size,strokeWidth:1.6,"aria-hidden":true}));
const arrow=icon(ArrowUpRight,17);
const esc=text=>text.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const marks=await readFile(new URL("partner-marks.json",out),"utf8").then(JSON.parse,e=>{if(e.code==="ENOENT")return [];throw e});
const tiers=["Main Partner","Official Partner","Supporter"];
for(const m of marks)if(!tiers.includes(m.tier)||typeof m.alt!=="string"||!/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(m.src))throw Error("Expected private public-wall image fixture");
const wall=tiers.map(tier=>{
  const group=marks.filter(m=>m.tier===tier);
  return group.length?`<div class="tier"><h3>${tier}</h3><div class="marks">${group.map(m=>`<img src="${m.src}" alt="${esc(m.alt)}">`).join("")}</div></div>`:"";
}).join("");
const details={
  team:["ทีมของเรา","สมาชิกและทีมผู้ฝึกสอนของชมรม","/team"],
  chronicle:["บันทึกการแข่งขัน","เรื่องราวและผลการแข่งขันย้อนหลัง","/competitions"],
  partners:["ร่วมเป็นพันธมิตร","รู้จักรูปแบบการสนับสนุนและช่องทางติดต่อชมรม","/partners"],
  member:["Member Access","ทางเข้าสำหรับสมาชิกที่ได้รับอนุญาต","/member"],
  event:["นัดพบข้างสนาม","ตัวอย่างประกาศกิจกรรม ไม่มีการกำหนดวันหรือเปิดรับสมัครจริง",""],
};
const nav=`<a href="#journal">แกลเลอรี</a><button data-details="team">ทีมของเรา</button><button data-details="chronicle">บันทึกการแข่งขัน</button><a href="#partners">พันธมิตร</a>`;
const shots=[
  [action,"นักฟุตบอลกำลังเข้าแย่งบอลในสนาม","01","ON THE PITCH","จังหวะในสนาม","การแข่งขัน"],
  [side,"สมาชิกชุมนุมฟังทีมงานข้างสนาม","02","TOUCHLINE","เสียงจากข้างสนาม","วันแข่งขัน"],
  [life,"สมาชิกพบปะกันรอบโต๊ะอาหาร","03","AFTER HOURS","หลังเสียงนกหวีด","ชีวิตชมรม"],
];
const stories=shots.map(([src,alt,no,tag,title,category],i)=>`<article class="story story-${i}"><button class="shot" data-shot="${i}" aria-label="เปิดภาพ: ${title}">
  <span class="frame"><img src="${src}" alt="${alt}"><span class="folio">${no} / 03</span></span>
  <span class="caption"><span class="meta">${tag} <span>/</span> ${category}</span><strong>${title}</strong></span><span class="open-shot">${arrow}</span>
</button></article>`).join("");
const html=`<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>KSW Signature | ชมรมทนายความคลองสามวา</title><style>${css}</style></head>
<body id="top"><a class="skip" href="#main">ข้ามไปเนื้อหา</a><header class="mast"><div class="wrap mast-inner">
 <a class="brand" href="#top" aria-label="KSW L.C. หน้าแรก">KSW <i>L.C.</i></a>
 <nav class="desk" aria-label="เมนูหลัก">${nav}</nav><button id="menu" aria-label="เปิดเมนู" aria-controls="navigation" aria-haspopup="dialog">${icon(Menu,22)}</button></div></header>
<main id="main"><section class="hero" aria-labelledby="club"><img class="cover" fetchpriority="high" src="${huddle}" alt="สมาชิก KSW ล้อมวงก่อนลงสนาม">
 <div class="wrap hero-inner"><div class="seal"><img src="${crest}" alt="ตราชมรม KSW L.C."><span>EST. 2019<br>KHLONG SAM WA</span></div>
 <h1 id="club">ชมรมทนายความ<wbr>คลองสามวา</h1><p class="motto" lang="en">Where lawyers play <em>beyond the courtroom.</em></p></div></section>
<nav class="shortcuts" aria-label="สำรวจชมรม"><div class="wrap quick-grid">
 <a href="#journal">${icon(Images)}แกลเลอรี</a><button data-details="team">${icon(UsersRound)}ทีมของเรา</button><button data-details="chronicle">${icon(BookOpen)}บันทึกการแข่งขัน</button></div></nav>
<aside id="notice" aria-label="ประกาศตัวอย่าง"><div class="wrap strip">${icon(Flag,16)}<button class="notice-copy" data-details="event"><small>ประกาศตัวอย่าง</small><b>นัดพบข้างสนาม</b>${icon(ArrowRight,14)}</button><button id="dismiss" aria-label="ปิดประกาศ">${icon(X,17)}</button></div></aside>
<section id="journal" class="wrap journal" aria-labelledby="life"><div class="rule-label">CLUB JOURNAL <span></span> <i>01 / 02</i></div>
 <div class="journal-head"><h2 id="life" lang="en">Life <em>at</em> KSW</h2><p>จากจังหวะในเกม ถึงมิตรภาพนอกสนาม<br>ชีวิตของชุมชนฟุตบอลนักกฎหมายคลองสามวา</p></div>
 <div class="stories">${stories}</div></section>
<section id="partners" aria-labelledby="partners-title"><div class="wrap partner-layout"><div class="partner-copy"><div class="rule-label">CLUB PARTNERS <span></span> <i>02 / 02</i></div>
 <h2 id="partners-title">พันธมิตรของชมรม</h2><p>ขอบคุณผู้สนับสนุนที่ร่วมอยู่ข้างสนามกับเรา</p><button class="partner-cta" data-details="partners">ร่วมเป็นพันธมิตร ${arrow}</button></div>
 ${wall?`<div class="wall">${wall}</div>`:""}</div></section></main>
<footer><div class="wrap foot"><div><b>KSW L.C.</b><small>KHLONG SAM WA LAWYERS CLUB</small></div><button data-details="member">Member Access ${arrow}</button><small>ต้นแบบ C · KSW Signature</small></div></footer>
<dialog id="navigation" aria-labelledby="nav-title"><div class="dialog-head"><h2 id="nav-title">สำรวจชมรม</h2><button data-close aria-label="ปิดเมนู">${icon(X)}</button></div><nav>${nav}</nav></dialog>
<dialog id="detail" aria-labelledby="detail-title"><div class="dialog-head"><small>KSW L.C. / SIGNATURE</small><button data-close aria-label="ปิดรายละเอียด">${icon(X)}</button></div><img id="event-image" hidden src="${side}" alt="ภาพประกอบบรรยากาศข้างสนาม"><h2 id="detail-title"></h2><p id="detail-body"></p><small id="destination"></small></dialog>
<dialog id="album" aria-labelledby="album-title"><div class="dialog-head"><small>CLUB JOURNAL</small><button data-close aria-label="ปิดภาพ">${icon(X)}</button></div><img id="enlarged" alt=""><div class="album-foot"><div aria-live="polite"><small id="counter"></small><h2 id="album-title"></h2></div><button id="prev" aria-label="ภาพก่อนหน้า">${icon(ChevronLeft)}</button><button id="next" aria-label="ภาพถัดไป">${icon(ChevronRight)}</button></div></dialog>
<script>const details=${JSON.stringify(details)};\n${js}</script><script type="text/plain" id="icon-license">${license}</script></body></html>`;
await writeFile(new URL("C.html",out),html,{mode:0o600});
