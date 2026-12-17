
import { registerUser } from './autentication.js';

const form = document.getElementById('form-registro');
const errorBox = document.getElementById('form-error');
const submitBtn = form.querySelector('button[type="submit"]');
const submitText = submitBtn.textContent;

function clearError() {
  errorBox.textContent = '';
  errorBox.classList.add('hidden');
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

function showError(message, inputId) {
  errorBox.textContent = message;
  errorBox.classList.remove('hidden');

  const input = inputId ? document.getElementById(inputId) : null;
  if (input) {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
}

function setLoading(loading) {
  submitBtn.disabled = loading;
  submitBtn.textContent = loading ? 'Creando cuenta...' : submitText;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const data = new FormData(form);
  const password = data.get('password');

  if (password !== data.get('confirmar_password')) {
    showError('Las contraseñas no coinciden.', 'confirmar-password');
    return;
  }

  const user = {
    name: data.get('nombre'),
    document: data.get('cedula'),
    birthDate: data.get('fecha_nacimiento'),
    phone: data.get('celular').replace(/\s/g, ''),
    email: data.get('correo'),
    password
  };

  setLoading(true);
  try {
    await registerUser(user);
    window.location.href = 'login.html';
  } catch (error) {
    console.error(error);
    const message = error instanceof TypeError
      ? 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.'
      : error.message;
    showError(message);
  } finally {
    setLoading(false);
  }
});