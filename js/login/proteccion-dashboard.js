import { getSession, logout, requireSession } from "../sesion.js";

const LOGIN_URL = "../login/login.html";

if (requireSession(LOGIN_URL)) {
  const session = getSession();
  const name = document.getElementById("nombre-usuario");
  if (name) name.textContent = session.name.trim().split(/\s+/)[0];

  document.querySelectorAll("[data-logout]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      logout(LOGIN_URL);
    });
  });

  document.body.classList.remove("invisible");
}
