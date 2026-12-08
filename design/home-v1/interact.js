// Embedded in the offline file by build.mjs. No cookies, storage, requests or submissions.
/* global details */
const menu = document.querySelector("#menu");
const navigation = document.querySelector("#navigation");
const detail = document.querySelector("#detail");
const notice = document.querySelector("#notice");
const params = new URLSearchParams(location.search);
if (params.get("announcement") === "none") notice.hidden = true;
menu.onclick = () => navigation.showModal();
navigation.querySelectorAll("a").forEach(link => link.onclick = () => navigation.close());
document.querySelectorAll("button[data-details]").forEach(button => {
  button.onclick = () => {
    if (navigation.open) navigation.close();
    const [title,body,path] = details[button.dataset.details];
    document.querySelector("#event-image").hidden = button.dataset.details !== "event";
    document.querySelector("#detail-title").textContent = title;
    document.querySelector("#detail-body").textContent = body;
    document.querySelector("#destination").textContent = path ? "ตัวอย่างปลายทาง · "+path : "";
    detail.showModal();
  };
});
document.querySelectorAll("[data-close]").forEach(button => {
  button.onclick = () => button.closest("dialog").close();
});
document.querySelector("#dismiss").onclick = () => {
  notice.hidden = true;
  const next = document.querySelector(".shortcuts a");
  next.focus({preventScroll:true});
};

const album=document.querySelector("#album"), shots=[...document.querySelectorAll("[data-shot]")];
let selected=0;
function showShot(i) {
  selected=(i+shots.length)%shots.length;
  const button=shots[selected], original=button.querySelector("img"), enlarged=document.querySelector("#enlarged");
  enlarged.src=original.src;
  enlarged.alt=original.alt;
  document.querySelector("#counter").textContent=(selected+1)+" / "+shots.length;
  document.querySelector("#album-title").textContent=button.querySelector("strong").textContent;
}
shots.forEach((button,i)=>button.onclick=()=>{showShot(i);album.showModal()});
document.querySelector("#prev").onclick=()=>showShot(selected-1);
document.querySelector("#next").onclick=()=>showShot(selected+1);
album.onkeydown=event=>{
  if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
  event.preventDefault();showShot(selected+(event.key==="ArrowLeft"?-1:1));
};
