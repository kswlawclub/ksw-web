// Embedded in the offline file by build.mjs. No cookies, storage, requests or submissions.
/* global details */
const menu = document.querySelector("#menu");
const navigation = document.querySelector("#navigation");
const detail = document.querySelector("#detail");
const notice = document.querySelector("#notice");
const params = new URLSearchParams(location.search);
if (params.get("announcement") === "none") notice.hidden = true;
menu.onclick = () => navigation.showModal();
document.querySelectorAll("button[data-details]").forEach(button => {
  button.onclick = () => {
    if (navigation.open) navigation.close();
    const [title,body] = details[button.dataset.details];
    document.querySelector("#event-image").hidden = button.dataset.details !== "event";
    document.querySelector("#detail-title").textContent = title;
    document.querySelector("#detail-body").textContent = body;
    detail.showModal();
  };
});
document.querySelectorAll("[data-close]").forEach(button => {
  button.onclick = () => button.closest("dialog").close();
});
document.querySelector("#dismiss").onclick = () => {
  notice.hidden = true;
  const next = document.querySelector(".hero-cta, .shortcuts button");
  next.focus({preventScroll:true});
};
