const R = () => new Array(1440).fill(null);
function Wt(t) {
  return { v: 1, date: t, hr: R(), hrMin: R(), hrMax: R(), hrN: R(), steps: R(), hrv: R() };
}
function b(t) {
  return Date.parse(`${t}T00:00:00Z`);
}
function L(t) {
  return new Date(t).toISOString().slice(0, 10);
}
function Zt(t, e) {
  const n = [];
  for (let s = b(t), i = b(e); s <= i; s += 864e5) n.push(L(s));
  return n;
}
const Ut = (t) => Math.round(t * 10) / 10;
function qt(t, e) {
  const n = b(t), s = new Array(1440).fill(0), i = new Array(1440).fill(0);
  let o = !1;
  const r = { hr: R(), hrMin: R(), hrMax: R(), hrN: R() };
  for (const a of e) {
    if (!Number.isFinite(a.bpm) || a.bpm < 25 || a.bpm > 240) continue;
    const c = Math.floor((a.t - n) / 6e4);
    c < 0 || c >= 1440 || (s[c] += a.bpm, a.moving !== void 0 && (o = !0), a.moving && (i[c] += 1), r.hrN[c] = (r.hrN[c] ?? 0) + 1, r.hrMin[c] = Math.min(r.hrMin[c] ?? 1 / 0, a.bpm), r.hrMax[c] = Math.max(r.hrMax[c] ?? -1 / 0, a.bpm));
  }
  for (let a = 0; a < 1440; a++) {
    const c = r.hrN[a];
    c && (r.hr[a] = Ut(s[a] / c));
  }
  return o ? { ...r, move: r.hrN.map((a, c) => a ? Math.round(100 * i[c] / a) / 100 : null) } : r;
}
function Xt(t, e) {
  const n = b(t), s = new Array(1440).fill(0), i = new Array(1440).fill(0);
  for (const o of e) {
    if (!Number.isFinite(o.rmssd) || o.rmssd <= 0 || o.rmssd > 300) continue;
    const r = Math.floor((o.t - n) / 6e4);
    r < 0 || r >= 1440 || (s[r] += o.rmssd, i[r] += 1);
  }
  return i.map((o, r) => o ? Ut(s[r] / o) : null);
}
function Qt(t, e) {
  const n = b(t), s = n + 864e5, i = new Array(1440).fill(0), o = new Array(1440).fill(!1);
  for (const r of e) {
    if (!Number.isFinite(r.count) || r.count < 0 || !(r.end > r.start)) continue;
    const a = Math.max(r.start, n), c = Math.min(r.end, s);
    if (c <= a) continue;
    const h = r.end - r.start;
    for (let m = Math.floor((a - n) / 6e4); m < 1440 && n + m * 6e4 < c; m++) {
      const l = Math.max(a, n + m * 6e4), A = Math.min(c, n + (m + 1) * 6e4);
      A <= l || (i[m] += r.count * (A - l) / h, o[m] = !0);
    }
  }
  return i.map((r, a) => o[a] ? Math.round(r) : null);
}
function _t(t, e, n) {
  const s = n && n.date === t ? { ...n } : Wt(t);
  if (delete s.demo, e.hr) {
    delete s.move;
    const i = s.ble ? { hr: s.hr, hrMin: s.hrMin, hrMax: s.hrMax, hrN: s.hrN, ble: s.ble } : null;
    Object.assign(s, qt(t, e.hr)), delete s.ble, i && jt(s, i, 0);
  }
  return e.steps && (s.steps = Qt(t, e.steps)), e.hrv && (s.hrv = Xt(t, e.hrv)), s;
}
function jt(t, e, n) {
  if (!e.ble) return;
  const s = t.ble ? [...t.ble] : R();
  for (let o = n; o < 1440; o++) s[o] = null;
  let i = !1;
  for (let o = 0; o < 1440; o++)
    o >= n && e.ble[o] === 1 && t.hr[o] == null && e.hr[o] != null && (t.hr[o] = e.hr[o], t.hrMin[o] = e.hrMin[o] ?? null, t.hrMax[o] = e.hrMax[o] ?? null, t.hrN[o] = e.hrN[o] ?? null, s[o] = 1), s[o] === 1 && (i = !0);
  i ? t.ble = s : delete t.ble;
}
function te(t) {
  return t.hr.some((e) => e !== null) || t.steps.some((e) => e !== null) || t.hrv.some((e) => e !== null);
}
const ee = 60;
function ne(t, e = "any") {
  if (!t) return null;
  for (let n = 1439; n >= 0; n--) {
    const s = t.hr[n] != null && t.ble?.[n] !== 1, i = t.steps[n] != null;
    if (e === "hr" ? s : e === "steps" ? i : s || i) return n;
  }
  return null;
}
function It(t, e, n = "any") {
  const s = b(t);
  if (!e || e.demo || e.date !== t) return s;
  const i = ne(e, n);
  return i === null ? s : s + Math.max(0, i - ee) * 6e4;
}
function Ot(t, e, n, s) {
  if (!n || n.demo || n.date !== t) return _t(t, e, n);
  const i = Math.max(0, Math.min(1440, Math.floor((s - b(t)) / 6e4))), o = _t(t, e, null), r = { ...n, hr: [...n.hr], hrMin: [...n.hrMin], hrMax: [...n.hrMax], hrN: [...n.hrN], steps: [...n.steps], hrv: [...n.hrv] };
  delete r.demo;
  const a = [];
  e.hr && a.push("hr", "hrMin", "hrMax", "hrN"), e.steps && a.push("steps"), e.hrv && a.push("hrv");
  for (const c of a) for (let h = i; h < 1440; h++) r[c][h] = o[c][h] ?? null;
  if (e.hr && n.ble && jt(r, n, i), e.hr && (o.move || n.move)) {
    const c = n.move ? [...n.move] : R();
    for (let h = i; h < 1440; h++) c[h] = o.move?.[h] ?? null;
    r.move = c;
  }
  return r;
}
function se(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
function W(t, e) {
  const n = /* @__PURE__ */ new Date(`${t}T00:00:00`);
  return n.setDate(n.getDate() + e), se(n);
}
const re = "https://health.googleapis.com/v4";
class q extends Error {
  constructor(e, n, s) {
    super(e), this.status = n, this.reason = s;
  }
}
class oe extends q {
}
class ie extends q {
}
const et = {
  heartRate: { path: "heart-rate", field: "heart_rate.sample_time.physical_time", scope: "metrics" },
  hrv: { path: "heart-rate-variability", field: "heart_rate_variability.sample_time.physical_time", scope: "metrics" },
  steps: { path: "steps", field: "steps.interval.start_time", scope: "activity" }
}, nt = {
  restingHr: { path: "daily-resting-heart-rate", field: "daily_resting_heart_rate", scope: "metrics" },
  hrv: { path: "daily-heart-rate-variability", field: "daily_heart_rate_variability", scope: "metrics" },
  respRate: { path: "daily-respiratory-rate", field: "daily_respiratory_rate", scope: "metrics" },
  spo2: { path: "daily-oxygen-saturation", field: "daily_oxygen_saturation", scope: "metrics" },
  temp: { path: "daily-sleep-temperature-derivations", field: "daily_sleep_temperature_derivations", scope: "metrics" }
}, _ = (t) => t && typeof t == "object" && !Array.isArray(t) ? t : void 0, D = (t) => {
  const e = typeof t == "number" ? t : typeof t == "string" && t.trim() !== "" ? Number(t) : NaN;
  return Number.isFinite(e) ? e : void 0;
}, $ = (t) => typeof t == "string" && t ? t : void 0, d = (t, ...e) => {
  if (t) {
    for (const n of e) if (t[n] !== void 0) return t[n];
  }
}, J = (t) => {
  if (typeof t == "string") {
    const n = Date.parse(t);
    return Number.isFinite(n) ? n : void 0;
  }
  const e = _(t);
  if (e)
    return J(d(e, "physicalTime", "physical_time"));
};
function Ct(t) {
  if (typeof t == "string" && /^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const e = _(t);
  if (!e) return;
  const n = _(e.date) ?? e, s = D(n.year), i = D(n.month), o = D(n.day);
  if (!(!s || !i || !o))
    return `${s}-${String(i).padStart(2, "0")}-${String(o).padStart(2, "0")}`;
}
function ae(t) {
  const e = _(d(_(t), "heartRate", "heart_rate")), n = J(d(e, "sampleTime", "sample_time")), s = D(d(e, "beatsPerMinute", "beats_per_minute"));
  if (n === void 0 || s === void 0) return null;
  const i = $(d(_(d(e, "metadata")), "motionContext", "motion_context"));
  return { t: n, bpm: s, ...i && i !== "MOTION_CONTEXT_UNSPECIFIED" ? { moving: i !== "SEDENTARY" } : {} };
}
function le(t) {
  const e = _(d(_(t), "heartRateVariability", "heart_rate_variability")), n = J(d(e, "sampleTime", "sample_time")), s = D(d(e, "rootMeanSquareOfSuccessiveDifferencesMilliseconds", "root_mean_square_of_successive_differences_milliseconds", "rmssd"));
  return n === void 0 || s === void 0 ? null : { t: n, rmssd: s };
}
function ce(t) {
  const e = _(d(_(t), "steps")), n = _(d(e, "interval")), s = J(d(n, "startTime", "start_time")), i = J(d(n, "endTime", "end_time")), o = D(d(e, "count"));
  return s === void 0 || i === void 0 || o === void 0 ? null : { start: s, end: i, count: o };
}
function fe(t, e) {
  const n = _(e), s = _(d(n, ...{
    restingHr: ["dailyRestingHeartRate", "daily_resting_heart_rate"],
    hrv: ["dailyHeartRateVariability", "daily_heart_rate_variability"],
    respRate: ["dailyRespiratoryRate", "daily_respiratory_rate"],
    spo2: ["dailyOxygenSaturation", "daily_oxygen_saturation"],
    temp: ["dailySleepTemperatureDerivations", "daily_sleep_temperature_derivations"]
  }[t])), i = Ct(d(s, "date"));
  if (!s || !i) return null;
  const o = {};
  if (t === "restingHr") {
    const r = D(d(s, "beatsPerMinute"));
    r && (o.restingHr = r);
  }
  if (t === "hrv") {
    const r = D(d(s, "averageHeartRateVariabilityMilliseconds")), a = D(d(s, "deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds")), c = D(d(s, "nonRemHeartRateBeatsPerMinute"));
    r && (o.hrvRmssd = r), a && (o.hrvDeepRmssd = a), c && (o.nonRemHr = c);
  }
  if (t === "respRate") {
    const r = D(d(s, "breathsPerMinute", "averageBreathsPerMinute", "fullSleepBreathsPerMinute"));
    r && (o.respRate = r);
  }
  if (t === "spo2") {
    const r = D(d(s, "averagePercentage", "percentage", "averageOxygenSaturationPercentage"));
    r && (o.spo2 = r);
  }
  if (t === "temp") {
    const r = D(d(s, "nightlyTemperatureCelsius", "nightly_temperature_celsius")), a = D(d(s, "baselineTemperatureCelsius", "baseline_temperature_celsius"));
    r !== void 0 && (o.tempNightly = r), a !== void 0 && (o.tempBaseline = a), r !== void 0 && a !== void 0 && (o.tempDelta = Math.round((r - a) * 100) / 100);
  }
  return Object.keys(o).length ? [i, o] : null;
}
function ue(t, e) {
  const n = _(d(_(t), "sleep")), s = _(d(n, "interval")), i = d(s, "civilEndTime", "civil_end_time"), o = typeof i == "string" && /^\d{4}-\d{2}-\d{2}/.test(i) ? i.slice(0, 10) : Ct(d(_(i), "date")), r = J(d(s, "startTime", "start_time")), a = J(d(s, "endTime", "end_time"));
  if (r === void 0 || a === void 0 || a <= r) return null;
  const c = _(d(n, "metadata"));
  if (d(c, "main") === !1) return null;
  const h = _(d(n, "summary")), m = D(d(h, "minutesInSleepPeriod")) ?? Math.round((a - r) / 6e4), l = D(d(h, "minutesAsleep")), A = D(d(h, "minutesAwake")) ?? (l !== void 0 ? m - l : void 0);
  if (l === void 0) return null;
  const w = Array.isArray(d(h, "stagesSummary")) ? d(h, "stagesSummary") : [], u = (F) => {
    const v = w.map(_).find((I) => d(I, "type") === F);
    return v ? D(d(v, "minutes")) : void 0;
  }, p = w.map(_).find((F) => d(F, "type") === "AWAKE"), y = {
    start: new Date(r).toISOString(),
    end: new Date(a).toISOString(),
    minutesAsleep: l,
    minutesAwake: A ?? 0,
    minutesInBed: m,
    efficiency: m > 0 ? Math.min(1, l / m) : 0
  }, N = u("DEEP"), M = u("LIGHT"), S = u("REM");
  N !== void 0 && (y.deepMin = N), M !== void 0 && (y.lightMin = M), S !== void 0 && (y.remMin = S);
  const T = p ? D(d(p, "count")) : void 0;
  T !== void 0 && (y.wakeCount = T);
  const x = D(d(h, "minutesToFallAsleep"));
  return x !== void 0 && (y.minutesToFallAsleep = x), [o ?? e(a), y];
}
function he(t) {
  const e = _(t), n = $(d(e, "name"));
  if (!e || !n) return null;
  const s = { id: n, model: $(d(e, "deviceVersion", "displayName", "model")) ?? "Fitbit device" }, i = $(d(e, "deviceType"));
  i && (s.type = i);
  const o = D(d(e, "batteryLevel"));
  o !== void 0 && (s.battery = o);
  const r = $(d(e, "batteryStatus"));
  r && (s.batteryStatus = r);
  const a = $(d(e, "lastSyncTime"));
  return a && (s.lastSyncTime = a), s;
}
const ct = (t) => new Promise((e) => setTimeout(e, t)), xt = /* @__PURE__ */ new WeakSet(), de = (t) => xt.has(t), ye = 200;
class me {
  constructor(e) {
    this.http = e;
  }
  last = 0;
  async throttle() {
    const e = this.last + ye - Date.now();
    e > 0 && await (this.http.sleep ?? ct)(e), this.last = Date.now();
  }
  async get(e, n = {}) {
    const s = new URLSearchParams(n).toString(), i = `${re}${e}${s ? `?${s}` : ""}`;
    let o = !1, r = 0;
    for (let a = 0; a < 5; a++) {
      await this.throttle();
      const c = await this.http.token(o);
      let h;
      try {
        h = await this.http.fetchFn(i, { headers: { Authorization: `Bearer ${c}`, Accept: "application/json" } });
      } catch (u) {
        if (!(u instanceof TypeError) || r++ >= 1) throw u;
        await (this.http.sleep ?? ct)(1e3 + Math.random() * 500);
        continue;
      }
      if (h.status === 401 && !o) {
        o = !0;
        continue;
      }
      if ((h.status === 500 || h.status === 502) && r++ < 1) {
        await (this.http.sleep ?? ct)(1e3 + Math.random() * 500);
        continue;
      }
      if (h.status === 429 || h.status === 503 || h.status === 504) {
        await (this.http.sleep ?? ct)(Math.min(3e4, 1e3 * 2 ** a + Math.random() * 500));
        continue;
      }
      let m = {};
      try {
        m = await h.json();
      } catch {
      }
      if (h.ok) return m;
      const l = _(m.error), A = pe(l), w = $(l?.message) ?? `Google Health answered ${h.status}`;
      throw A === "ACCOUNT_NOT_LINKED" ? new oe(w, h.status, A) : h.status === 401 ? new ie(w, h.status, A) : new q(w, h.status, A);
    }
    throw new q("Google Health is busy; try again in a minute.", 429);
  }
  /** Every page of a list (bounded: `maxPages`). F79: when pages remain, the list is marked truncated (`isTruncated`). */
  async listAll(e, n, s, i = 40) {
    const o = [];
    let r;
    for (let a = 0; a < i; a++) {
      const c = await this.get(`/users/me/dataTypes/${e}/dataPoints`, { filter: n, pageSize: String(s), ...r ? { pageToken: r } : {} });
      if (Array.isArray(c.dataPoints) && o.push(...c.dataPoints), r = $(c.nextPageToken), !r) break;
    }
    return r && xt.add(o), o;
  }
  /** Physical-time window [from, to) of a sample or interval type. */
  minuteData(e, n, s) {
    const i = et[e], o = `${i.field} >= "${new Date(n).toISOString()}" AND ${i.field} < "${new Date(s).toISOString()}"`;
    return this.listAll(i.path, o, 1e4, 200);
  }
  dailyCamel = !1;
  /** Civil dates [from, to] of a daily type. The filter field's case is undocumented: snake first, camel on a filter error. */
  async dailyData(e, n, s) {
    const i = nt[e], o = (r) => {
      const a = r ? i.field.replace(/_([a-z])/g, (c, h) => h.toUpperCase()) : i.field;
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
    const e = await this.get("/users/me/identity"), n = $(e.healthUserId);
    return n ? { healthUserId: n } : {};
  }
  async devices() {
    const e = await this.get("/users/me/pairedDevices", { pageSize: "100" });
    return (Array.isArray(e.pairedDevices) ? e.pairedDevices : []).map(he).filter((n) => n !== null);
  }
}
function pe(t) {
  const e = Array.isArray(t?.details) ? t.details : [];
  for (const i of e) {
    const o = $(_(i)?.reason);
    if (o) return o;
  }
  const n = $(t?.status), s = $(t?.message) ?? "";
  return /ACCOUNT_NOT_LINKED/.test(s) ? "ACCOUNT_NOT_LINKED" : n;
}
const ge = "https://oauth2.googleapis.com/token";
class H extends Error {
}
class ve {
  constructor(e, n, s, i = fetch) {
    this.client = e, this.refreshToken = n, this.access = s, this.fetchFn = i;
  }
  async token(e = !1) {
    if (!e && this.access && this.access.expiresAt > Date.now() + 6e4) return this.access.token;
    const n = await this.fetchFn(ge, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: this.client.id, client_secret: this.client.secret, refresh_token: this.refreshToken, grant_type: "refresh_token" }).toString()
    }), s = await n.json();
    if (!n.ok || !s.access_token)
      throw s.error === "invalid_grant" ? new H('Google sign-in expired: run `krnl health connect` again. (A Google project left in "Testing" ends sign-ins after 7 days; set it to "In production".)') : new Error(`Google answered ${n.status}`);
    return this.access = { token: s.access_token, expiresAt: Date.now() + (s.expires_in ?? 3600) * 1e3 }, s.access_token;
  }
}
const X = "health:daily", st = "health:status", rt = "health:forgotten", Ht = /^health:day:(\d{4}-\d{2}-\d{2})$/, Ft = /^coach:([A-Za-z0-9_-]{1,64}):log:(\d{4}-\d{2})$/, Rt = (t) => `health:day:${t}`;
function je(t) {
  return t === X || t === st || t === rt || Ht.test(t) || Ft.test(t);
}
const C = (t) => typeof t == "object" && t !== null && !Array.isArray(t), _e = (t) => typeof t == "number" && Number.isFinite(t) ? t : null;
function G(t) {
  return Array.isArray(t) ? `[${t.map((e) => e === void 0 ? "null" : G(e)).join(",")}]` : C(t) ? `{${Object.keys(t).filter((n) => t[n] !== void 0).sort().map((n) => `${JSON.stringify(n)}:${G(t[n])}`).join(",")}}` : JSON.stringify(t ?? null);
}
const pt = (t, e) => G(t) === G(e);
function Bt(t, e) {
  return G(t) >= G(e) ? t : e;
}
const ut = ["hr", "hrMin", "hrMax", "hrN", "steps", "hrv", "move", "ble"];
function $t(t, e) {
  const n = t[e], s = new Array(1440).fill(null);
  if (!Array.isArray(n)) return s;
  for (let i = 0; i < 1440; i++) s[i] = _e(n[i]);
  return s;
}
function Se(t, e) {
  const n = t, s = e, i = Object.fromEntries(ut.map((l) => [l, $t(n, l)])), o = Object.fromEntries(ut.map((l) => [l, $t(s, l)])), r = Object.fromEntries(ut.map((l) => [l, new Array(1440).fill(null)]));
  let a = !1, c = !1;
  for (let l = 0; l < 1440; l++) {
    i.hr[l], o.hr[l];
    const A = (S) => {
      const T = S.hr[l] ?? null;
      return T === null ? [0] : [1, (S.ble[l] ?? 0) > 0 ? 0 : 1, S.hrN[l] ?? 0, T, S.hrMin[l] ?? -1, S.hrMax[l] ?? -1];
    }, w = A(i), u = A(o);
    let p = !1;
    for (let S = 0; S < Math.max(w.length, u.length); S++) {
      const T = (u[S] ?? -1 / 0) - (w[S] ?? -1 / 0);
      if (T !== 0) {
        p = T > 0;
        break;
      }
    }
    const y = p ? o : i;
    r.hr[l] = y.hr[l] ?? null, r.hrMin[l] = r.hr[l] === null ? null : y.hrMin[l] ?? null, r.hrMax[l] = r.hr[l] === null ? null : y.hrMax[l] ?? null, r.hrN[l] = r.hr[l] === null ? null : y.hrN[l] ?? null, r.ble[l] = r.hr[l] !== null && (y.ble[l] ?? 0) > 0 ? 1 : null;
    const N = (S, T) => {
      const x = [S, T].filter((F) => F != null);
      return x.length ? Math.max(...x) : null;
    };
    r.hrv[l] = N(i.hrv[l], o.hrv[l]), r.move[l] = N(i.move[l], o.move[l]);
    const M = [i.steps[l], o.steps[l]].filter((S) => S != null);
    r.steps[l] = M.length ? Math.max(...M) : null, r.move[l] !== null && (a = !0), r.ble[l] !== null && (c = !0);
  }
  const m = { v: 1, date: typeof n.date == "string" ? n.date : String(s.date ?? ""), hr: r.hr, hrMin: r.hrMin, hrMax: r.hrMax, hrN: r.hrN, steps: r.steps, hrv: r.hrv };
  return a && (m.move = r.move), c && (m.ble = r.ble), m;
}
function Me(t, e) {
  if (t === void 0) return e;
  if (e === void 0) return t;
  if (typeof t == "number" && typeof e == "number") return t >= e ? t : e;
  const n = (s) => C(s) && typeof s.minutesInBed == "number" ? s.minutesInBed : -1;
  return n(t) !== n(e) ? n(t) > n(e) ? t : e : Bt(t, e);
}
function De(t, e) {
  const n = {}, s = {}, i = (o, r) => C(o.read) && typeof o.read[r] == "string" ? o.read[r] : "";
  for (const o of [.../* @__PURE__ */ new Set([...Object.keys(t), ...Object.keys(e)])].sort()) {
    if (o === "demo" || o === "read") continue;
    const r = t[o], a = e[o], c = i(t, o), h = i(e, o);
    let m, l;
    r === void 0 ? (m = a, l = h) : a === void 0 ? (m = r, l = c) : c !== h ? (m = c > h ? r : a, l = c > h ? c : h) : (m = Me(r, a), l = c), m !== void 0 && (n[o] = m, l && (s[o] = l));
  }
  return Object.keys(s).length && (n.read = s), n;
}
function Ae(t, e) {
  const n = {}, s = C(t.days) ? t.days : {}, i = C(e.days) ? e.days : {};
  for (const o of [.../* @__PURE__ */ new Set([...Object.keys(s), ...Object.keys(i)])].sort()) {
    const r = s[o], a = i[o], c = r && a ? De(r, a) : r ?? a;
    c && (n[o] = c);
  }
  return { v: 1, days: n };
}
function we(t) {
  const e = { v: 1 };
  return t.devices && (e.devices = t.devices.map((n) => {
    const s = { id: n.id, model: n.model };
    return n.type !== void 0 && (s.type = n.type), n.battery !== void 0 && (s.battery = n.battery), n.batteryStatus !== void 0 && (s.batteryStatus = n.batteryStatus), n.lastSyncTime !== void 0 && (s.lastSyncTime = n.lastSyncTime), s;
  })), t.lastSyncAt && (e.lastSyncAt = t.lastSyncAt), e;
}
const Lt = (t, e) => t === void 0 ? e : e === void 0 || t >= e ? t : e;
function Te(t, e) {
  const n = [t.lastSyncAt ?? "", G(t.devices ?? null)], s = [e.lastSyncAt ?? "", G(e.devices ?? null)], i = n[0] !== s[0] ? n[0] > s[0] ? t : e : n[1] >= s[1] ? t : e, o = { v: 1 };
  i.devices && (o.devices = i.devices);
  const r = Lt(t.lastSyncAt, e.lastSyncAt);
  return r && (o.lastSyncAt = r), o;
}
function Ee(t, e) {
  const n = t.at !== e.at ? t.at > e.at ? t : e : t.floor === !1 ? e : t;
  return n.floor === !1 ? { v: 1, at: n.at, floor: !1 } : { v: 1, at: n.at };
}
function St(t) {
  if (!C(t) || typeof t.at != "string" || t.floor === !1) return null;
  const e = Date.parse(t.at);
  return Number.isFinite(e) ? e : null;
}
const gt = (t) => typeof t.id == "string" && t.id ? t.id : null, ot = (t) => typeof t.at == "string" ? t.at : "";
function Ne(t, e) {
  return e ? t.map((n) => n.usesHealth !== !0 || ot(n) > e ? n : n.type === "shown" && n.text !== "" && n.text !== void 0 ? { ...n, text: "" } : n.type === "verdict" && n.words !== Mt ? { ...n, words: Mt, effect: 0, interval: [0, 0] } : n) : t;
}
const Mt = "Based on health data that was deleted.", Pt = (t) => t.type === "shown" && t.text === "" || t.type === "verdict" && t.words === Mt;
function be(t) {
  let e = null;
  for (const n of t) n.type === "healthForgotten" && (e === null || ot(n) > e) && (e = ot(n));
  return e;
}
function ke(t, e, n = null) {
  const s = /* @__PURE__ */ new Map();
  for (const a of [...Array.isArray(t.events) ? t.events : [], ...Array.isArray(e.events) ? e.events : []]) {
    if (!C(a)) continue;
    const c = gt(a);
    if (!c) continue;
    const h = s.get(c);
    if (!h) {
      s.set(c, a);
      continue;
    }
    const m = Pt(h), l = Pt(a);
    s.set(c, m !== l ? m ? h : a : Bt(h, a));
  }
  const i = [...s.values()], o = Lt(be(i) ?? void 0, n ?? void 0) ?? null;
  return { v: 1, events: Ne(i, o).sort((a, c) => ot(a).localeCompare(ot(c)) || (gt(a) ?? "").localeCompare(gt(c) ?? "")) };
}
function Dt(t, e) {
  const n = Date.parse(`${t.date}T00:00:00Z`);
  if (!Number.isFinite(n)) return null;
  const s = Math.floor((e - n) / 6e4);
  if (s <= 0) return t;
  if (s >= 1440) return null;
  const i = JSON.parse(JSON.stringify(t));
  let o = !1;
  for (const r of ut) {
    const a = i[r];
    if (Array.isArray(a))
      for (let c = 0; c < a.length; c++)
        c < s ? a[c] = null : r === "hr" && a[c] !== null && (o = !0);
  }
  return o ? i : null;
}
function Ie(t, e) {
  const n = new Date(e).toISOString().slice(0, 10);
  return { v: 1, days: Object.fromEntries(Object.entries(C(t.days) ? t.days : {}).filter(([s]) => s > n)) };
}
function Oe(t, e, n, s = {}) {
  return C(e) ? C(n) ? Ht.test(t) ? Se(e, n) : t === X ? Ae(e, n) : t === st ? Te(e, n) : t === rt ? Ee(e, n) : Ft.test(t) ? ke(e, n, s.forgottenAt ?? null) : null : e : n;
}
const Re = 14, vt = 90, $e = 15 * 6e4, Yt = 7;
class Pe extends Error {
  constructor() {
    super("Stopped: your stored health data was forgotten while the sync ran.");
  }
}
async function Ye(t) {
  const { store: e, api: n, now: s, ymdOf: i } = t, o = e.readState(), r = L(s), a = t.notBefore !== null && t.notBefore !== void 0 && Number.isFinite(t.notBefore) && t.notBefore < s ? t.notBefore : null, c = a !== null ? L(a) : null, h = t.days !== void 0 && Number.isFinite(t.days) ? t.days : void 0, m = Math.min(vt, Math.max(1, Math.round(h ?? Re))), l = b(r) - Yt * 864e5;
  let A = l;
  for (let v = b(r); v >= l; v -= 864e5) {
    const I = e.readDay(L(v));
    if (I && !I.demo && I.hr.some((Y, K) => Y !== null && I.ble?.[K] !== 1)) {
      A = v;
      break;
    }
  }
  let w = h !== void 0 || !o.minutesThrough ? L(s - (m - 1) * 864e5) : L(Math.max(l, Math.min(b(o.minutesThrough) - 864e5, A)));
  c !== null && w < c && (w = c);
  const u = [], p = (v) => t.scopes.includes(v), y = {}, N = (v, I, Y) => {
    const K = y[v] ?? (y[v] = { raw: 0, parsed: 0 });
    K.raw += I, K.parsed += Y;
  }, M = { minuteDays: 0, heartRateMinutes: 0, nights: 0, devices: 0, errors: u, parse: y }, S = () => {
    t.alive?.();
  };
  let T = 0;
  const x = /* @__PURE__ */ new Set();
  try {
    const v = L(s - (vt - 1) * 864e5), I = (o.refetchDays ?? []).filter((f) => f >= v && f < w && (c === null || f >= c));
    for (const f of [...I, ...Zt(w, r)]) {
      const g = e.readDay(f), O = h === void 0 && f === r && o.minutesThrough === r && !!g && !g.demo, k = f === c && a !== null ? a : b(f), E = Math.max(k, O ? It(f, g, "hr") : b(f)), V = Math.max(k, O ? It(f, g, "steps") : b(f)), at = Math.min(b(f) + 864e5, s + 6e4), U = {}, yt = async (j, zt, Jt) => {
        if (p(et[j].scope))
          try {
            const z = await n.minuteData(j, Jt, at);
            T++, de(z) && (u.push(`${et[j].path} ${f}: more data than one read can hold; it is read again on the next sync`), x.add(f));
            const kt = z.map(zt).filter((Vt) => Vt !== null);
            return N(et[j].path, z.length, kt.length), kt;
          } catch (z) {
            if (z instanceof H) throw z;
            u.push(`${et[j].path} ${f}: ${z.message}`);
            return;
          }
      }, Et = await yt("heartRate", ae, E);
      Et && (U.hr = Et);
      const Nt = await yt("steps", ce, V - (V === k && k !== b(f) ? 0 : $e));
      Nt && (U.steps = Nt);
      const bt = await yt("hrv", le, E);
      bt && (U.hrv = bt), S();
      const mt = e.readDay(f) ?? g;
      let P = O ? Ot(f, { ...U.steps ? { steps: U.steps } : {} }, Ot(f, { ...U.hr ? { hr: U.hr } : {}, ...U.hrv ? { hrv: U.hrv } : {} }, mt, E), V) : _t(f, U, mt?.demo ? null : mt);
      f === c && a !== null && (P = Dt(P, a));
      const lt = t.floorNow?.() ?? null;
      if (P && lt !== null && lt < s + 6e4) {
        const j = L(lt);
        f < j ? P = null : f === j && (P = Dt(P, lt));
      }
      P && (te(P) || g) && (e.writeDay(P), M.minuteDays++), P && (M.heartRateMinutes += P.hr.filter((j) => j !== null).length);
    }
    const Y = i(s), K = Object.entries(e.readDaily().days).filter(([, f]) => !f.demo).map(([f]) => f).sort(), Gt = K[K.length - 1], ht = W(Y, -(Yt + 3)), At = [W(o.dailyThrough ?? Y, -3), Gt ?? ht].sort()[0];
    let Q = e.readState().backfillDaily ? W(Y, -vt) : h !== void 0 || !o.dailyThrough ? W(Y, -m) : At < ht ? ht : At;
    const tt = a !== null ? i(a) : null;
    tt !== null && Q <= tt && (Q = W(tt, 1));
    const dt = W(Y, 1), B = {}, Kt = new Date(s).toISOString(), wt = (f, g) => {
      if (tt !== null && f <= tt) return;
      const O = { ...B[f]?.read };
      for (const k of Object.keys(g)) k !== "read" && k !== "demo" && (O[k] = Kt);
      B[f] = { ...B[f], ...g, read: O };
    };
    if (Q < dt) {
      for (const f of Object.keys(nt))
        if (p(nt[f].scope))
          try {
            const g = await n.dailyData(f, Q, dt);
            T++;
            let O = 0;
            for (const k of g) {
              const E = fe(f, k);
              E && (wt(E[0], E[1]), O++);
            }
            N(nt[f].path, g.length, O);
          } catch (g) {
            if (g instanceof H) throw g;
            u.push(`${nt[f].path}: ${g.message}`);
          }
      if (p("sleep"))
        try {
          const f = await n.sleepData(Q, dt);
          T++;
          const g = /* @__PURE__ */ new Map();
          for (const [k, E] of Object.entries(e.readDaily().days)) E.sleep?.end && g.set(E.sleep.end, k);
          let O = 0;
          for (const k of f) {
            const E = ue(k, i);
            if (!E) continue;
            O++;
            const V = g.get(E[1].end) ?? E[0], at = B[V]?.sleep;
            (!at || E[1].minutesAsleep > at.minutesAsleep) && wt(V, { sleep: E[1] });
          }
          N("sleep", f.length, O);
        } catch (f) {
          if (f instanceof H) throw f;
          u.push(`sleep: ${f.message}`);
        }
    }
    for (const [f, g] of Object.entries(y))
      g.raw > 0 && g.parsed === 0 && f !== "sleep" && u.push(`${f}: Google sent ${g.raw} values KRNL0 could not read (krnl health probe shows them)`);
    const Tt = t.floorNow?.() ?? null;
    if (Tt !== null) {
      const f = i(Tt);
      for (const g of Object.keys(B)) g <= f && delete B[g];
    }
    M.nights = Object.keys(B).length, S(), M.nights && e.mergeDaily(B, { replaceDemo: !0 });
    let it = o.devices;
    if (p("settings"))
      try {
        it = await n.devices(), T++, M.devices = it.length;
      } catch (f) {
        if (f instanceof H) throw f;
        u.push(`devices: ${f.message}`);
      }
    if (S(), T === 0 && u.length) {
      const f = `Could not reach Google Health (${u[0]}).`;
      return e.patchState({ lastSyncError: f }), { ok: !1, reason: "failed", message: f };
    }
    e.patchState({
      connected: t.signedIn(),
      lastSyncAt: new Date(s).toISOString(),
      minutesThrough: r,
      dailyThrough: Y,
      refetchDays: x.size ? [...x].sort() : void 0,
      backfillDaily: void 0,
      lastSyncError: u.length ? u[0] : void 0,
      ...it ? { devices: it } : {},
      lastSyncParse: y
    });
  } catch (v) {
    if (v instanceof Pe) return { ok: !1, reason: "failed", message: v.message };
    const I = v instanceof H ? v.message : v instanceof q ? `Google Health: ${v.message}` : v.message;
    return e.patchState({ lastSyncError: I, ...v instanceof H ? { connected: !1 } : {} }), { ok: !1, reason: v instanceof H ? "signIn" : "failed", message: I };
  }
  const F = Math.round(M.heartRateMinutes / 60);
  return {
    ok: !0,
    message: `Synced ${M.minuteDays} day${M.minuteDays === 1 ? "" : "s"} (${F} h of heart rate) and ${M.nights} night${M.nights === 1 ? "" : "s"}${u.length ? ` · ${u.length} part${u.length === 1 ? "" : "s"} failed (krnl health status)` : ""}.`,
    data: M
  };
}
const Ce = 1;
function xe(t, e, n) {
  const s = St(n(rt));
  if (s === null || !Z(e)) return e;
  if (t.startsWith("health:day:")) return Dt(e, s);
  if (t === X) {
    const i = Ie(e, s);
    return Object.keys(i.days).length ? i : null;
  }
  return e;
}
const Z = (t) => typeof t == "object" && t !== null && !Array.isArray(t), ft = (t) => JSON.parse(JSON.stringify(t)), Ue = ["metrics", "activity", "sleep", "settings"];
async function He(t) {
  const e = new Intl.DateTimeFormat("en-CA", { timeZone: t.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }), n = (u) => e.format(new Date(u)), s = /* @__PURE__ */ new Map();
  let i = null, o = { v: 1, connected: !0, ...Z(t.state) ? t.state : {} };
  const r = {
    readState: () => ft(o),
    patchState: (u) => {
      const p = { ...o, ...u, v: 1 };
      for (const y of Object.keys(p)) p[y] === void 0 && delete p[y];
      o = p;
    },
    readDay: (u) => {
      const p = s.get(u);
      if (p) return ft(p);
      const y = t.readDoc(Rt(u));
      return Z(y) && y.v === 1 && y.date === u && Array.isArray(y.hr) ? y : null;
    },
    writeDay: (u) => {
      s.set(u.date, ft(u));
    },
    readDaily: () => {
      if (i) return ft(i);
      const u = t.readDoc(X);
      return Z(u) && Z(u.days) ? u : { v: 1, days: {} };
    },
    mergeDaily: (u) => {
      const p = r.readDaily();
      for (const [y, N] of Object.entries(u)) {
        const M = p.days[y];
        p.days[y] = { ...M, ...N, ...M?.read || N.read ? { read: { ...M?.read, ...N.read } } : {} };
      }
      i = p;
    }
  }, a = new ve(t.client, t.refreshToken, void 0, t.fetch), c = new me({ fetchFn: t.fetch, token: (u) => a.token(u), ...t.sleep ? { sleep: t.sleep } : {} }), h = St(t.readDoc(rt)), m = Ue.filter((u) => t.scopes.includes(u));
  let l;
  try {
    l = await Ye({ store: r, api: c, scopes: m, now: t.now, ymdOf: n, signedIn: () => !0, notBefore: h, floorNow: () => St(t.readDoc(rt)) });
  } catch (u) {
    l = { ok: !1, reason: u instanceof H ? "signIn" : "failed", message: u.message };
  }
  const A = [];
  for (const [u, p] of s) {
    const y = Rt(u), N = t.readDoc(y);
    pt(N, p) || A.push({ name: y, body: p });
  }
  if (i && !pt(t.readDoc(X), i) && A.push({ name: X, body: i }), l.ok) {
    const u = we(o), p = t.readDoc(st), y = Z(p) ? Oe(st, p, u) : u;
    pt(p, y) || A.push({ name: st, body: y });
  }
  const w = {};
  for (const u of ["minutesThrough", "dailyThrough", "lastSyncAt", "lastSyncError", "refetchDays", "devices"]) o[u] !== void 0 && (w[u] = o[u]);
  return { ok: l.ok, message: l.message, needsSignIn: !l.ok && "reason" in l && l.reason === "signIn", writes: A, state: w };
}
export {
  Ce as HEALTH_ENGINE,
  xe as beforeWrite,
  je as isDataDoc,
  Oe as mergeDataDoc,
  He as serverSync
};
