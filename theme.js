(function () {
  const storageKey = "henry-portfolio-theme-v1";
  const root = document.documentElement;
  const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function readThemePreference() {
    try {
      const preference = window.localStorage.getItem(storageKey);
      return preference === "light" || preference === "dark" ? preference : null;
    } catch (error) {
      console.error("Could not read the saved theme preference.", error);
      return null;
    }
  }

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.content = theme === "dark" ? "#11120f" : "#f5f5f3";

    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      const nextTheme = theme === "dark" ? "light" : "dark";
      const label = nextTheme === "dark" ? "Dark mode" : "Light mode";
      button.setAttribute("aria-label", `Switch to ${label.toLowerCase()}`);
      button.setAttribute("aria-pressed", String(theme === "dark"));
      button.title = `Switch to ${label.toLowerCase()}`;
      const icon = button.querySelector("[data-theme-icon]");
      const text = button.querySelector("[data-theme-label]");
      if (icon) icon.textContent = theme === "dark" ? "☼" : "☾";
      if (text) text.textContent = label;
    });
  }

  let preference = readThemePreference();
  let currentTheme = preference || (mediaQuery.matches ? "dark" : "light");
  applyTheme(currentTheme);

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        currentTheme = currentTheme === "dark" ? "light" : "dark";
        preference = currentTheme;
        applyTheme(currentTheme);
        try {
          window.localStorage.setItem(storageKey, currentTheme);
        } catch (error) {
          console.error("Could not save the theme preference.", error);
        }
      });
    });
    applyTheme(currentTheme);
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey) return;
    preference = event.newValue === "light" || event.newValue === "dark" ? event.newValue : null;
    currentTheme = preference || (mediaQuery.matches ? "dark" : "light");
    applyTheme(currentTheme);
  });

  mediaQuery.addEventListener("change", (event) => {
    if (preference) return;
    currentTheme = event.matches ? "dark" : "light";
    applyTheme(currentTheme);
  });
})();
