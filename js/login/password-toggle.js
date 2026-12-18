export function setupPasswordToggles(root = document) {
  root.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
    const input = document.getElementById(toggle.getAttribute("aria-controls"));
    const showIcon = toggle.querySelector("[data-eye-show]");
    const hideIcon = toggle.querySelector("[data-eye-hide]");
    if (!input || !showIcon || !hideIcon) {
      throw new Error("No se encontró el campo de contraseña o su icono.");
    }

    toggle.addEventListener("click", () => {
      const isVisible = input.type === "password";
      const action = isVisible ? "Ocultar" : "Mostrar";
      input.type = isVisible ? "text" : "password";
      showIcon.classList.toggle("hidden", isVisible);
      hideIcon.classList.toggle("hidden", !isVisible);
      toggle.setAttribute("aria-label", `${action} contraseña`);
      toggle.setAttribute("aria-pressed", String(isVisible));
    });
  });
}
