import { registerUser } from "../autenticacion.js";
import { setupPasswordToggles } from "./password-toggle.js";

setupPasswordToggles();

const form = document.getElementById("form-registro");
const message = document.getElementById("mensaje-formulario");

function showMessage(text, isError = false, inputId) {
  message.textContent = text;
  message.classList.toggle("text-red-300", isError);
  message.classList.toggle("text-green-300", !isError);

  if (inputId) {
    const input = document.getElementById(inputId);
    input.setAttribute("aria-invalid", "true");
    input.focus();
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  form.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));

  try {
    const data = Object.fromEntries(new FormData(form).entries());
    if (data.password !== data.confirmar_password) {
      showMessage("Las contraseñas no coinciden.", true, "confirmar-password");
      return;
    }

    await registerUser({
      name: data.nombre,
      document: data.cedula,
      birthDate: data.fecha_nacimiento,
      phone: data.celular,
      email: data.correo,
      password: data.password,
    });

    const email = data.correo.trim().toLocaleLowerCase("es");
    window.location.replace(`login.html?correo=${encodeURIComponent(email)}&registro=1`);
  } catch (error) {
    console.error("No se pudo completar el registro:", error);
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
