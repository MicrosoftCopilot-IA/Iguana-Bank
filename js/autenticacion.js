import { createUser, getUsers } from "./api.js";
import { saveSession } from "./sesion.js";

const PBKDF2_ITERATIONS = 210_000;
const encoder = new TextEncoder();

function normalizeEmail(email) {
  return email.trim().toLocaleLowerCase("es");
}

function normalizePhone(phone) {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("57") ? digits.slice(2) : digits;
}

function meetsPasswordRequirements(password) {
  return password.length >= 8 && /\p{Lu}/u.test(password) && /[\p{P}\p{S}]/u.test(password);
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function derivePasswordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt,
    iterations: PBKDF2_ITERATIONS,
    hash: "SHA-256",
  }, key, 256);
  return toHex(new Uint8Array(bits));
}

function hexToBytes(hex) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) throw new Error("La credencial guardada no es válida.");
  return Uint8Array.from(hex.match(/.{2}/g), (byte) => Number.parseInt(byte, 16));
}

async function verifyPassword(password, credential) {
  if (typeof credential !== "string") return false;
  const [saltHex, savedHash] = credential.split(":");
  if (!saltHex || !savedHash) return false;
  return (await derivePasswordHash(password, hexToBytes(saltHex))) === savedHash;
}

function getAge(birthDate) {
  const [year, month, day] = birthDate.split("-").map(Number);
  const today = new Date();
  const beforeBirthday = today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day);
  return today.getFullYear() - year - Number(beforeBirthday);
}

export async function registerUser(data) {
  const nombre = data.name.trim();
  const documento = data.document.trim();
  const email = normalizeEmail(data.email);
  const celular = normalizePhone(data.phone);
  const { birthDate, password } = data;

  if (!nombre || !documento || !email || !celular || !birthDate || !password) {
    throw new Error("Todos los campos son obligatorios.");
  }
  if (!meetsPasswordRequirements(password)) {
    throw new Error("La contraseña debe tener mínimo 8 caracteres, una letra mayúscula y un signo especial.");
  }
  if (!/^\d{10}$/.test(celular)) {
    throw new Error("El celular debe tener exactamente 10 dígitos.");
  }
  const birthDateValue = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(birthDateValue.getTime())) {
    throw new Error("La fecha de nacimiento no es válida.");
  }
  if (birthDateValue > new Date()) {
    throw new Error("La fecha de nacimiento no puede ser futura.");
  }
  const edad = getAge(birthDate);
  if (edad < 18) {
    throw new Error("Debes ser mayor de edad para crear una cuenta.");
  }

  const users = await getUsers();
  if (users.some((user) => normalizeEmail(user.email) === email)) {
    throw new Error("Este correo ya está registrado.");
  }
  if (users.some((user) => user.documento === documento)) {
    throw new Error("Ya existe una cuenta con esta cédula.");
  }
  if (users.some((user) => normalizePhone(user.celular) === celular)) {
    throw new Error("Ya existe una cuenta con este celular.");
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  return createUser({
    nombre,
    documento,
    "fecha-nacimiento": birthDate,
    edad,
    celular,
    email,
    contrasena: `${toHex(salt)}:${await derivePasswordHash(password, salt)}`,
    rol: "client",
    createdAt: new Date().toISOString(),
    imagen: data.imageUrl || null,
  });
}

export async function login(identifier, password) {
  const normalizedIdentifier = identifier.trim();
  const isEmail = normalizedIdentifier.includes("@");
  const normalizedEmail = normalizeEmail(normalizedIdentifier);
  const normalizedPhone = normalizePhone(normalizedIdentifier);

  if (!isEmail && !/^\d{10}$/.test(normalizedPhone)) {
    throw new Error("Ingresa un correo válido o un celular de 10 dígitos.");
  }

  const users = await getUsers();
  const user = users.find((candidate) =>
    isEmail
      ? normalizeEmail(candidate.email) === normalizedEmail
      : normalizePhone(candidate.celular) === normalizedPhone
  );

  if (!user || !(await verifyPassword(password, user.contrasena))) {
    throw new Error("Correo o celular y contraseña incorrectos.");
  }

  saveSession({ id: user.id, name: user.nombre, role: user.rol || "client" });
  return user;
}
