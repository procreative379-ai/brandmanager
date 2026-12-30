/* Ассистент brandmanager.su — YandexGPT через Cloud Function */
(function () {
  "use strict";

  var FUNCTION_URL = "https://functions.yandexcloud.net/d4e04dc604e5kvf0j3cv"; // URL функции (вставляется при деплое)
  var isEn = location.pathname.indexOf("/en/") === 0;
  var L = isEn
    ? { title: "Assistant", sub: "Replies instantly", ph: "Your question…", chip1: "Services", chip2: "Cases", chip3: "Free consultation", hello: "Hi! I'm Dmitry's assistant. I can tell you about his experience, or we can discuss your task — what would be more useful?", askName: "Your name?", askContact: "Phone, email or Telegram — how can Dmitry reach you?", askTask: "Briefly, what's the task?", done: "Done — Dmitry will contact you. Meanwhile, any other questions?", err: "Something went wrong — try again or use the contact form.", newLead: "New chat" }
    : { title: "Ассистент Дмитрия", sub: "Отвечает мгновенно", ph: "Ваш вопрос…", chip1: "Услуги", chip2: "Кейсы", chip3: "Бесплатная консультация", hello: "Здравствуйте! Я — ассистент Дмитрия. Могу рассказать о его опыте и услугах, а могу обсудить вашу задачу. Что вам интереснее?", askName: "Как вас зовут?", askContact: "Телефон, почта или Telegram — как связаться?", askTask: "Кратко о задаче?", done: "Передал Дмитрию — он свяжется с вами. Ещё вопросы?", err: "Что-то пошло не так — попробуйте ещё раз или напишите через форму контакта.", newLead: "Новый диалог" };

  var CONTACT_RE = /(\+?\d[\d\s()\-]{8,}\d)|([\w.+-]+@[\w-]+\.[\w.]+)|((?:t\.me\/|@)[A-Za-z0-9_]{3,})/;
  var historyMsgs = [];
  try {
    var savedSess = sessionStorage.getItem("bm-ast");
    if (savedSess) { var sd = JSON.parse(savedSess); historyMsgs = sd.msgs || []; msgCount = sd.count || 0; }
  } catch (_) {}
  function persist() {
    try { sessionStorage.setItem("bm-ast", JSON.stringify({ msgs: historyMsgs.slice(-20), count: msgCount })); } catch (_) {}
  }
  var leadState = null; // {step:'name'|'contact'|'task', name, contact, task}
  var msgCount = 0;

  /* ---- DOM ---- */
  var css = document.createElement("style");
  css.textContent = [
    "#bm-ast-btn{position:fixed;right:20px;bottom:20px;width:60px;height:60px;border-radius:50%;background:#d4693f;border:none;cursor:pointer;z-index:9999;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(212,105,63,.45);transition:transform .15s,background .15s}",
    "#bm-ast-btn:hover{transform:scale(1.08);background:#b8542c}",
    "#bm-ast-btn svg{width:28px;height:28px;stroke:#fff}",
    "#bm-ast-btn::after{content:'';position:absolute;inset:0;border-radius:50%;animation:bm-ast-pulse 2.4s infinite}",
    "@keyframes bm-ast-pulse{0%{box-shadow:0 0 0 0 rgba(212,105,63,.45)}70%{box-shadow:0 0 0 18px rgba(212,105,63,0)}100%{box-shadow:0 0 0 0 rgba(212,105,63,0)}}",
    "#bm-ast-panel{position:fixed;right:20px;bottom:88px;width:340px;max-width:calc(100vw - 32px);height:480px;max-height:calc(100vh - 120px);background:#fff;color:#1a1a1a;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.35);z-index:9999;display:none;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}",
    "#bm-ast-panel.open{display:flex}",
    "#bm-ast-head{background:#111;color:#fff;padding:12px 14px;flex:0 0 auto}",
    "#bm-ast-head b{font-size:14px;display:block}#bm-ast-head span{font-size:11px;opacity:.65}",
    "#bm-ast-msgs{flex:1 1 auto;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}",
    ".bm-ast-m{max-width:82%;padding:9px 12px;border-radius:12px;font-size:13.5px;line-height:1.45;white-space:pre-wrap}",
    ".bm-ast-m.bot{background:#f1f1f1;align-self:flex-start;border-bottom-left-radius:4px}",
    ".bm-ast-m.user{background:#111;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}",
    "#bm-ast-chips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px;flex:0 0 auto}",
    ".bm-ast-chip{border:1px solid #ddd;border-radius:16px;padding:6px 11px;font-size:12.5px;cursor:pointer;background:#fff}",
    ".bm-ast-chip:hover{background:#f3f3f3}",
    "#bm-ast-form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #eee;flex:0 0 auto}",
    "#bm-ast-in{flex:1;border:1px solid #ddd;border-radius:20px;padding:9px 13px;font-size:13.5px;outline:none}",
    "#bm-ast-in:focus{border-color:#111}",
    "#bm-ast-send{width:40px;height:40px;border-radius:50%;background:#111;color:#fff;border:none;cursor:pointer;font-size:16px}"
  ].join("");
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.id = "bm-ast-btn";
  btn.setAttribute("aria-label", "Chat");
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';

  var panel = document.createElement("div");
  panel.id = "bm-ast-panel";
  panel.innerHTML =
    '<div id="bm-ast-head"><b>' + L.title + '</b><span>' + L.sub + '</span></div>' +
    '<div id="bm-ast-msgs"></div>' +
    '<div id="bm-ast-chips">' +
    '<button class="bm-ast-chip" data-q="' + (isEn ? "What services does Dmitry provide?" : "Какие услуги оказывает Дмитрий?") + '">' + L.chip1 + "</button>" +
    '<button class="bm-ast-chip" data-q="' + (isEn ? "Tell me about the cases" : "Расскажи о кейсах") + '">' + L.chip2 + "</button>" +
    '<button class="bm-ast-chip" data-lead="1">' + L.chip3 + "</button>" +
    "</div>" +
    '<div id="bm-ast-form"><input id="bm-ast-in" type="text" placeholder="' + L.ph + '" autocomplete="off"><button id="bm-ast-send">➤</button></div>';

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector("#bm-ast-msgs");
  var input = panel.querySelector("#bm-ast-in");

  function addMsg(text, who) {
    var d = document.createElement("div");
    d.className = "bm-ast-m " + who;
    d.textContent = text;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
  }

  /* ---- Function API ---- */
  function callFunction(userText) {
    historyMsgs.push({ role: "user", text: userText });
    var payload = { messages: historyMsgs, lang: isEn ? "en" : "ru", page: location.pathname };
    if (leadState && leadState.step === "done") {
      payload.lead = { name: leadState.name, contact: leadState.contact, task: leadState.task, page: location.pathname };
      leadState.sent = true;
    }
    return fetch(FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) throw new Error(d.error);
      var reply = d.reply || "…";
      historyMsgs.push({ role: "assistant", text: reply });
      persist();
      return reply;
    });
  }

  /* ---- Lead flow ---- */
  function startLead() {
    leadState = { step: "name", name: "", contact: "", task: "" };
    addMsg(L.askName, "bot");
  }

  function finishLead() {
    leadState.step = "done";
    addMsg(isEn ? "Sending…" : "Отправляю…", "bot");
    callFunction(isEn
      ? "The visitor left a contact. Confirm politely and say Dmitry will reach out."
      : "Посетитель оставил контакт. Вежливо подтверди и скажи, что Дмитрий свяжется.")
      .then(function (reply) { addMsg(reply, "bot"); addMsg(L.done, "bot"); })
      .catch(function () { addMsg(L.err, "bot"); });
  }

  function handleLeadInput(text) {
    if (leadState.step === "name") {
      leadState.name = text;
      if (leadState.direct) { finishLead(); return; }
      leadState.step = "contact"; addMsg(L.askContact, "bot");
    }
    else if (leadState.step === "contact") { leadState.contact = text; leadState.step = "task"; addMsg(L.askTask, "bot"); }
    else if (leadState.step === "task") {
      leadState.task = text; leadState.step = "done";
      addMsg(isEn ? "Sending…" : "Отправляю…", "bot");
      callFunction(isEn
        ? "The visitor left a contact and wants a free consultation. Confirm politely."
        : "Посетитель оставил контакт и хочет бесплатную консультацию. Вежливо подтверди.")
        .then(function (reply) { addMsg(reply, "bot"); addMsg(L.done, "bot"); })
        .catch(function () { addMsg(L.err, "bot"); });
    }
  }

  /* ---- Events ---- */
  btn.addEventListener("click", function () {
    panel.classList.toggle("open");
    if (panel.classList.contains("open") && !msgs.dataset.greeted) {
      msgs.dataset.greeted = "1";
      if (historyMsgs.length > 1) {
        for (var i = 0; i < historyMsgs.length; i++) {
          addMsg(historyMsgs[i].text, historyMsgs[i].role === "user" ? "user" : "bot");
        }
      } else {
        addMsg(L.hello, "bot");
      }
    }
    if (panel.classList.contains("open")) input.focus();
  });

  panel.querySelectorAll(".bm-ast-chip").forEach(function (c) {
    c.addEventListener("click", function () {
      if (c.dataset.lead) { startLead(); return; }
      var q = c.dataset.q;
      addMsg(q, "user");
      addMsg(isEn ? "Thinking…" : "Думаю…", "bot");
      callFunction(q).then(function (reply) {
        replaceLast(reply);
      }).catch(function () { replaceLast(L.err); });
    });
  });

  function replaceLast(text) {
    var all = msgs.querySelectorAll(".bm-ast-m.bot");
    var last = all[all.length - 1];
    if (last) last.textContent = text;
  }

  function send() {
    var text = input.value.trim();
    if (!text) return;
    input.value = "";
    if (leadState && leadState.step !== "done") { addMsg(text, "user"); handleLeadInput(text); return; }
    addMsg(text, "user");
    msgCount++;
    var cm = text.match(CONTACT_RE);
    addMsg(isEn ? "Thinking…" : "Думаю…", "bot");
    callFunction(text).then(function (reply) {
      replaceLast(reply);
      if (cm && (!leadState || leadState.step === "done")) {
        leadState = { step: "name", name: "", contact: cm[0].trim(), task: text, direct: true };
        addMsg((isEn ? "Got your contact: " : "Записал ваш контакт: ") + leadState.contact +
          (isEn ? ". What should Dmitry call you? He will reach out to you."
                : ". Как к вам обращаться? Дмитрий свяжется с вами."), "bot");
      }
    }).catch(function () { replaceLast(L.err); });
  }

  panel.querySelector("#bm-ast-send").addEventListener("click", send);
  input.addEventListener("keydown", function (e) { if (e.key === "Enter") send(); });
})();
