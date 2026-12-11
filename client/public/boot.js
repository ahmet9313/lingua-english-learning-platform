(function () {
  try {
    var theme = localStorage.getItem('lingua_theme') || 'system';
    var dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    var root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.lang = localStorage.getItem('lingua_lang') || 'tr';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#161513' : '#faf9f6';
  } catch (e) {}
})();
