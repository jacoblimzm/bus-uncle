/**
 * storage.js — localStorage helpers
 *
 * Favourites schema: [{ id: "83139", customName: "Home" }, ...]
 * Theme schema:      "light" | "dark"  (absent = use OS preference)
 */

const Storage = (() => {
  const FAVS_KEY  = 'bu_favourites';
  const THEME_KEY = 'bu_theme';
  const MAX_FAVS  = 4;

  function getFavourites() {
    try {
      return JSON.parse(localStorage.getItem(FAVS_KEY)) || [];
    } catch {
      return [];
    }
  }

  function saveFavourites(arr) {
    localStorage.setItem(FAVS_KEY, JSON.stringify(arr));
  }

  function addFavourite(id, customName) {
    const favs = getFavourites();
    if (favs.length >= MAX_FAVS) return false;
    if (favs.some(f => f.id === id)) return false;
    favs.push({ id, customName: customName.trim() || id });
    saveFavourites(favs);
    return true;
  }

  function removeFavourite(id) {
    saveFavourites(getFavourites().filter(f => f.id !== id));
  }

  function renameFavourite(id, newName) {
    const favs = getFavourites().map(f =>
      f.id === id ? { ...f, customName: newName.trim() || id } : f
    );
    saveFavourites(favs);
  }

  function isFavourite(id) {
    return getFavourites().some(f => f.id === id);
  }

  function getTheme() {
    return localStorage.getItem(THEME_KEY); // null | "light" | "dark"
  }

  function setTheme(theme) {
    if (theme) {
      localStorage.setItem(THEME_KEY, theme);
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  }

  return {
    getFavourites, saveFavourites,
    addFavourite, removeFavourite, renameFavourite, isFavourite,
    getTheme, setTheme,
    MAX_FAVS,
  };
})();
