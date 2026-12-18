import { registerUser } from "../autenticacion.js";
import { deleteUserImage, uploadUserImage } from "../api.js";
import { setupPasswordToggles } from "./password-toggle.js";

setupPasswordToggles();

const form = document.getElementById("form-registro");
const message = document.getElementById("mensaje-formulario");
const imageInput = document.getElementById("imagen-usuario");
const imagePreview = document.getElementById("vista-previa-imagen");
const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];
const maxImageSize = 5 * 1024 * 1024;
let previewUrl = null;

imageInput.addEventListener("change", () => {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  imagePreview.removeAttribute("src");
  imagePreview.classList.add("hidden");

  const image = imageInput.files[0];
  if (!image) return;
  if (!allowedImageTypes.includes(image.type) || image.size > maxImageSize) return;

  previewUrl = URL.createObjectURL(image);
  imagePreview.src = previewUrl;
  imagePreview.classList.remove("hidden");
});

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
  let uploadedImageUrl = null;

  try {
    const data = Object.fromEntries(new FormData(form).entries());
    const image = imageInput.files[0];
    if (data.password !== data.confirmar_password) {
      showMessage("Las contraseñas no coinciden.", true, "confirmar-password");
      return;
    }
    if (image && !allowedImageTypes.includes(image.type)) {
      showMessage("La imagen debe ser JPG, PNG o WebP.", true, "imagen-usuario");
      return;
    }
    if (image && image.size > maxImageSize) {
      showMessage("La imagen no puede superar los 5 MB.", true, "imagen-usuario");
      return;
    }

    if (image) {
      const upload = await uploadUserImage(image);
      uploadedImageUrl = upload.imageUrl;
    }

    await registerUser({
      name: data.nombre,
      document: data.cedula,
      birthDate: data.fecha_nacimiento,
      phone: data.celular,
      email: data.correo,
      password: data.password,
      imageUrl: uploadedImageUrl,
    });

    const email = data.correo.trim().toLocaleLowerCase("es");
    window.location.replace(`login.html?correo=${encodeURIComponent(email)}&registro=1`);
  } catch (error) {
    console.error("No se pudo completar el registro:", error);
    if (uploadedImageUrl) {
      try {
        await deleteUserImage(uploadedImageUrl);
      } catch (cleanupError) {
        console.error("No se pudo limpiar la imagen del registro fallido:", cleanupError);
      }
    }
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
