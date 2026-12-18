import { getUsersByEmail, getUsersByDocument, createUser } from "./api.js";
import { saveSession } from "./session.js";

async function hash(text) {
  const data = new TextEncoder().encode(text);
  const buffer = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getAge(birthDate) {
  const [year, month, day] = birthDate.split("-").map(Number);
  const today = new Date();
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month && today.getDate() < day);
  return beforeBirthday ? age - 1 : age;
}

export async function registerUser(data) {
  const name = data.name.trim();
  const document = data.document.trim();
  const email = data.email.trim().toLowerCase();
  const phone = data.phone.trim();
  const { birthDate, password } = data;

  if (!name || !document || !email || !phone || !password || !birthDate) {
    throw new Error("Todos los campos son obligatorios");
  }
  const [y, m, d] = birthDate.split("-").map(Number);
  if (new Date(y, m - 1, d) > new Date()) {
    throw new Error("La fecha de nacimiento no puede ser futura");
  }
  if (getAge(birthDate) < 18) {
    throw new Error("Eres menor de edad. Acércate a la oficina más cercana para recibir asesoría");
  }
  if ((await getUsersByEmail(email)).length) {
    throw new Error("Ese correo ya está registrado");
  }
  if ((await getUsersByDocument(document)).length) {
    throw new Error("Ese documento ya está registrado");
  }

  return createUser({
    name, document, birthDate, email, phone,
    password: await hash(password),
    role: "client",
    createdAt: new Date().toISOString(),
  });
}

export async function login(email, password) {
  const [user] = await getUsersByEmail(email.trim().toLowerCase());
  if (!user || user.password !== (await hash(password))) {
    throw new Error("Correo o contraseña incorrectos");
  }
  saveSession(user);
  return user;
}