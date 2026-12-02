// "Expand all files" per commit, and open a commit's files when linked to directly.
document.querySelectorAll("[data-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const files = button.closest("section").querySelectorAll("details.file");
    const open = button.textContent.startsWith("Expand");
    files.forEach((d) => (d.open = open));
    button.textContent = open ? "Collapse all files" : "Expand all files";
  });
});
