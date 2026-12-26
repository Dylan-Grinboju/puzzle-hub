// Shared state for the dashboard and the random page, kept in localStorage.
// "Played today" resets automatically when the date changes.

(function () {
  const KEY = "daily-puzzles:v1";
  const UI_KEY = "daily-puzzles:ui";
  const AUTO_KEY = "daily-puzzles:auto-open";

  // Storage can be blocked even on reads, or full on writes. Keep unsaved
  // changes on this page without interrupting the game launch.
  const unsaved = new Map();
  function load(key) {
    try { return JSON.parse(unsaved.get(key) ?? localStorage.getItem(key)); }
    catch { return null; }
  }

  function save(key, value) {
    const data = JSON.stringify(value);
    try {
      localStorage.setItem(key, data);
      unsaved.delete(key);
    } catch {
      unsaved.set(key, data);
    }
  }

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function read() {
    const s = load(KEY) || {};
    s.favorites ||= [];
    s.custom ||= [];
    s.hidden ||= [];
    if (s.playedDate !== todayKey()) { s.playedDate = todayKey(); s.played = []; }
    s.played ||= [];
    return s;
  }

  function write(s) { save(KEY, s); }

  function toggle(list, id) {
    const s = read();
    const i = s[list].indexOf(id);
    if (i >= 0) s[list].splice(i, 1); else s[list].push(id);
    write(s);
    return i < 0;
  }

  window.Store = {
    get: read,
    get hasUnsavedChanges() { return unsaved.size > 0; },
    get prefs() { return load(UI_KEY) || {}; },
    set prefs(value) { save(UI_KEY, value); },
    get autoOpen() { return load(AUTO_KEY) !== 0; },
    set autoOpen(enabled) { save(AUTO_KEY, enabled ? 1 : 0); },
    allGames() {
      const s = read();
      return [...window.GAMES, ...s.custom.map(g => ({ ...g, custom: true }))]
        .filter(g => !s.hidden.includes(g.id));
    },
    hiddenGames() {
      const s = read();
      return window.GAMES.filter(g => s.hidden.includes(g.id));
    },
    markPlayed(id) {
      const s = read();
      if (!s.played.includes(id)) { s.played.push(id); write(s); }
    },
    unmarkPlayed(id) {
      const s = read();
      s.played = s.played.filter(x => x !== id);
      write(s);
    },
    resetPlayed() { const s = read(); s.played = []; write(s); },
    toggleFavorite(id) { return toggle("favorites", id); },
    addCustom(game) { const s = read(); s.custom.push(game); write(s); },
    removeGame(id) {
      const s = read();
      if (s.custom.some(g => g.id === id)) s.custom = s.custom.filter(g => g.id !== id);
      else if (!s.hidden.includes(id)) s.hidden.push(id);
      write(s);
    },
    restoreAll() { const s = read(); s.hidden = []; write(s); },

    // Filters shared by the dashboard and the random page.
    // opts: { cat, fav, unplayed, q }
    filter(games, opts) {
      const s = read();
      const q = (opts.q || "").trim().toLowerCase();
      return games.filter(g =>
        (!opts.cat || g.cat === opts.cat) &&
        (!opts.fav || s.favorites.includes(g.id)) &&
        (!opts.unplayed || !s.played.includes(g.id)) &&
        (!q || g.name.toLowerCase().includes(q) || (g.desc || "").toLowerCase().includes(q))
      );
    },
  };
})();
