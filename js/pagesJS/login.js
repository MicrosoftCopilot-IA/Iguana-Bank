const USERS_KEY = 'iguana-bank-users';
const SESSION_KEY = 'iguana-bank-session';
const PBKDF2_ITERATIONS = 210_000;
const encoder = new TextEncoder();

function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle('text-red-300', isError);
  element.classList.toggle('text-green-300', !isError);
}

function readUsers() {
  const savedUsers = localStorage.getItem(USERS_KEY);
  if (savedUsers === null) return [];

  const users = JSON.parse(savedUsers);
  if (!Array.isArray(users)) {
    throw new Error('Los datos guardados no tienen un formato válido.');
  }
  return users;
}

function normalizeEmail(email) {
  return email.trim().toLocaleLowerCase('es');
}

function normalizePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('57') ? digits.slice(2) : digits;
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePasswordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt,
    iterations: PBKDF2_ITERATIONS,
    hash: 'SHA-256'
  }, key, 256);
  return toHex(new Uint8Array(bits));
}

async function createPasswordRecord(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    salt: toHex(salt),
    hash: await derivePasswordHash(password, salt)
  };
}

function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error('La credencial guardada no es válida.');
  return Uint8Array.from(hex.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
}

async function verifyPassword(password, credential) {
  if (!credential || typeof credential.salt !== 'string' || typeof credential.hash !== 'string') return false;
  const hash = await derivePasswordHash(password, hexToBytes(credential.salt));
  return hash === credential.hash;
}

function getFormData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

const registerForm = document.querySelector('#form-registro');
if (registerForm) {
  const message = document.querySelector('#mensaje-formulario');
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = registerForm.querySelector('button[type="submit"]');
    button.disabled = true;

    try {
      const data = getFormData(registerForm);
      if (data.password !== data.confirmar_password) {
        showMessage(message, 'Las contraseñas no coinciden.', true);
        return;
      }

      const email = normalizeEmail(data.correo);
      const phone = normalizePhone(data.celular);
      if (!/^\d{10}$/.test(phone)) {
        showMessage(message, 'El celular debe tener exactamente 10 dígitos.', true);
        return;
      }

      const users = readUsers();
      if (users.some((user) => normalizeEmail(user.email) === email)) {
        showMessage(message, 'Este correo ya está registrado.', true);
        return;
      }
      if (users.some((user) => user.document === data.cedula.trim())) {
        showMessage(message, 'Ya existe una cuenta con esta cédula.', true);
        return;
      }
      if (users.some((user) => normalizePhone(user.phone) === phone)) {
        showMessage(message, 'Ya existe una cuenta con este celular.', true);
        return;
      }

      const user = {
        name: data.nombre.trim(),
        document: data.cedula.trim(),
        birthDate: data.fecha_nacimiento,
        phone,
        email,
        credential: await createPasswordRecord(data.password),
        createdAt: new Date().toISOString()
      };
      localStorage.setItem(USERS_KEY, JSON.stringify([...users, user]));
      showMessage(message, 'Cuenta creada. Te llevamos al inicio de sesión…');
      window.setTimeout(() => {
        window.location.href = `login.html?correo=${encodeURIComponent(email)}&registro=1`;
      }, 700);
    } catch (error) {
      console.error('No se pudo completar el registro:', error);
      showMessage(message, 'No se pudieron guardar los datos en este navegador. Revisa el almacenamiento e inténtalo de nuevo.', true);
    } finally {
      button.disabled = false;
    }
  });
}

const loginForm = document.querySelector('#form-login');
if (loginForm) {
  const message = document.querySelector('#mensaje-formulario');
  const params = new URLSearchParams(window.location.search);
  const emailField = loginForm.elements.namedItem('correo');
  if (params.has('correo')) emailField.value = params.get('correo');
  if (params.has('registro')) showMessage(message, 'Tu cuenta fue creada. Ingresa con tus datos.');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;

    try {
      const data = getFormData(loginForm);
      const email = normalizeEmail(data.correo);
      const phone = normalizePhone(data.celular);
      const user = readUsers().find((candidate) =>
        normalizeEmail(candidate.email) === email && normalizePhone(candidate.phone) === phone
      );

      if (!user || !(await verifyPassword(data.password, user.credential))) {
        showMessage(message, 'Correo, celular o contraseña incorrectos.', true);
        return;
      }

      const { credential, ...sessionUser } = user;
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        ...sessionUser,
        authenticatedAt: new Date().toISOString()
      }));
      showMessage(message, `¡Bienvenido/a, ${user.name}! Sesión iniciada.`);
      window.setTimeout(() => {
        window.location.href = '../../index.html';
      }, 700);
    } catch (error) {
      console.error('No se pudo iniciar sesión:', error);
      showMessage(message, 'No se pudo leer la cuenta guardada. Revisa el almacenamiento e inténtalo de nuevo.', true);
    } finally {
      button.disabled = false;
    }
  });
}
