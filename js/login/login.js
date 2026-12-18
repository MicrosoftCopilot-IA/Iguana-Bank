import { login } from "../autenticacion.js";
import { setupPasswordToggles } from "./password-toggle.js";

setupPasswordToggles();

const form = document.getElementById("form-login");
const message = document.getElementById("mensaje-formulario");

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("text-red-300", isError);
  message.classList.toggle("text-green-300", !isError);
}

const params = new URLSearchParams(window.location.search);
const identifierField = form.elements.namedItem("identificador");
if (params.has("correo")) identifierField.value = params.get("correo");
if (params.has("registro")) showMessage("Tu cuenta fue creada. Ingresa con tus datos.");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;

  try {
    const data = Object.fromEntries(new FormData(form).entries());
    await login(data.identificador, data.password);
    showMessage("Inicio de sesión exitoso. Te llevamos al panel…");
    window.setTimeout(() => {
      window.location.href = "../dashboard/dashboard.html";
    }, 500);
  } catch (error) {
    console.error("No se pudo iniciar sesión:", error);
    showMessage(
      error instanceof TypeError
        ? "No pudimos conectar con el servidor. Verifica que la API esté activa."
        : error.message,
      true
    );
  } finally {
    button.disabled = false;
  }
});
