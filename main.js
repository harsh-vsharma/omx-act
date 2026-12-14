(function () {
  "use strict";

  var LIVE = "https://harsh-v-sharma--omx-arm-sim.modal.run";
  var RETRY_MS = 4000;
  var GIVE_UP_MS = 180000;
  var FAST_MS = 1500;
  var BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|linkedin/i;

  var STAGES = [
    { label: "Requesting a cloud container", to: 12, secs: 3.0 },
    { label: "Starting the simulation server", to: 30, secs: 3.6 },
    { label: "Loading the MuJoCo scene", to: 47, secs: 3.6 },
    { label: "Loading the learned skills (PICK, MOVE, PLACE)", to: 74, secs: 6.4 },
    { label: "Connecting the language planner", to: 88, secs: 3.2 }
  ];
  var CREEP_CAP = 96;

  function jitter(x, frac, rand) {
    return x * (1 + (rand() * 2 - 1) * frac);
  }

  // Scripted plan: keyframes [seconds, percent] with uneven steps and small stalls.
  function buildPlan(rand) {
    var t = 0, p = 0, keys = [[0, 0]], ends = [];
    STAGES.forEach(function (st) {
      var dur = jitter(st.secs * 0.9, 0.3, rand);
      var n = 3 + Math.floor(rand() * 3);
      var wT = [], wP = [], sT = 0, sP = 0, i;
      for (i = 0; i < n; i++) {
        wT.push(0.3 + rand()); wP.push(0.2 + rand() * rand() * 2);
        sT += wT[i]; sP += wP[i];
      }
      var span = st.to - p, cp = p;
      for (i = 0; i < n; i++) {
        t += dur * wT[i] / sT;
        cp += span * wP[i] / sP;
        if (i === n - 1) cp = st.to;
        keys.push([t, cp]);
        if (i < n - 1 && rand() < 0.2) { t += 0.25 + rand() * 0.6; keys.push([t, cp]); }
      }
      p = st.to;
      ends.push(t);
    });
    return { keys: keys, ends: ends, total: t };
  }

  function scriptedAt(plan, s) {
    var k = plan.keys, i;
    if (s >= plan.total) return STAGES[STAGES.length - 1].to;
    for (i = 1; i < k.length; i++) {
      if (s <= k[i][0]) {
        var a = k[i - 1], b = k[i], f = b[0] === a[0] ? 1 : (s - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * f;
      }
    }
    return k[k.length - 1][1];
  }

  function stageIndexAt(plan, s) {
    for (var i = 0; i < plan.ends.length; i++) if (s <= plan.ends[i]) return i;
    return STAGES.length - 1;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { buildPlan: buildPlan, scriptedAt: scriptedAt, stageIndexAt: stageIndexAt, STAGES: STAGES };
    return;
  }

  var ua = navigator.userAgent || "";
  if (navigator.webdriver || BOT_RE.test(ua)) return;

  var box = document.getElementById("warm");
  var bar = document.getElementById("bar");
  var fill = document.getElementById("fill");
  var label = document.getElementById("label");
  var elapsedEl = document.getElementById("elapsed");
  var hint = document.getElementById("hint");
  var btn = document.getElementById("open");
  var card = document.getElementById("live");
  if (!box || !bar || !fill || !label) return;

  var started = false;

  function show(p) {
    p = Math.max(0, Math.min(100, p));
    fill.style.width = p.toFixed(1) + "%";
    bar.setAttribute("aria-valuenow", String(Math.round(p)));
  }

  function start() {
    if (started) return;
    started = true;
    box.hidden = false;

    var t0 = performance.now();
    var plan = buildPlan(Math.random);
    var shown = 0, done = false, failed = false;
    var raf = 0, lastFrame = t0, lastLabel = -1;
    var creepPause = 0, creepFrom = null;
    var ctl = null, retryTimer = 0, giveUp = 0;

    function elapsed() { return (performance.now() - t0) / 1000; }

    function frame(now) {
      if (done || failed) return;
      var dt = Math.min(0.25, (now - lastFrame) / 1000);
      lastFrame = now;
      var s = elapsed();
      var target;
      if (s < plan.total) {
        target = scriptedAt(plan, s);
        var idx = stageIndexAt(plan, s);
        if (idx !== lastLabel) { lastLabel = idx; label.textContent = STAGES[idx].label; }
        shown = Math.max(shown, target);
      } else {
        // slow ease-out creep with occasional pauses
        if (creepFrom === null) creepFrom = shown;
        creepPause -= dt;
        if (creepPause <= 0) {
          if (Math.random() < 0.01) creepPause = 0.6 + Math.random() * 1.8;
          else shown += (CREEP_CAP - shown) * 0.045 * dt * (0.6 + Math.random() * 0.8);
        }
      }
      show(shown);
      elapsedEl.textContent = Math.floor(s) + " s";
      raf = requestAnimationFrame(frame);
    }

    function ramp(from, to, ms, cb) {
      var a = performance.now();
      (function step(now) {
        var f = Math.min(1, (now - a) / ms);
        show(from + (to - from) * (1 - Math.pow(1 - f, 2)));
        if (f < 1) requestAnimationFrame(step); else cb();
      })(a);
    }

    function ready() {
      if (done || failed) return;
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(retryTimer);
      clearTimeout(giveUp);
      var s = elapsed();
      function finish() {
        label.textContent = "Ready: the arm is waiting for your command";
        card.classList.add("state-ready");
        bar.classList.add("done");
        btn.classList.add("ready");
        hint.textContent = "";
        elapsedEl.textContent = Math.max(1, Math.round(s)) + " s";
        show(100);
      }
      if (s < FAST_MS / 1000) {
        ramp(shown, 100, 300, finish);
      } else {
        var idx = Math.min(stageIndexAt(plan, Math.min(s, plan.total)), STAGES.length - 1);
        var stageEnd = s < plan.total ? STAGES[idx].to : shown;
        stageEnd = Math.max(shown, Math.min(stageEnd, 98));
        ramp(shown, stageEnd, 450, function () { ramp(stageEnd, 100, 400, finish); });
      }
    }

    function attempt() {
      if (done || failed) return;
      ctl = typeof AbortController === "function" ? new AbortController() : null;
      var opts = { mode: "no-cors", cache: "no-store" };
      if (ctl) opts.signal = ctl.signal;
      fetch(LIVE + "/api/info", opts).then(ready, function () {
        if (done || failed) return;
        retryTimer = setTimeout(attempt, RETRY_MS);
      });
    }

    giveUp = setTimeout(function () {
      if (done) return;
      failed = true;
      cancelAnimationFrame(raf);
      if (ctl) ctl.abort();
      clearTimeout(retryTimer);
      bar.classList.add("idle");
      label.textContent = "The simulator is taking longer than usual. You can still open it, or watch the video below.";
      hint.textContent = "";
    }, GIVE_UP_MS);

    show(0);
    label.textContent = STAGES[0].label;
    raf = requestAnimationFrame(frame);
    attempt();
  }

  if (document.visibilityState === "visible") {
    start();
  } else {
    document.addEventListener("visibilitychange", function onv() {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onv);
        start();
      }
    });
  }
})();
