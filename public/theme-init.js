// Apply the saved appearance before the app paints.
(() => {
  let preference = "system";
  try {
    preference = localStorage.getItem("gpop-appearance") || "system";
  } catch {}
  const dark =
    preference === "dark" ||
    (preference !== "light" &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#10151e" : "#f6f7f9");
})();
