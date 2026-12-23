// DarkEngine background check. Android runs this about every 15 minutes while the app is closed.
// It reads the linked accounts from Firestore, posts one alert for each new DarkEngine V3.0 signal,
// and schedules each news prediction for 10 minutes before its release (re-scheduled if the call changes).
// Each event gets a fresh context, so state lives in CapacitorKV.

const RECENT_MS = 6 * 3600 * 1000;
const CHANNEL = "de_alerts";
const ICON = "ic_stat_de";

// same hash as the app, so a trade or news item is never announced twice
function hid(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return (h % 2000000000) + 1; }
function kvGet(k, d) { try { const r = CapacitorKV.get(k); const v = r && r.value; return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function kvSet(k, v) { CapacitorKV.set(k, JSON.stringify(v)); }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function timeIn(sec, tz) { const d = new Date((sec + tz * 3600) * 1000); return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); }
function digits(x) { const s = String(x).split(".")[1]; return s ? Math.max(2, s.length) : 2; }
function left(ms) { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? m + " min" : Math.floor(m / 60) + "h " + (m % 60) + "m"; }

async function idToken(auth) {
  const r = await fetch("https://securetoken.googleapis.com/v1/token?key=" + auth.apiKey, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=refresh_token&refresh_token=" + encodeURIComponent(auth.refreshToken),
  });
  const j = await r.json();
  if (!j || !j.id_token) throw new Error("token");
  if (j.refresh_token && j.refresh_token !== auth.refreshToken) { auth.refreshToken = j.refresh_token; kvSet("auth", auth); }
  return j.id_token;
}

