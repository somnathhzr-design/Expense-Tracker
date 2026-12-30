// Runs before the page is drawn, so the right colors show before the database loads.
// The real setting is settings.theme in SQLite; localStorage holds a copy.
(function () {
  const KEY = 'expense-tracker.theme';
  const PAGE = { light: '#e8ebee', dark: '#10161c' };

  window.applyTheme = function (theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    document.querySelector('meta[name="theme-color"]').content = PAGE[value];
    try { localStorage.setItem(KEY, value); } catch { /* only a copy */ }
  };

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* use light */ }
  window.applyTheme(saved);
})();
