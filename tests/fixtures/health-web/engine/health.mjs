const k = () => new Array(1440).fill(null);
function Gt(t) {
  return { v: 1, date: t, hr: k(), hrMin: k(), hrMax: k(), hrN: k(), steps: k(), hrv: k() };
}
function b(t) {
  return Date.parse(`${t}T00:00:00Z`);
}
function G(t) {
  return new Date(t).toISOString().slice(0, 10);
}
function Kt(t, e) {
  const n = [];
  for (let s = b(t), i = b(e); s <= i; s += 864e5) n.push(G(s));
  return n;
}
const $t = (t) => Math.round(t * 10) / 10;
function zt(t, e) {
  const n = b(t), s = new Array(1440).fill(0), i = new Array(1440).fill(0);
  let o = !1;
  const r = { hr: k(), hrMin: k(), hrMax: k(), hrN: k() };
  for (const a of e) {
    if (!Number.isFinite(a.bpm) || a.bpm < 25 || a.bpm > 240) continue;
    const l = Math.floor((a.t - n) / 6e4);
    l < 0 || l >= 1440 || (s[l] += a.bpm, a.moving !== void 0 && (o = !0), a.moving && (i[l] += 1), r.hrN[l] = (r.hrN[l] ?? 0) + 1, r.hrMin[l] = Math.min(r.hrMin[l] ?? 1 / 0, a.bpm), r.hrMax[l] = Math.max(r.hrMax[l] ?? -1 / 0, a.bpm));
  }
  for (let a = 0; a < 1440; a++) {
    const l = r.hrN[a];
    l && (r.hr[a] = $t(s[a] / l));
  }
  return o ? { ...r, move: r.hrN.map((a, l) => a ? Math.round(100 * i[l] / a) / 100 : null) } : r;
}
function Jt(t, e) {
  const n = b(t), s = new Array(1440).fill(0), i = new Array(1440).fill(0);
  for (const o of e) {
    if (!Number.isFinite(o.rmssd) || o.rmssd <= 0 || o.rmssd > 300) continue;
    const r = Math.floor((o.t - n) / 6e4);
    r < 0 || r >= 1440 || (s[r] += o.rmssd, i[r] += 1);
  }
  return i.map((o, r) => o ? $t(s[r] / o) : null);
}
function Vt(t, e) {
  const n = b(t), s = n + 864e5, i = new Array(1440).fill(0), o = new Array(1440).fill(!1);
  for (const r of e) {
    if (!Number.isFinite(r.count) || r.count < 0 || !(r.end > r.start)) continue;
    const a = Math.max(r.start, n), l = Math.min(r.end, s);
    if (l <= a) continue;
    const f = r.end - r.start;
    for (let m = Math.floor((a - n) / 6e4); m < 1440 && n + m * 6e4 < l; m++) {
      const c = Math.max(a, n + m * 6e4), S = Math.min(l, n + (m + 1) * 6e4);
      S <= c || (i[m] += r.count * (S - c) / f, o[m] = !0);
    }
  }
  return i.map((r, a) => o[a] ? Math.round(r) : null);
}
function gt(t, e, n) {
  const s = n && n.date === t ? { ...n } : Gt(t);
  if (delete s.demo, e.hr) {
    delete s.move;
    const i = s.ble ? { hr: s.hr, hrMin: s.hrMin, hrMax: s.hrMax, hrN: s.hrN, ble: s.ble } : null;
    Object.assign(s, zt(t, e.hr)), delete s.ble, i && Pt(s, i, 0);
  }
  return e.steps && (s.steps = Vt(t, e.steps)), e.hrv && (s.hrv = Jt(t, e.hrv)), s;
}
function Pt(t, e, n) {
  if (!e.ble) return;
  const s = t.ble ? [...t.ble] : k();
  for (let o = n; o < 1440; o++) s[o] = null;
  let i = !1;
  for (let o = 0; o < 1440; o++)
    o >= n && e.ble[o] === 1 && t.hr[o] == null && e.hr[o] != null && (t.hr[o] = e.hr[o], t.hrMin[o] = e.hrMin[o] ?? null, t.hrMax[o] = e.hrMax[o] ?? null, t.hrN[o] = e.hrN[o] ?? null, s[o] = 1), s[o] === 1 && (i = !0);
  i ? t.ble = s : delete t.ble;
}
function Zt(t) {
  return t.hr.some((e) => e !== null) || t.steps.some((e) => e !== null) || t.hrv.some((e) => e !== null);
}
const qt = 60;
function Wt(t, e = "any") {
  if (!t) return null;
  for (let n = 1439; n >= 0; n--) {
    const s = t.hr[n] != null && t.ble?.[n] !== 1, i = t.steps[n] != null;
    if (e === "hr" ? s : e === "steps" ? i : s || i) return n;
  }
  return null;
}
function Nt(t, e, n = "any") {
  const s = b(t);
  if (!e || e.demo || e.date !== t) return s;
  const i = Wt(e, n);
  return i === null ? s : s + Math.max(0, i - qt) * 6e4;
}
function bt(t, e, n, s) {
  if (!n || n.demo || n.date !== t) return gt(t, e, n);
  const i = Math.max(0, Math.min(1440, Math.floor((s - b(t)) / 6e4))), o = gt(t, e, null), r = { ...n, hr: [...n.hr], hrMin: [...n.hrMin], hrMax: [...n.hrMax], hrN: [...n.hrN], steps: [...n.steps], hrv: [...n.hrv] };
  delete r.demo;
  const a = [];
  e.hr && a.push("hr", "hrMin", "hrMax", "hrN"), e.steps && a.push("steps"), e.hrv && a.push("hrv");
  for (const l of a) for (let f = i; f < 1440; f++) r[l][f] = o[l][f] ?? null;
  if (e.hr && n.ble && Pt(r, n, i), e.hr && (o.move || n.move)) {
    const l = n.move ? [...n.move] : k();
    for (let f = i; f < 1440; f++) l[f] = o.move?.[f] ?? null;
    r.move = l;
  }
  return r;
}
function Xt(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
function V(t, e) {
  const n = /* @__PURE__ */ new Date(`${t}T00:00:00`);
  return n.setDate(n.getDate() + e), Xt(n);
}
const Qt = "https://health.googleapis.com/v4";
class q extends Error {
  constructor(e, n, s) {
    super(e), this.status = n, this.reason = s;
  }
}
class te extends q {
}
class ee extends q {
}
const tt = {
  heartRate: { path: "heart-rate", field: "heart_rate.sample_time.physical_time", scope: "metrics" },
  hrv: { path: "heart-rate-variability", field: "heart_rate_variability.sample_time.physical_time", scope: "metrics" },
  steps: { path: "steps", field: "steps.interval.start_time", scope: "activity" }
}, et = {
  restingHr: { path: "daily-resting-heart-rate", field: "daily_resting_heart_rate", scope: "metrics" },
  hrv: { path: "daily-heart-rate-variability", field: "daily_heart_rate_variability", scope: "metrics" },
  respRate: { path: "daily-respiratory-rate", field: "daily_respiratory_rate", scope: "metrics" },
  spo2: { path: "daily-oxygen-saturation", field: "daily_oxygen_saturation", scope: "metrics" },
  temp: { path: "daily-sleep-temperature-derivations", field: "daily_sleep_temperature_derivations", scope: "metrics" }
}, _ = (t) => t && typeof t == "object" && !Array.isArray(t) ? t : void 0, w = (t) => {
  const e = typeof t == "number" ? t : typeof t == "string" && t.trim() !== "" ? Number(t) : NaN;
  return Number.isFinite(e) ? e : void 0;
}, R = (t) => typeof t == "string" && t ? t : void 0, h = (t, ...e) => {
  if (t) {
    for (const n of e) if (t[n] !== void 0) return t[n];
  }
}, K = (t) => {
  if (typeof t == "string") {
    const n = Date.parse(t);
    return Number.isFinite(n) ? n : void 0;
  }
  const e = _(t);
  if (e)
    return K(h(e, "physicalTime", "physical_time"));
};
function Yt(t) {
  if (typeof t == "string" && /^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const e = _(t);
  if (!e) return;
  const n = _(e.date) ?? e, s = w(n.year), i = w(n.month), o = w(n.day);
  if (!(!s || !i || !o))
    return `${s}-${String(i).padStart(2, "0")}-${String(o).padStart(2, "0")}`;
}
function ne(t) {
  const e = _(h(_(t), "heartRate", "heart_rate")), n = K(h(e, "sampleTime", "sample_time")), s = w(h(e, "beatsPerMinute", "beats_per_minute"));
  if (n === void 0 || s === void 0) return null;
  const i = R(h(_(h(e, "metadata")), "motionContext", "motion_context"));
  return { t: n, bpm: s, ...i && i !== "MOTION_CONTEXT_UNSPECIFIED" ? { moving: i !== "SEDENTARY" } : {} };
}
function se(t) {
  const e = _(h(_(t), "heartRateVariability", "heart_rate_variability")), n = K(h(e, "sampleTime", "sample_time")), s = w(h(e, "rootMeanSquareOfSuccessiveDifferencesMilliseconds", "root_mean_square_of_successive_differences_milliseconds", "rmssd"));
  return n === void 0 || s === void 0 ? null : { t: n, rmssd: s };
}
function re(t) {
  const e = _(h(_(t), "steps")), n = _(h(e, "interval")), s = K(h(n, "startTime", "start_time")), i = K(h(n, "endTime", "end_time")), o = w(h(e, "count"));
  return s === void 0 || i === void 0 || o === void 0 ? null : { start: s, end: i, count: o };
}
function oe(t, e) {
  const n = _(e), s = _(h(n, ...{
    restingHr: ["dailyRestingHeartRate", "daily_resting_heart_rate"],
    hrv: ["dailyHeartRateVariability", "daily_heart_rate_variability"],
    respRate: ["dailyRespiratoryRate", "daily_respiratory_rate"],
    spo2: ["dailyOxygenSaturation", "daily_oxygen_saturation"],
    temp: ["dailySleepTemperatureDerivations", "daily_sleep_temperature_derivations"]
  }[t])), i = Yt(h(s, "date"));
  if (!s || !i) return null;
  const o = {};
  if (t === "restingHr") {
    const r = w(h(s, "beatsPerMinute"));
    r && (o.restingHr = r);
  }
  if (t === "hrv") {
    const r = w(h(s, "averageHeartRateVariabilityMilliseconds")), a = w(h(s, "deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds")), l = w(h(s, "nonRemHeartRateBeatsPerMinute"));
    r && (o.hrvRmssd = r), a && (o.hrvDeepRmssd = a), l && (o.nonRemHr = l);
  }
  if (t === "respRate") {
    const r = w(h(s, "breathsPerMinute", "averageBreathsPerMinute", "fullSleepBreathsPerMinute"));
    r && (o.respRate = r);
  }
  if (t === "spo2") {
    const r = w(h(s, "averagePercentage", "percentage", "averageOxygenSaturationPercentage"));
    r && (o.spo2 = r);
  }
  if (t === "temp") {
    const r = w(h(s, "nightlyTemperatureCelsius", "nightly_temperature_celsius")), a = w(h(s, "baselineTemperatureCelsius", "baseline_temperature_celsius"));
    r !== void 0 && (o.tempNightly = r), a !== void 0 && (o.tempBaseline = a), r !== void 0 && a !== void 0 && (o.tempDelta = Math.round((r - a) * 100) / 100);
  }
  return Object.keys(o).length ? [i, o] : null;
}
function ie(t, e) {
  const n = _(h(_(t), "sleep")), s = _(h(n, "interval")), i = h(s, "civilEndTime", "civil_end_time"), o = typeof i == "string" && /^\d{4}-\d{2}-\d{2}/.test(i) ? i.slice(0, 10) : Yt(h(_(i), "date")), r = K(h(s, "startTime", "start_time")), a = K(h(s, "endTime", "end_time"));
  if (r === void 0 || a === void 0 || a <= r) return null;
  const l = _(h(n, "metadata"));
  if (h(l, "main") === !1) return null;
  const f = _(h(n, "summary")), m = w(h(f, "minutesInSleepPeriod")) ?? Math.round((a - r) / 6e4), c = w(h(f, "minutesAsleep")), S = w(h(f, "minutesAwake")) ?? (c !== void 0 ? m - c : void 0);
  if (c === void 0) return null;
  const T = Array.isArray(h(f, "stagesSummary")) ? h(f, "stagesSummary") : [], p = (x) => {
    const v = T.map(_).find((I) => h(I, "type") === x);
    return v ? w(h(v, "minutes")) : void 0;
  }, d = T.map(_).find((x) => h(x, "type") === "AWAKE"), y = {
    start: new Date(r).toISOString(),
    end: new Date(a).toISOString(),
    minutesAsleep: c,
    minutesAwake: S ?? 0,
    minutesInBed: m,
    efficiency: m > 0 ? Math.min(1, c / m) : 0
  }, g = p("DEEP"), A = p("LIGHT"), M = p("REM");
  g !== void 0 && (y.deepMin = g), A !== void 0 && (y.lightMin = A), M !== void 0 && (y.remMin = M);
  const E = d ? w(h(d, "count")) : void 0;
  E !== void 0 && (y.wakeCount = E);
  const Y = w(h(f, "minutesToFallAsleep"));
  return Y !== void 0 && (y.minutesToFallAsleep = Y), [o ?? e(a), y];
}
function ae(t) {
  const e = _(t), n = R(h(e, "name"));
  if (!e || !n) return null;
  const s = { id: n, model: R(h(e, "deviceVersion", "displayName", "model")) ?? "Fitbit device" }, i = R(h(e, "deviceType"));
  i && (s.type = i);
  const o = w(h(e, "batteryLevel"));
  o !== void 0 && (s.battery = o);
  const r = R(h(e, "batteryStatus"));
  r && (s.batteryStatus = r);
  const a = R(h(e, "lastSyncTime"));
  return a && (s.lastSyncTime = a), s;
}
const at = (t) => new Promise((e) => setTimeout(e, t)), Ut = /* @__PURE__ */ new WeakSet(), le = (t) => Ut.has(t), ce = 200;
class ue {
  constructor(e) {
    this.http = e;
  }
  last = 0;
  async throttle() {
    const e = this.last + ce - Date.now();
    e > 0 && await (this.http.sleep ?? at)(e), this.last = Date.now();
  }
  async get(e, n = {}) {
    const s = new URLSearchParams(n).toString(), i = `${Qt}${e}${s ? `?${s}` : ""}`;
    let o = !1, r = 0;
    for (let a = 0; a < 5; a++) {
      await this.throttle();
      const l = await this.http.token(o);
      let f;
      try {
        f = await this.http.fetchFn(i, { headers: { Authorization: `Bearer ${l}`, Accept: "application/json" } });
      } catch (p) {
        if (!(p instanceof TypeError) || r++ >= 1) throw p;
        await (this.http.sleep ?? at)(1e3 + Math.random() * 500);
        continue;
      }
      if (f.status === 401 && !o) {
        o = !0;
        continue;
      }
      if ((f.status === 500 || f.status === 502) && r++ < 1) {
        await (this.http.sleep ?? at)(1e3 + Math.random() * 500);
        continue;
      }
      if (f.status === 429 || f.status === 503 || f.status === 504) {
        await (this.http.sleep ?? at)(Math.min(3e4, 1e3 * 2 ** a + Math.random() * 500));
        continue;
      }
      let m = {};
      try {
        m = await f.json();
      } catch {
      }
      if (f.ok) return m;
      const c = _(m.error), S = fe(c), T = R(c?.message) ?? `Google Health answered ${f.status}`;
      throw S === "ACCOUNT_NOT_LINKED" ? new te(T, f.status, S) : f.status === 401 ? new ee(T, f.status, S) : new q(T, f.status, S);
    }
    throw new q("Google Health is busy; try again in a minute.", 429);
  }
  /** Every page of a list (bounded: `maxPages`). F79: when pages remain, the list is marked truncated (`isTruncated`). */
  async listAll(e, n, s, i = 40) {
    const o = [];
    let r;
    for (let a = 0; a < i; a++) {
      const l = await this.get(`/users/me/dataTypes/${e}/dataPoints`, { filter: n, pageSize: String(s), ...r ? { pageToken: r } : {} });
      if (Array.isArray(l.dataPoints) && o.push(...l.dataPoints), r = R(l.nextPageToken), !r) break;
    }
    return r && Ut.add(o), o;
  }
  /** Physical-time window [from, to) of a sample or interval type. */
  minuteData(e, n, s) {
    const i = tt[e], o = `${i.field} >= "${new Date(n).toISOString()}" AND ${i.field} < "${new Date(s).toISOString()}"`;
    return this.listAll(i.path, o, 1e4, 200);
  }
  dailyCamel = !1;
  /** Civil dates [from, to] of a daily type. The filter field's case is undocumented: snake first, camel on a filter error. */
  async dailyData(e, n, s) {
    const i = et[e], o = (r) => {
      const a = r ? i.field.replace(/_([a-z])/g, (l, f) => f.toUpperCase()) : i.field;
      return `${a}.date >= "${n}" AND ${a}.date < "${s}"`;
    };
    try {
      return await this.listAll(i.path, o(this.dailyCamel), 1e3);
    } catch (r) {
      if (!(r instanceof q) || r.status !== 400 || this.dailyCamel) throw r;
      return this.dailyCamel = !0, this.listAll(i.path, o(!0), 1e3);
    }
  }
  /** Sleep sessions ending in [from, to) (civil end time). Page size max 25. */
  sleepData(e, n) {
    return this.listAll("sleep", `sleep.interval.civil_end_time >= "${e}T00:00:00" AND sleep.interval.civil_end_time < "${n}T00:00:00"`, 25);
  }
  async identity() {
    const e = await this.get("/users/me/identity"), n = R(e.healthUserId);
    return n ? { healthUserId: n } : {};
  }
  async devices() {
    const e = await this.get("/users/me/pairedDevices", { pageSize: "100" });
    return (Array.isArray(e.pairedDevices) ? e.pairedDevices : []).map(ae).filter((n) => n !== null);
  }
}
function fe(t) {
  const e = Array.isArray(t?.details) ? t.details : [];
  for (const i of e) {
    const o = R(_(i)?.reason);
    if (o) return o;
  }
  const n = R(t?.status), s = R(t?.message) ?? "";
  return /ACCOUNT_NOT_LINKED/.test(s) ? "ACCOUNT_NOT_LINKED" : n;
}
const he = "https://oauth2.googleapis.com/token";
class C extends Error {
}
class de {
  constructor(e, n, s, i = fetch) {
    this.client = e, this.refreshToken = n, this.access = s, this.fetchFn = i;
  }
  async token(e = !1) {
    if (!e && this.access && this.access.expiresAt > Date.now() + 6e4) return this.access.token;
    const n = await this.fetchFn(he, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.client.id, client_secret: this.client.secret, refresh_token: this.refreshToken, grant_type: "refresh_token" }).toString()
    }), s = await n.json();
    if (!n.ok || !s.access_token)
      throw s.error === "invalid_grant" ? new C('Google sign-in expired: run `krnl health connect` again. (A Google project left in "Testing" ends sign-ins after 7 days; set it to "In production".)') : new Error(`Google answered ${n.status}`);
    return this.access = { token: s.access_token, expiresAt: Date.now() + (s.expires_in ?? 3600) * 1e3 }, s.access_token;
  }
}
const nt = "health:daily", st = "health:status", _t = "health:forgotten", Ct = /^health:day:(\d{4}-\d{2}-\d{2})$/, xt = /^coach:([A-Za-z0-9_-]{1,64}):log:(\d{4}-\d{2})$/, It = (t) => `health:day:${t}`;
function Oe(t) {
  return t === nt || t === st || t === _t || Ct.test(t) || xt.test(t);
}
const z = (t) => typeof t == "object" && t !== null && !Array.isArray(t), ye = (t) => typeof t == "number" && Number.isFinite(t) ? t : null;
function H(t) {
  return Array.isArray(t) ? `[${t.map((e) => e === void 0 ? "null" : H(e)).join(",")}]` : z(t) ? `{${Object.keys(t).filter((n) => t[n] !== void 0).sort().map((n) => `${JSON.stringify(n)}:${H(t[n])}`).join(",")}}` : JSON.stringify(t ?? null);
}
const yt = (t, e) => H(t) === H(e);
function Ht(t, e) {
  return H(t) >= H(e) ? t : e;
}
const ct = ["hr", "hrMin", "hrMax", "hrN", "steps", "hrv", "move", "ble"];
function kt(t, e) {
  const n = t[e], s = new Array(1440).fill(null);
  if (!Array.isArray(n)) return s;
  for (let i = 0; i < 1440; i++) s[i] = ye(n[i]);
  return s;
}
function me(t, e) {
  const n = t, s = e, i = Object.fromEntries(ct.map((c) => [c, kt(n, c)])), o = Object.fromEntries(ct.map((c) => [c, kt(s, c)])), r = Object.fromEntries(ct.map((c) => [c, new Array(1440).fill(null)]));
  let a = !1, l = !1;
  for (let c = 0; c < 1440; c++) {
    i.hr[c], o.hr[c];
    const S = (M) => {
      const E = M.hr[c] ?? null;
      return E === null ? [0] : [1, (M.ble[c] ?? 0) > 0 ? 0 : 1, M.hrN[c] ?? 0, E, M.hrMin[c] ?? -1, M.hrMax[c] ?? -1];
    }, T = S(i), p = S(o);
    let d = !1;
    for (let M = 0; M < Math.max(T.length, p.length); M++) {
      const E = (p[M] ?? -1 / 0) - (T[M] ?? -1 / 0);
      if (E !== 0) {
        d = E > 0;
        break;
      }
    }
    const y = d ? o : i;
    r.hr[c] = y.hr[c] ?? null, r.hrMin[c] = r.hr[c] === null ? null : y.hrMin[c] ?? null, r.hrMax[c] = r.hr[c] === null ? null : y.hrMax[c] ?? null, r.hrN[c] = r.hr[c] === null ? null : y.hrN[c] ?? null, r.ble[c] = r.hr[c] !== null && (y.ble[c] ?? 0) > 0 ? 1 : null;
    const g = (M, E) => {
      const Y = [M, E].filter((x) => x != null);
      return Y.length ? Math.max(...Y) : null;
    };
    r.hrv[c] = g(i.hrv[c], o.hrv[c]), r.move[c] = g(i.move[c], o.move[c]);
    const A = [i.steps[c], o.steps[c]].filter((M) => M != null);
    r.steps[c] = A.length ? Math.max(...A) : null, r.move[c] !== null && (a = !0), r.ble[c] !== null && (l = !0);
  }
  const m = { v: 1, date: typeof n.date == "string" ? n.date : String(s.date ?? ""), hr: r.hr, hrMin: r.hrMin, hrMax: r.hrMax, hrN: r.hrN, steps: r.steps, hrv: r.hrv };
  return a && (m.move = r.move), l && (m.ble = r.ble), m;
}
function pe(t, e) {
  if (t === void 0) return e;
  if (e === void 0) return t;
  if (typeof t == "number" && typeof e == "number") return t >= e ? t : e;
  const n = (s) => z(s) && typeof s.minutesInBed == "number" ? s.minutesInBed : -1;
  return n(t) !== n(e) ? n(t) > n(e) ? t : e : Ht(t, e);
}
function ge(t, e) {
  const n = {};
  for (const s of [.../* @__PURE__ */ new Set([...Object.keys(t), ...Object.keys(e)])].sort()) {
    if (s === "demo") continue;
    const i = pe(t[s], e[s]);
    i !== void 0 && (n[s] = i);
  }
  return n;
}
function ve(t, e) {
  const n = {}, s = z(t.days) ? t.days : {}, i = z(e.days) ? e.days : {};
  for (const o of [.../* @__PURE__ */ new Set([...Object.keys(s), ...Object.keys(i)])].sort()) {
    const r = s[o], a = i[o], l = r && a ? ge(r, a) : r ?? a;
    l && (n[o] = l);
  }
  return { v: 1, days: n };
}
function _e(t) {
  const e = { v: 1 };
  return t.devices && (e.devices = t.devices.map((n) => {
    const s = { id: n.id, model: n.model };
    return n.type !== void 0 && (s.type = n.type), n.battery !== void 0 && (s.battery = n.battery), n.batteryStatus !== void 0 && (s.batteryStatus = n.batteryStatus), n.lastSyncTime !== void 0 && (s.lastSyncTime = n.lastSyncTime), s;
  })), t.lastSyncAt && (e.lastSyncAt = t.lastSyncAt), e;
}
const St = (t, e) => t === void 0 ? e : e === void 0 || t >= e ? t : e;
function Se(t, e) {
  const n = [t.lastSyncAt ?? "", H(t.devices ?? null)], s = [e.lastSyncAt ?? "", H(e.devices ?? null)], i = n[0] !== s[0] ? n[0] > s[0] ? t : e : n[1] >= s[1] ? t : e, o = { v: 1 };
  i.devices && (o.devices = i.devices);
  const r = St(t.lastSyncAt, e.lastSyncAt);
  return r && (o.lastSyncAt = r), o;
}
function Me(t, e) {
  return { v: 1, at: St(t.at, e.at) ?? t.at };
}
const mt = (t) => typeof t.id == "string" && t.id ? t.id : null, rt = (t) => typeof t.at == "string" ? t.at : "";
function De(t, e) {
  return e ? t.map((n) => n.usesHealth !== !0 || rt(n) > e ? n : n.type === "shown" && n.text !== "" && n.text !== void 0 ? { ...n, text: "" } : n.type === "verdict" && n.words !== vt ? { ...n, words: vt, effect: 0, interval: [0, 0] } : n) : t;
}
const vt = "Based on health data that was deleted.", Rt = (t) => t.type === "shown" && t.text === "" || t.type === "verdict" && t.words === vt;
function Ae(t) {
  let e = null;
  for (const n of t) n.type === "healthForgotten" && (e === null || rt(n) > e) && (e = rt(n));
  return e;
}
function we(t, e, n = null) {
  const s = /* @__PURE__ */ new Map();
  for (const a of [...Array.isArray(t.events) ? t.events : [], ...Array.isArray(e.events) ? e.events : []]) {
    if (!z(a)) continue;
    const l = mt(a);
    if (!l) continue;
    const f = s.get(l);
    if (!f) {
      s.set(l, a);
      continue;
    }
    const m = Rt(f), c = Rt(a);
    s.set(l, m !== c ? m ? f : a : Ht(f, a));
  }
  const i = [...s.values()], o = St(Ae(i) ?? void 0, n ?? void 0) ?? null;
  return { v: 1, events: De(i, o).sort((a, l) => rt(a).localeCompare(rt(l)) || (mt(a) ?? "").localeCompare(mt(l) ?? "")) };
}
function Te(t, e) {
  const n = Date.parse(`${t.date}T00:00:00Z`);
  if (!Number.isFinite(n)) return null;
  const s = Math.floor((e - n) / 6e4);
  if (s <= 0) return t;
  if (s >= 1440) return null;
  const i = JSON.parse(JSON.stringify(t));
  let o = !1;
  for (const r of ct) {
    const a = i[r];
    if (Array.isArray(a))
      for (let l = 0; l < a.length; l++)
        l < s ? a[l] = null : r === "hr" && a[l] !== null && (o = !0);
  }
  return o ? i : null;
}
function Ee(t, e, n, s = {}) {
  return z(e) ? z(n) ? Ct.test(t) ? me(e, n) : t === nt ? ve(e, n) : t === st ? Se(e, n) : t === _t ? Me(e, n) : xt.test(t) ? we(e, n, s.forgottenAt ?? null) : null : e : n;
}
const Ne = 14, pt = 90, be = 15 * 6e4, Ot = 7;
class Ie extends Error {
  constructor() {
    super("Stopped: your stored health data was forgotten while the sync ran.");
  }
}
async function ke(t) {
  const { store: e, api: n, now: s, ymdOf: i } = t, o = e.readState(), r = G(s), a = t.notBefore !== null && t.notBefore !== void 0 && Number.isFinite(t.notBefore) && t.notBefore < s ? t.notBefore : null, l = a !== null ? G(a) : null, f = t.days !== void 0 && Number.isFinite(t.days) ? t.days : void 0, m = Math.min(pt, Math.max(1, Math.round(f ?? Ne))), c = b(r) - Ot * 864e5;
  let S = c;
  for (let v = b(r); v >= c; v -= 864e5) {
    const I = e.readDay(G(v));
    if (I && !I.demo && I.hr.some((O, F) => O !== null && I.ble?.[F] !== 1)) {
      S = v;
      break;
    }
  }
  let T = f !== void 0 || !o.minutesThrough ? G(s - (m - 1) * 864e5) : G(Math.max(c, Math.min(b(o.minutesThrough) - 864e5, S)));
  l !== null && T < l && (T = l);
  const p = [], d = (v) => t.scopes.includes(v), y = {}, g = (v, I, O) => {
    const F = y[v] ?? (y[v] = { raw: 0, parsed: 0 });
    F.raw += I, F.parsed += O;
  }, A = { minuteDays: 0, heartRateMinutes: 0, nights: 0, devices: 0, errors: p, parse: y }, M = () => {
    t.alive?.();
  };
  let E = 0;
  const Y = /* @__PURE__ */ new Set();
  try {
    const v = G(s - (pt - 1) * 864e5), I = (o.refetchDays ?? []).filter((u) => u >= v && u < T && (l === null || u >= l));
    for (const u of [...I, ...Kt(T, r)]) {
      const D = e.readDay(u), U = f === void 0 && u === r && o.minutesThrough === r && !!D && !D.demo, $ = u === l && a !== null ? a : b(u), N = Math.max($, U ? Nt(u, D, "hr") : b(u)), J = Math.max($, U ? Nt(u, D, "steps") : b(u)), it = Math.min(b(u) + 864e5, s + 6e4), P = {}, ht = async (B, jt, Bt) => {
        if (d(tt[B].scope))
          try {
            const L = await n.minuteData(B, Bt, it);
            E++, le(L) && (p.push(`${tt[B].path} ${u}: more data than one read can hold; it is read again on the next sync`), Y.add(u));
            const Et = L.map(jt).filter((Lt) => Lt !== null);
            return g(tt[B].path, L.length, Et.length), Et;
          } catch (L) {
            if (L instanceof C) throw L;
            p.push(`${tt[B].path} ${u}: ${L.message}`);
            return;
          }
      }, At = await ht("heartRate", ne, N);
      At && (P.hr = At);
      const wt = await ht("steps", re, J - (J === $ && $ !== b(u) ? 0 : be));
      wt && (P.steps = wt);
      const Tt = await ht("hrv", se, N);
      Tt && (P.hrv = Tt), M();
      const dt = e.readDay(u) ?? D;
      let j = U ? bt(u, { ...P.steps ? { steps: P.steps } : {} }, bt(u, { ...P.hr ? { hr: P.hr } : {}, ...P.hrv ? { hrv: P.hrv } : {} }, dt, N), J) : gt(u, P, dt?.demo ? null : dt);
      u === l && a !== null && (j = Te(j, a)), j && (Zt(j) || D) && (e.writeDay(j), A.minuteDays++), j && (A.heartRateMinutes += j.hr.filter((B) => B !== null).length);
    }
    const O = i(s), F = Object.entries(e.readDaily().days).filter(([, u]) => !u.demo).map(([u]) => u).sort(), Ft = F[F.length - 1], ut = V(O, -(Ot + 3)), Mt = [V(o.dailyThrough ?? O, -3), Ft ?? ut].sort()[0];
    let W = e.readState().backfillDaily ? V(O, -pt) : f !== void 0 || !o.dailyThrough ? V(O, -m) : Mt < ut ? ut : Mt;
    const X = a !== null ? i(a) : null;
    X !== null && W <= X && (W = V(X, 1));
    const ft = V(O, 1), Q = {}, Dt = (u, D) => {
      X !== null && u <= X || (Q[u] = { ...Q[u], ...D });
    };
    if (W < ft) {
      for (const u of Object.keys(et))
        if (d(et[u].scope))
          try {
            const D = await n.dailyData(u, W, ft);
            E++;
            let U = 0;
            for (const $ of D) {
              const N = oe(u, $);
              N && (Dt(N[0], N[1]), U++);
            }
            g(et[u].path, D.length, U);
          } catch (D) {
            if (D instanceof C) throw D;
            p.push(`${et[u].path}: ${D.message}`);
          }
      if (d("sleep"))
        try {
          const u = await n.sleepData(W, ft);
          E++;
          const D = /* @__PURE__ */ new Map();
          for (const [$, N] of Object.entries(e.readDaily().days)) N.sleep?.end && D.set(N.sleep.end, $);
          let U = 0;
          for (const $ of u) {
            const N = ie($, i);
            if (!N) continue;
            U++;
            const J = D.get(N[1].end) ?? N[0], it = Q[J]?.sleep;
            (!it || N[1].minutesAsleep > it.minutesAsleep) && Dt(J, { sleep: N[1] });
          }
          g("sleep", u.length, U);
        } catch (u) {
          if (u instanceof C) throw u;
          p.push(`sleep: ${u.message}`);
        }
    }
    for (const [u, D] of Object.entries(y))
      D.raw > 0 && D.parsed === 0 && u !== "sleep" && p.push(`${u}: Google sent ${D.raw} values KRNL0 could not read (krnl health probe shows them)`);
    A.nights = Object.keys(Q).length, M(), A.nights && e.mergeDaily(Q, { replaceDemo: !0 });
    let ot = o.devices;
    if (d("settings"))
      try {
        ot = await n.devices(), E++, A.devices = ot.length;
      } catch (u) {
        if (u instanceof C) throw u;
        p.push(`devices: ${u.message}`);
      }
    if (M(), E === 0 && p.length) {
      const u = `Could not reach Google Health (${p[0]}).`;
      return e.patchState({ lastSyncError: u }), { ok: !1, reason: "failed", message: u };
    }
    e.patchState({
      connected: t.signedIn(),
      lastSyncAt: new Date(s).toISOString(),
      minutesThrough: r,
      dailyThrough: O,
      refetchDays: Y.size ? [...Y].sort() : void 0,
      backfillDaily: void 0,
      lastSyncError: p.length ? p[0] : void 0,
      ...ot ? { devices: ot } : {},
      lastSyncParse: y
    });
  } catch (v) {
    if (v instanceof Ie) return { ok: !1, reason: "failed", message: v.message };
    const I = v instanceof C ? v.message : v instanceof q ? `Google Health: ${v.message}` : v.message;
    return e.patchState({ lastSyncError: I, ...v instanceof C ? { connected: !1 } : {} }), { ok: !1, reason: v instanceof C ? "signIn" : "failed", message: I };
  }
  const x = Math.round(A.heartRateMinutes / 60);
  return {
    ok: !0,
    message: `Synced ${A.minuteDays} day${A.minuteDays === 1 ? "" : "s"} (${x} h of heart rate) and ${A.nights} night${A.nights === 1 ? "" : "s"}${p.length ? ` · ${p.length} part${p.length === 1 ? "" : "s"} failed (krnl health status)` : ""}.`,
    data: A
  };
}
const $e = 1, Z = (t) => typeof t == "object" && t !== null && !Array.isArray(t), lt = (t) => JSON.parse(JSON.stringify(t)), Re = ["metrics", "activity", "sleep", "settings"];
async function Pe(t) {
  const e = new Intl.DateTimeFormat("en-CA", { timeZone: t.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }), n = (d) => e.format(new Date(d)), s = /* @__PURE__ */ new Map();
  let i = null, o = { v: 1, connected: !0, ...Z(t.state) ? t.state : {} };
  const r = {
    readState: () => lt(o),
    patchState: (d) => {
      const y = { ...o, ...d, v: 1 };
      for (const g of Object.keys(y)) y[g] === void 0 && delete y[g];
      o = y;
    },
    readDay: (d) => {
      const y = s.get(d);
      if (y) return lt(y);
      const g = t.readDoc(It(d));
      return Z(g) && g.v === 1 && g.date === d && Array.isArray(g.hr) ? g : null;
    },
    writeDay: (d) => {
      s.set(d.date, lt(d));
    },
    readDaily: () => {
      if (i) return lt(i);
      const d = t.readDoc(nt);
      return Z(d) && Z(d.days) ? d : { v: 1, days: {} };
    },
    mergeDaily: (d) => {
      const y = r.readDaily();
      for (const [g, A] of Object.entries(d)) y.days[g] = { ...y.days[g], ...A };
      i = y;
    }
  }, a = new de(t.client, t.refreshToken, void 0, t.fetch), l = new ue({ fetchFn: t.fetch, token: (d) => a.token(d) }), f = t.readDoc(_t), m = Z(f) && typeof f.at == "string" ? Date.parse(f.at) : null, c = Re.filter((d) => t.scopes.includes(d));
  let S;
  try {
    S = await ke({ store: r, api: l, scopes: c, now: t.now, ymdOf: n, signedIn: () => !0, notBefore: m });
  } catch (d) {
    S = { ok: !1, reason: d instanceof C ? "signIn" : "failed", message: d.message };
  }
  const T = [];
  for (const [d, y] of s) {
    const g = It(d), A = t.readDoc(g);
    yt(A, y) || T.push({ name: g, body: y });
  }
  if (i && !yt(t.readDoc(nt), i) && T.push({ name: nt, body: i }), S.ok) {
    const d = _e(o), y = t.readDoc(st), g = Z(y) ? Ee(st, y, d) : d;
    yt(y, g) || T.push({ name: st, body: g });
  }
  const p = {};
  for (const d of ["minutesThrough", "dailyThrough", "lastSyncAt", "lastSyncError", "refetchDays", "devices"]) o[d] !== void 0 && (p[d] = o[d]);
  return { ok: S.ok, message: S.message, needsSignIn: S.reason === "signIn", writes: T, state: p };
}
export {
  $e as HEALTH_ENGINE,
  Oe as isDataDoc,
  Ee as mergeDataDoc,
  Pe as serverSync
};
