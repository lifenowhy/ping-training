"use strict";
const $ = id => document.getElementById(id);
const STORE = "ping-plans-key", LANG = "ping-lang";
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const T = {
  zh: {
    site: "训练计划", user: "账号", pass: "密码", keep: "在这台设备上保持登录", go: "登录", out: "退出",
    all: "全部计划", back: "← 全部计划", top: "↑ 回到顶部", toc: "本页目录",
    find: "搜索，例如：拉下旋、步法、发球", findLabel: "搜索训练计划", none: "没有找到相关计划，换个词试试。",
    busy: "正在登录…", bad: "账号或密码不对，请再试一次。", net: "网页内容没有加载成功，请检查网络后重试。"
  },
  fr: {
    site: "Plans d’entraînement", user: "Identifiant", pass: "Mot de passe", keep: "Rester connecté sur cet appareil", go: "Se connecter", out: "Quitter",
    all: "Tous les plans", back: "← Tous les plans", top: "↑ Haut de page", toc: "Sommaire",
    find: "Rechercher : topspin, service…", findLabel: "Rechercher un plan", none: "Aucun plan trouvé. Essaie un autre mot.",
    busy: "Connexion…", bad: "Identifiant ou mot de passe incorrect. Réessaie.", net: "Le contenu n’a pas pu être chargé. Vérifie ta connexion et réessaie."
  }
};
let plans = [], box, query = "", status = "";
let lang = localStorage.getItem(LANG);
if (!T[lang]) lang = /^fr/i.test(navigator.language) ? "fr" : "zh";
const t = k => T[lang][k];
const inLang = p => lang === "fr" && p.fr ? { ...p, ...p.fr } : p;
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").toLowerCase();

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
function say(k) { status = k; $("msg").textContent = k ? t(k) : ""; }
function translate() {
  document.documentElement.lang = lang === "fr" ? "fr" : "zh-CN";
  document.title = t("site");
  for (const e of document.querySelectorAll("[data-t]")) e.textContent = t(e.dataset.t);
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  say(status);
}
function route() {
  if (!plans.length) return;
  const found = plans.find(x => "#" + x.id === location.hash), v = $("view");
  v.replaceChildren(); scrollTo(0, 0);
  if (found) {
    const p = inLang(found);
    document.title = p.title;
    const body = el("article"); body.innerHTML = p.html;
    for (const i of body.querySelectorAll("img[data-img]")) i.src = "data:image/jpeg;base64," + p.img[i.dataset.img];
    for (const a of body.querySelectorAll("a:not(.mini)")) {
      if (/^\d{4}$/.test(a.textContent.trim())) a.classList.add("clip");
    }
    const parts = [
      el("a", { href: "#", className: "back", textContent: t("back") }),
      el("h1", { textContent: p.title }),
      el("p", { className: "meta", textContent: p.date + " · " + p.summary })
    ];
    const headings = Array.from(body.querySelectorAll("h2"));
    if (headings.length > 1) {
      const toc = el("nav", { className: "toc" });
      toc.setAttribute("aria-label", t("toc"));
      for (const h of headings) {
        h.tabIndex = -1;
        const btn = el("button", { type: "button", textContent: h.textContent });
        btn.onclick = () => { h.scrollIntoView({ behavior: "smooth", block: "start" }); h.focus({ preventScroll: true }); };
        toc.append(btn);
      }
      parts.push(toc);
    }
    const topBtn = el("button", { type: "button", className: "quiet", textContent: t("top") });
    topBtn.onclick = () => scrollTo({ top: 0, behavior: "smooth" });
    parts.push(body, el("nav", { className: "foot-nav" }, el("a", { href: "#", className: "back", textContent: t("back") }), topBtn));
    v.append(...parts);
    return;
  }
  document.title = t("site");
  const q = el("input", { type: "search", className: "search", placeholder: t("find"), value: query });
  q.setAttribute("aria-label", t("findLabel"));
  const list = el("ul", { className: "list" });
  const draw = () => {
    query = q.value;
    const w = plain(query.trim());
    const hit = plans.map(inLang).filter(x => plain(x.title + " " + x.summary + " " + x.text).includes(w));
    list.replaceChildren(...hit.map(x => el("li", {}, el("a", { href: "#" + x.id }, el("strong", { textContent: x.title }), el("span", { className: "meta", textContent: x.date + " · " + x.summary })))));
    if (!hit.length) list.append(el("li", { className: "empty", textContent: t("none") }));
  };
  q.oninput = draw; draw();
  v.append(el("h1", { textContent: t("all") }), q, list);
}
$("form").onsubmit = async e => {
  e.preventDefault();
  $("go").disabled = true; say("busy");
  try {
    const raw = await derive($("user").value, $("pass").value);
    await open(raw);
    if ($("keep").checked) localStorage.setItem(STORE, btoa(String.fromCharCode(...raw)));
    $("pass").value = ""; say("");
  } catch (err) {
    say(err.name === "OperationError" ? "bad" : "net");
  } finally { $("go").disabled = false; }
};
for (const b of document.querySelectorAll("[data-lang]")) b.onclick = () => {
  if (lang === b.dataset.lang) return;
  lang = b.dataset.lang; query = "";
  localStorage.setItem(LANG, lang);
  translate(); route();
};
$("out").onclick = () => { localStorage.removeItem(STORE); location.hash = ""; location.reload(); };
addEventListener("hashchange", route);
translate();
const saved = localStorage.getItem(STORE);
if (saved) {
  Promise.resolve().then(() => open(b64(saved))).catch(err => {
    if (err.name === "OperationError" || err.name === "InvalidCharacterError" || err.name === "DataError") localStorage.removeItem(STORE);
  });
}
