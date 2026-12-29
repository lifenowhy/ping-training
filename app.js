"use strict";
const $ = id => document.getElementById(id);
const STORE = "ping-plans-key";
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let plans = [], box;

async function load() {
  if (!box) {
    const r = await fetch("data.json", { cache: "no-cache" });
    if (!r.ok) throw new Error("load");
    box = await r.json();
  }
  return box;
}
async function derive(user, pass) {
  const b = await load();
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(user.trim().toLowerCase() + "\n" + pass.trim()), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64(b.salt), iterations: b.iterations }, base, 256));
}
async function open(raw) {
  const b = await load();
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(b.iv) }, key, b64(b.data));
  plans = JSON.parse(new TextDecoder().decode(text));
  $("login").hidden = true; $("app").hidden = false;
  route();
}
function el(tag, props, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
function route() {
  if (!plans.length) return;
  const p = plans.find(x => "#" + x.id === location.hash), v = $("view");
  v.replaceChildren(); scrollTo(0, 0);
  if (p) {
    document.title = p.title;
    const body = el("article"); body.innerHTML = p.html;
    v.append(el("a", { href: "#", textContent: "← 全部计划" }), el("h1", { textContent: p.title }), el("p", { className: "meta", textContent: p.date + " · " + p.summary }), body);
    return;
  }
  document.title = "训练计划";
  const q = el("input", { type: "search", placeholder: "搜索，例如：拉下旋、步法、发球" });
  q.setAttribute("aria-label", "搜索训练计划");
  const list = el("ul", { className: "list" });
  const draw = () => {
    const w = q.value.trim().toLowerCase();
    const hit = plans.filter(x => (x.title + x.summary + x.text).toLowerCase().includes(w));
    list.replaceChildren(...hit.map(x => el("li", {}, el("a", { href: "#" + x.id }, el("strong", { textContent: x.title }), el("span", { className: "meta", textContent: x.date + " · " + x.summary })))));
    if (!hit.length) list.append(el("li", { textContent: "没有找到相关计划，换个词试试。" }));
  };
  q.oninput = draw; draw();
  v.append(el("h1", { textContent: "全部计划" }), q, list);
}
$("form").onsubmit = async e => {
  e.preventDefault();
  $("go").disabled = true; $("msg").textContent = "正在登录…";
  try {
    const raw = await derive($("user").value, $("pass").value);
    await open(raw);
    if ($("keep").checked) localStorage.setItem(STORE, btoa(String.fromCharCode(...raw)));
    $("pass").value = ""; $("msg").textContent = "";
  } catch (err) {
    $("msg").textContent = err.name === "OperationError" ? "账号或密码不对，请再试一次。" : "网页内容没有加载成功，请检查网络后重试。";
  } finally { $("go").disabled = false; }
};
$("out").onclick = () => { localStorage.removeItem(STORE); location.hash = ""; location.reload(); };
addEventListener("hashchange", route);
const saved = localStorage.getItem(STORE);
if (saved) open(b64(saved)).catch(err => { if (err.name === "OperationError") localStorage.removeItem(STORE); });