async function check() {
  const auth = kvGet("auth", null);
  if (!auth || !auth.uid || !auth.refreshToken) return;
  const prefs = Object.assign({ trades: true, news: true, preds: true, errors: true }, auth.prefs || {});
  const tok = await idToken(auth);
  const r = await fetch("https://firestore.googleapis.com/v1/projects/" + auth.project + "/databases/(default)/documents/users/" + auth.uid + "/accounts?pageSize=50", {
    method: "GET", headers: { Authorization: "Bearer " + tok },
  });
  const j = await r.json();
  const docs = (j && j.documents) || [];
  const seen = new Set(kvGet("seen", []));
  const sched = kvGet("sched", {});
  const first = !kvGet("init", false);
  const now = Date.now();
  const out = [];
  for (let i = 0; i < docs.length; i++) {
    let acc;
    try { acc = JSON.parse(docs[i].fields.json.stringValue); } catch (e) { continue; }
    const tz = acc.pnl && isFinite(acc.pnl.tz) ? Number(acc.pnl.tz) : 3;
    const lbl = tz === 3 ? " EAT" : "";
    const lead = ((acc.engine && acc.engine.predMin) || 10) * 60000;
    const trap = !!(acc.engine && acc.engine.kind === "trap");   // DarkEngine V3.0; older versions only give news predictions
    const groups = {};
    const pos = trap ? acc.positions || [] : [];
    for (let k = 0; k < pos.length; k++) {
      const p = pos[k], g = p.sig ? p.sym + p.sig : p.sym + p.side + (p.sl || p.t);
      if (p.id != null) (groups[g] = groups[g] || []).push(p);
    }
    for (const g of Object.keys(groups)) {
      const l = groups[g].sort((a, b) => (a.tpn || 0) - (b.tpn || 0)), p = l[0];
      const fresh = l.filter(x => !seen.has(hid("pos:" + acc.login + ":" + x.id)));
      if (!fresh.length) continue;
      const id = hid("pos:" + acc.login + ":" + fresh[0].id);
      for (let k = 0; k < fresh.length; k++) seen.add(hid("pos:" + acc.login + ":" + fresh[k].id));
      if (fresh.length < l.length || first || prefs.trades === false || !p.t || now - p.t * 1000 > RECENT_MS) continue;
      const d = Math.max.apply(null, [p.open, p.sl].concat(l.map(x => x.tp)).map(digits)), f = v => v ? Number(v).toFixed(d) : "none";
      out.push({ id, title: (p.side === "buy" ? "BUY " : "SELL ") + p.sym + ": " + l.length + " position" + (l.length > 1 ? "s" : "") + " opened",
        body: "Entry " + f(p.open) + " · SL " + f(p.sl) + " · " + l.map(x => "TP" + x.tpn + " " + f(x.tp)).join(" · "),
        channelId: CHANNEL, smallIcon: ICON, autoCancel: true });
    }
    // rejected trades, broker disconnects, Algo Trading off (sent by the EA)
    const evs = trap ? acc.events || [] : [];
    for (let k = 0; k < evs.length; k++) {
      const ev = evs[k];
      if (["rej", "disc", "algo", "conn", "lic"].indexOf(ev.k) < 0) continue;
      const id = hid("ev:" + acc.login + ":" + ev.t + ":" + ev.txt);
      if (seen.has(id)) continue;
      seen.add(id);
      if (first || prefs.errors === false || now - ev.t * 1000 > RECENT_MS) continue;
      const title = ev.k === "rej" ? "Trade rejected" + (ev.sym ? ": " + ev.sym : "") : ev.k === "conn" ? "DarkEngine: back to normal" : "DarkEngine: " + (ev.k === "disc" ? "broker disconnected" : ev.k === "lic" ? "licence" : "Algo Trading off");
      out.push({ id, title, body: ev.txt, channelId: CHANNEL, smallIcon: ICON, autoCancel: true });
    }
    // the EA stopped sending (MT5 or VPS closed)
    const offKey = "off:" + acc.login, off = acc.updated && now - acc.updated * 1000 > 15 * 60000, wasOff = kvGet(offKey, false);
    if (trap && acc.updated && !!off !== !!wasOff) {
      kvSet(offKey, !!off);
      if (!first && prefs.errors !== false)
        out.push({ id: hid(offKey + ":" + (off ? acc.updated : now)), title: off ? "EA offline for " + left(now - acc.updated * 1000) : "EA back online",
          body: off ? "Nothing from " + acc.login + " since " + timeIn(acc.updated, tz) + lbl + ". Check the VPS and MT5." : acc.login + " is syncing again.",
          channelId: CHANNEL, smallIcon: ICON, autoCancel: true });
    }
    const news = acc.news || [];
    for (let k = 0; k < news.length; k++) {
      const n = news[k], t = n.t * 1000;
      if (t <= now) continue;
      const id = hid("news:" + n.t + ":" + n.cur + ":" + n.name);
      let title = "", body = "";
      if (n.pr && prefs.preds !== false) {
        title = n.cur + " " + n.name + ": " + n.pr.sym + " " + n.pr.side;
        body = "Release at " + timeIn(n.t, tz) + lbl + (n.pr.conf >= 0 ? " (" + n.pr.conf + "% right before)" : "") + ". " + (n.pr.why || "");
      } else continue;
      if (sched[id] === title) continue;                // already scheduled with this call
      const at = t - lead;
      if (at > now) out.push({ id, title, body, scheduleAt: new Date(at), channelId: CHANNEL, smallIcon: ICON, autoCancel: true });
      else if (!seen.has(id)) out.push({ id, title, body, channelId: CHANNEL, smallIcon: ICON, autoCancel: true });
      sched[id] = title; seen.add(id);
    }
  }
  if (out.length) CapacitorNotifications.schedule(out.slice(0, 12));
  for (const k of Object.keys(sched).slice(0, -300)) delete sched[k];
  kvSet("sched", sched);
  kvSet("seen", Array.from(seen).slice(-600));
  kvSet("init", true);
}

addEventListener("checkTrades", async (resolve, reject, args) => {
  try { await check(); } catch (e) { console.log("DarkEngine check failed: " + e); }
  resolve();
});

addEventListener("saveAuth", (resolve, reject, args) => {
  try { if (args && args.uid) kvSet("auth", args); } catch (e) {}
  resolve();
});

addEventListener("clearAuth", (resolve, reject, args) => {
  try { CapacitorKV.remove("auth"); } catch (e) {}
  resolve();
});

addEventListener("getState", (resolve, reject, args) => {
  resolve({ seen: kvGet("seen", []), signedIn: !!kvGet("auth", null) });
});

addEventListener("markSeen", (resolve, reject, args) => {
  try {
    const seen = new Set(kvGet("seen", []));
    const ids = (args && args.ids) || [];
    for (let i = 0; i < ids.length; i++) seen.add(Number(ids[i]));
    kvSet("seen", Array.from(seen).slice(-600));
    if (args && args.sched) kvSet("sched", Object.assign(kvGet("sched", {}), args.sched));
    kvSet("init", true);
  } catch (e) {}
  resolve();
});
