/**
 * Digital Suchna - 6 Solid Color Palettes & Live Theme Manager
 * Applied across both the public portal and Admin Panel.
 * Synced with Google Sheets SiteSettings key: "colorTheme".
 */
(function (window) {
  'use strict';

  var STORAGE_KEY = 'ds_color_theme';
  var DEFAULT_THEME = 'royal-saffron';

  var PALETTES = [
    {
      id: 'royal-saffron',
      name: 'Royal Navy & Saffron',
      description: 'Classic high-trust Indian portal look',
      primary: '#0f2b5b',
      accent: '#ff5a1f',
      bg: '#f4f6fa'
    },
    {
      id: 'emerald-gold',
      name: 'Forest Emerald & Gold',
      description: 'Fresh calm green with warm amber',
      primary: '#064e3b',
      accent: '#d97706',
      bg: '#f2f7f5'
    },
    {
      id: 'cobalt-teal',
      name: 'Cobalt Blue & Teal',
      description: 'Modern crisp education portal feel',
      primary: '#1e3a8a',
      accent: '#0d9488',
      bg: '#f2f6fb'
    },
    {
      id: 'crimson-slate',
      name: 'Charcoal & Crimson',
      description: 'Bold editorial newsroom contrast',
      primary: '#18181b',
      accent: '#dc2626',
      bg: '#f5f5f7'
    },
    {
      id: 'indigo-sky',
      name: 'Deep Indigo & Sky Blue',
      description: 'Clean contemporary tech aesthetic',
      primary: '#312e81',
      accent: '#0284c7',
      bg: '#f3f4fb'
    },
    {
      id: 'plum-coral',
      name: 'Deep Plum & Coral',
      description: 'Distinctive eye-catching brand style',
      primary: '#4a1d6b',
      accent: '#e11d48',
      bg: '#f8f4fb'
    }
  ];

  function isValidTheme(id) {
    return PALETTES.some(function (p) { return p.id === id; });
  }

  function applyTheme(themeId, persist) {
    var chosen = isValidTheme(themeId) ? themeId : DEFAULT_THEME;
    document.documentElement.setAttribute('data-theme', chosen);
    if (persist !== false) {
      try { localStorage.setItem(STORAGE_KEY, chosen); } catch (e) {}
    }
    return chosen;
  }

  function getSavedTheme() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (isValidTheme(saved)) return saved;
    } catch (e) {}
    return DEFAULT_THEME;
  }

  // Apply immediately before paint so there is no color flash
  applyTheme(getSavedTheme(), false);

  window.DSThemes = {
    PALETTES: PALETTES,
    DEFAULT_THEME: DEFAULT_THEME,
    applyTheme: applyTheme,
    getSavedTheme: getSavedTheme
  };
})(window);
