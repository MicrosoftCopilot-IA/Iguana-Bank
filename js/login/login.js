import { getUserByEmail } from "../api.js";

const form = document.querySelector("#formulario form");
const boton = form.querySelector('button[type="submit"]');

// Debe ser el mismo algoritmo que usas al registrar
async function hashPassword(password) {
  const data = new TextEncoder().encode(password);
  const buffer = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Deja solo los últimos 10 dígitos (ignora espacios y +57)
const limpiarCelular = (valor) => String(valor).replace(/\D/g, "").slice(-10);

function mostrarError(mensaje) {
  Swal.fire({ icon: "error", title: "No pudimos ingresar", text: mensaje });
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const correo = form.correo.value.trim().toLowerCase();
  const celular = limpiarCelular(form.celular.value);
  const password = form.password.value;

  if (!correo || !celular || !password) return mostrarError("Completa todos los campos.");
  if (celular.length !== 10) return mostrarError("El celular debe tener 10 dígitos.");
  if (password.length < 8) return mostrarError("La contraseña debe tener mínimo 8 caracteres.");

  boton.disabled = true; // evita doble clic

  try {
    const user = await getUserByEmail(correo);
    const hash = await hashPassword(password);

    if (!user || limpiarCelular(user.phone) !== celular || user.password !== hash) {
      return mostrarError("Correo, celular o contraseña incorrectos.");
    }

    // La sesión se guarda sin la contraseña
    const { password: _, ...sesion } = user;
    localStorage.setItem("session", JSON.stringify(sesion));

    window.location.replace("home.html");
  } catch (error) {
    console.error(error);
    mostrarError("No hay conexión con el servidor.");
  } finally {
    boton.disabled = false;
  }
});