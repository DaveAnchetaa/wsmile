try {
  var theme = localStorage.getItem("theme") || "dark";
  if (theme === "system") {
    theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  var root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
} catch (_) {
  // Keep the server-rendered default theme when browser APIs are unavailable.
}
