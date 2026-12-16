import { apiUrl } from './config.js';

export class ApiError extends Error {
  constructor(message, { status, cause } = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
  }
}

export class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

function normalize(value) {
  return String(value ?? '').trim().toLocaleLowerCase('es');
}

function parseBirthDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError('La fecha de nacimiento debe tener el formato YYYY-MM-DD.', 'birthDate');
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    throw new ValidationError('La fecha de nacimiento no es válida.', 'birthDate');
  }
  return date;
}

export function calculateAge(birthDate, today = new Date()) {
  const birth = parseBirthDate(birthDate);
  const reference = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (birth > reference) {
    throw new ValidationError('La fecha de nacimiento no puede ser futura.', 'birthDate');
  }

  let age = reference.getFullYear() - birth.getFullYear();
  const beforeBirthday = reference.getMonth() < birth.getMonth()
    || (reference.getMonth() === birth.getMonth() && reference.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function validateRegistration(data, today = new Date()) {
  if (!data || typeof data !== 'object') {
    throw new ValidationError('Los datos del registro son obligatorios.');
  }

  const birthDate = data.birthDate;
  const age = calculateAge(birthDate, today);
  if (age < 18) {
    throw new ValidationError('El registro requiere que la persona tenga al menos 18 años.', 'birthDate');
  }

  const email = normalize(data.email);
  const document = String(data.document ?? '').trim();
  if (!email) throw new ValidationError('El correo electrónico es obligatorio.', 'email');
  if (!document) throw new ValidationError('El documento es obligatorio.', 'document');

  return { ...data, email, document, birthDate, age };
}

async function request(path, options = {}, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') {
    throw new ApiError('La plataforma no dispone de fetch para comunicarse con el backend.');
  }

  try {
    const response = await fetchImpl(apiUrl(path), {
      ...options,
      headers: { Accept: 'application/json', ...(options.headers ?? {}) }
    });
    if (!response.ok) {
      let detail = '';
      try {
        detail = await response.text();
      } catch {
        detail = '';
      }
      throw new ApiError(`El backend respondió con HTTP ${response.status}${detail ? `: ${detail}` : '.'}`, {
        status: response.status
      });
    }
    return response.json();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('No fue posible conectarse con el backend de autenticación.', { cause: error });
  }
}

export async function listUsers(fetchImpl = globalThis.fetch) {
  return request('/users', {}, fetchImpl);
}

export async function findUserByEmail(email, fetchImpl = globalThis.fetch) {
  const users = await listUsers(fetchImpl);
  const normalizedEmail = normalize(email);
  return users.find((user) => normalize(user.email) === normalizedEmail) ?? null;
}

export async function findUserByDocument(document, fetchImpl = globalThis.fetch) {
  const users = await listUsers(fetchImpl);
  const normalizedDocument = String(document ?? '').trim();
  return users.find((user) => String(user.document ?? '').trim() === normalizedDocument) ?? null;
}

export async function authenticateUser(email, password, fetchImpl = globalThis.fetch) {
  const user = await findUserByEmail(email, fetchImpl);
  if (!user || user.password !== password) return null;
  const { password: omittedPassword, ...safeUser } = user;
  return safeUser;
}

export async function registerUser(data, { fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const validated = validateRegistration(data, now);
  const existingUsers = await listUsers(fetchImpl);
  const duplicateEmail = existingUsers.some((user) => normalize(user.email) === validated.email);
  if (duplicateEmail) {
    throw new ValidationError('Este correo ya está registrado.', 'email');
  }
  const duplicateDocument = existingUsers.some((user) => String(user.document ?? '').trim() === validated.document);
  if (duplicateDocument) {
    throw new ValidationError('Ya existe un usuario registrado con este documento.', 'document');
  }

  const { confirmPassword: omittedConfirmation, age: omittedAge, ...user } = validated;
  const payload = {
    ...user,
    role: user.role ?? 'client',
    createdAt: user.createdAt ?? new Date(now).toISOString()
  };
  return request('/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }, fetchImpl);
}
