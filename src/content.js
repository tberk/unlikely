// Unlikely — content script. Runs on x.com, does the actual unliking.
// The popup talks to it via chrome.tabs.sendMessage; run state lives in
// sessionStorage so a run survives the page reloads we trigger ourselves.
(() => {
  if (window.__unlikelyLoaded) return;
  window.__unlikelyLoaded = true;

  const SPEEDS = { careful: 1000, normal: 500, fast: 50 };
  const DEFAULTS = { speed: 'fast', limit: 0, ghosts: false };
  const RUN_KEY = 'unlikely:run';
  const DONE_KEY = 'unlikely:done';
  const FAILS_KEY = 'unlikely:fails';
  const COOLDOWN_MIN = 2 * 60_000;
  const COOLDOWN_MAX = 30 * 60_000;
  const FAILS_BEFORE_COOLDOWN = 3;
  const BOTTOM_CHECKS = 5; // consecutive "at bottom, nothing to do" checks before reloading
  const MAX_EMPTY_RELOADS = 2; // reloads in a row that removed nothing => finished
  const MAX_TWEET_FAILS = 3; // failed attempts on one tweet before it's left alone
  const MAX_LOAD_FAILS = 3; // reloads in a row where the timeline never rendered => give up

  // Chrome throttles timers in hidden tabs, down to one a minute after a while.
  // While hidden, also ask the service worker (not throttled) to wake us; the
  // local timer stays as a fallback in case the worker can't be reached.
  let timerPort = null;
  let lastTick = 0;
  const ticks = new Map();

  function timer() {
    if (!timerPort) {
      timerPort = chrome.runtime.connect({ name: 'timer' });
      timerPort.onMessage.addListener(({ id }) => ticks.get(id)?.());
      timerPort.onDisconnect.addListener(() => (timerPort = null));
    }
    return timerPort;
  }

  const sleep = (ms) =>
    new Promise((resolve) => {
      const id = ++lastTick;
      const done = () => {
        clearTimeout(local);
        ticks.delete(id);
        resolve();
      };
      const local = setTimeout(done, ms);
      if (!document.hidden) return;
      try {
        ticks.set(id, done);
        timer().postMessage({ id, ms });
      } catch {
        timerPort = null;
      }
    });
  const jitter = (ms) => Math.round(ms * (0.75 + Math.random() * 0.5));
  const isLikesPage = () => /\/likes\/?$/.test(location.pathname);
  const testid = (el) => el.getAttribute('data-testid');

  // Run messages are stored as _locales keys (plus substitutions) and only
  // turned into text when shown, so the popup and the pill can check them.
  const say = (message, ...subs) => ({ message, subs: subs.map(String) });
  function t(key, subs) {
    try {
      return chrome.i18n.getMessage(key, subs) || key;
    } catch {
      return key; // extension was reloaded under us
    }
  }

  let run = idleRun();
  let settings = { ...DEFAULTS };
  let token = 0; // bumped on stop so stale loops exit
  let removedSinceLoad = 0;
  let failed = new WeakSet(); // buttons that didn't flip; retried after a cooldown
  const handled = new Set(loadJSON(DONE_KEY, [])); // tweet ids we unliked (guards ghost mode)
  // Failed attempts per tweet id. Attempts on the same tweet are always a
  // cooldown or a reload apart, so one that keeps failing is given up on.
  const failCount = new Map(loadJSON(FAILS_KEY, []));
  const stuck = (id) => failCount.get(id) >= MAX_TWEET_FAILS;

  function idleRun() {
    return { running: false, phase: 'idle', message: '', subs: [], count: 0, cooldownUntil: 0, emptyReloads: 0, loadFails: 0 };
  }

  function loadJSON(key, fallback) {
    try {
      return JSON.parse(sessionStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function saveRun() {
    try {
      if (run.running) sessionStorage.setItem(RUN_KEY, JSON.stringify({ run, settings }));
      else sessionStorage.removeItem(RUN_KEY);
    } catch { }
  }

  function markHandled(id) {
    if (!id) return;
    handled.add(id);
    try {
      sessionStorage.setItem(DONE_KEY, JSON.stringify([...handled].slice(-5000)));
    } catch { }
  }

  function saveFails() {
    try {
      sessionStorage.setItem(FAILS_KEY, JSON.stringify([...failCount]));
    } catch { }
  }

  function update(patch) {
    Object.assign(run, patch);
    saveRun();
    overlay.render();
  }

  // Sleep in small slices so Stop is responsive even during long cooldowns.
  async function wait(ms, my) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (my !== token) return false;
      await sleep(Math.min(250, end - Date.now()));
    }
    return my === token;
  }

  async function waitFor(cond, timeout) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (cond()) return true;
      await sleep(100);
    }
    return cond();
  }

  // --- DOM helpers -------------------------------------------------------

  function column() {
    return document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main') || document;
  }

  function tweetId(btn) {
    // The first <time> in an article belongs to the tweet itself (a quoted tweet's comes later).
    const link = btn.closest('article')?.querySelector('time')?.closest('a');
    return link?.getAttribute('href')?.match(/\/status\/(\d+)/)?.[1] ?? null;
  }

  function nextTarget() {
    const selector = settings.ghosts ? '[data-testid="unlike"], [data-testid="like"]' : '[data-testid="unlike"]';
    let retry = null;
    for (const btn of column().querySelectorAll(selector)) {
      if (failed.has(btn)) continue;
      const id = tweetId(btn);
      if (stuck(id)) continue;
      // Ghost like: listed on the likes page but the heart shows as not liked.
      // Only touch it when we can identify the tweet and haven't unliked it ourselves.
      const ghost = testid(btn) !== 'unlike';
      if (ghost && (!id || handled.has(id))) continue;
      const target = { btn, id, ghost };
      // Tweets that failed before wait until the fresh ones are through, so a
      // few bad tweets at the top of the list can't hold up the rest.
      if (!failCount.has(id)) return target;
      retry ??= target;
    }
    return retry;
  }

  // True if we know likes are still there: ones we gave up on, or a liked heart on the page.
  function leftovers() {
    return [...failCount.keys()].some(stuck) || !!column().querySelector('[data-testid="unlike"]');
  }

  // What X actually rendered: 'tweets', its own 'empty' state, or nothing at
  // all ('missing'), which is what a failed or rate-limited load looks like.
  function timelineState() {
    const col = column();
    if (col.querySelector('article')) return 'tweets';
    if (col.querySelector('[data-testid="emptyState"]')) return 'empty';
    return 'missing';
  }

  function atBottom() {
    const el = document.scrollingElement || document.documentElement;
    return el.scrollTop + window.innerHeight >= el.scrollHeight - 200;
  }

  function isLoading() {
    return !!column().querySelector('[role="progressbar"]');
  }

  // X only shows a toast during a run when something went wrong, so one that's
  // up right after a failed unlike is treated as a rate limit in any language.
  function errorToast() {
    return !!document.querySelector('[data-testid="toast"]');
  }

  // Click and confirm the heart actually flipped (and didn't snap back,
  // which is what X does when the request is rejected).
  async function flip(btn, expected) {
    btn.click();
    const flipped = await waitFor(() => !btn.isConnected || testid(btn) === expected, 4000);
    if (!flipped) return false;
    await sleep(600);
    return !btn.isConnected || testid(btn) === expected;
  }

  async function removeLike({ btn, ghost }, my) {
    btn.scrollIntoView({ block: 'center', behavior: document.hidden ? 'instant' : 'smooth' });
    if (!(await wait(jitter(300), my))) return false;
    if (ghost) {
      // Re-like then unlike so X actually drops it from the list.
      if (!(await flip(btn, 'unlike'))) return false;
      if (!(await wait(jitter(700), my))) return false;
    }
    return flip(btn, 'like');
  }

  // --- main loop -----------------------------------------------------------

  async function loop(my) {
    let fails = 0;
    let cooldown = COOLDOWN_MIN;
    let bottomChecks = 0;
    let lastTop = -1;

    while (my === token && run.running) {
      // X is a SPA; don't keep clicking hearts if the user navigates elsewhere.
      if (!isLikesPage()) return finish('doneLeftPage');
      if (settings.limit && run.count >= settings.limit) {
        return finish('doneLimit', settings.limit);
      }

      const target = nextTarget();

      if (!target) {
        if (isLoading() || !atBottom()) {
          bottomChecks = 0;
        } else if (++bottomChecks >= BOTTOM_CHECKS) {
          return endOfList(my);
        }
        update({ phase: 'scrolling', ...say('runScrolling') });
        // Smooth scrolling needs animation frames, which hidden tabs don't get.
        // If the last scroll didn't move the page, jump instead.
        const top = (document.scrollingElement || document.documentElement).scrollTop;
        const jump = document.hidden || top === lastTop;
        window.scrollBy({ top: window.innerHeight * 0.8, behavior: jump ? 'instant' : 'smooth' });
        lastTop = top;
        if (!(await wait(1500, my))) return;
        continue;
      }

      bottomChecks = 0;
      update({ phase: 'working', ...say(target.ghost ? 'runGhost' : 'runUnliking') });
      const ok = await removeLike(target, my);
      if (my !== token) return;

      if (ok) {
        fails = 0;
        cooldown = COOLDOWN_MIN;
        removedSinceLoad++;
        markHandled(target.id);
        if (failCount.delete(target.id)) saveFails();
        update({ count: run.count + 1 });
        bumpTotal();
      } else {
        failed.add(target.btn);
        if (target.id) {
          failCount.set(target.id, (failCount.get(target.id) ?? 0) + 1);
          saveFails();
        }
        // A tweet we've just given up on says nothing new about rate limits.
        if (!stuck(target.id)) fails++;
        if (fails >= FAILS_BEFORE_COOLDOWN || errorToast()) {
          update({
            phase: 'cooldown',
            ...say('runRateLimited'),
            cooldownUntil: Date.now() + cooldown,
          });
          if (!(await wait(cooldown, my))) return;
          cooldown = Math.min(cooldown * 2, COOLDOWN_MAX);
          fails = 0;
          failed = new WeakSet();
          update({ cooldownUntil: 0 });
          continue;
        }
      }

      if (!(await wait(jitter(SPEEDS[settings.speed] ?? SPEEDS.normal), my))) return;
    }
  }

  // X's likes timeline often stops paginating after a while; a reload
  // fetches a fresh list without the ones we already removed.
  async function endOfList(my) {
    const state = timelineState();
    if (state === 'empty') return finish('doneAll');

    if (state === 'missing') {
      // Nothing rendered, so this says nothing about how many likes are left.
      // Usually X is rate-limiting the timeline itself: back off, then retry.
      if (run.loadFails >= MAX_LOAD_FAILS) {
        return finish('doneLoadFailed');
      }
      const pause = Math.min(COOLDOWN_MIN * 2 ** run.loadFails, COOLDOWN_MAX);
      update({
        phase: 'cooldown',
        ...say('runLoadFailed'),
        cooldownUntil: Date.now() + pause,
        loadFails: run.loadFails + 1,
      });
      if (!(await wait(pause, my))) return;
      update({ phase: 'reloading', ...say('runReloading'), cooldownUntil: 0 });
      return location.reload();
    }

    const emptyReloads = removedSinceLoad === 0 ? run.emptyReloads + 1 : 0;
    if (emptyReloads >= MAX_EMPTY_RELOADS) {
      if (leftovers()) return finish('donePartial');
      return finish('doneAll');
    }
    update({ phase: 'reloading', ...say('runReloading'), emptyReloads, loadFails: 0 });
    location.reload();
  }

  function bumpTotal() {
    chrome.storage.local.get({ total: 0 }, ({ total }) => chrome.storage.local.set({ total: total + 1 }));
  }

  function start(opts) {
    if (run.running) return { ok: true };
    if (!isLikesPage()) return { ok: false, error: 'errorNotLikesPage' };
    settings = { ...DEFAULTS, ...opts };
    run = { ...idleRun(), running: true, phase: 'working', ...say('runStarting') };
    removedSinceLoad = 0;
    failed = new WeakSet();
    failCount.clear();
    saveFails();
    update({});
    loop(++token);
    return { ok: true };
  }

  function finish(message, ...subs) {
    token++;
    update({ running: false, phase: 'done', ...say(message, ...subs), cooldownUntil: 0 });
  }

  function stop() {
    if (!run.running) return;
    finish('doneStopped');
  }

  // Resume a run that survived a reload in this tab.
  function resume() {
    const saved = loadJSON(RUN_KEY, null);
    if (!saved?.run?.running || !isLikesPage()) return;
    settings = { ...DEFAULTS, ...saved.settings };
    run = { ...idleRun(), ...saved.run, phase: 'working', ...say('runResuming') };
    overlay.render();
    const my = ++token;
    // Give X a moment to render the timeline.
    wait(3000, my).then((ok) => ok && loop(my));
  }

  // --- on-page overlay -----------------------------------------------------
  // A small pill so progress stays visible after the popup closes.

  const overlay = (() => {
    let host, root, ticker;

    function mount() {
      host = document.createElement('div');
      host.id = 'unlikely-overlay';
      root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `
        <style>
          :host { all: initial; }
          .pill {
            position: fixed; left: 16px; bottom: 16px; z-index: 2147483647;
            display: flex; align-items: center; gap: 10px;
            padding: 8px 8px 8px 14px; border-radius: 999px;
            background: #0f1419; color: #e7e9ea; border: 1px solid #2f3336;
            font: 500 13px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            box-shadow: 0 6px 24px rgba(0,0,0,.35);
          }
          .dot { width: 8px; height: 8px; border-radius: 50%; background: #f91880; flex: none; }
          .pill.running .dot { animation: pulse 1.2s ease-in-out infinite; }
          .pill.cooldown .dot { background: #ffd400; }
          .pill.done .dot { background: #00ba7c; }
          @keyframes pulse { 50% { opacity: .3; } }
          b { font-weight: 700; font-variant-numeric: tabular-nums; }
          .msg { color: #8b98a5; }
          button {
            all: unset; cursor: pointer; padding: 5px 12px; border-radius: 999px;
            font-weight: 700; background: #eff3f4; color: #0f1419;
          }
          button:hover { background: #d7dbdc; }
          button.ghost { background: transparent; color: #8b98a5; padding: 5px 8px; }
          button.ghost:hover { color: #e7e9ea; }
        </style>
        <div class="pill"><span class="dot"></span><span class="text"></span><button></button></div>`;
      root.querySelector('button').addEventListener('click', () => {
        if (run.running) stop();
        else hide();
      });
      document.documentElement.appendChild(host);
    }

    function hide() {
      host?.remove();
      host = null;
      clearInterval(ticker);
    }

    function render() {
      if (run.phase === 'idle') return hide();
      if (!host || !host.isConnected) mount();
      const pill = root.querySelector('.pill');
      pill.className = `pill ${run.running ? 'running' : ''} ${run.phase}`;
      pill.dir = t('@@bidi_dir');
      let msg = t(run.message, run.subs);
      if (run.phase === 'cooldown' && run.cooldownUntil) {
        const s = Math.max(0, Math.ceil((run.cooldownUntil - Date.now()) / 1000));
        msg = t('pillCooldown', [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]);
      }
      // The count goes in bold wherever the language puts it.
      const count = t('pillCount', ['\u0001'])
        .split('\u0001')
        .map(escape)
        .join(`<b>${run.count.toLocaleString()}</b>`);
      root.querySelector('.text').innerHTML = `${count} <span class="msg">· ${escape(msg)}</span>`;
      const btn = root.querySelector('button');
      btn.textContent = run.running ? t('stop') : '✕';
      btn.className = run.running ? '' : 'ghost';
      btn.title = t(run.running ? 'stopTitle' : 'dismiss');
      clearInterval(ticker);
      if (run.phase === 'cooldown') ticker = setInterval(render, 1000);
    }

    function escape(s) {
      return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    }

    return { render };
  })();

  // --- messaging -----------------------------------------------------------

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    switch (msg?.type) {
      case 'state':
        reply({ run, settings, likesPage: isLikesPage() });
        break;
      case 'start':
        reply(start(msg.settings));
        break;
      case 'stop':
        stop();
        reply({ ok: true });
        break;
    }
  });

  resume();
})();
