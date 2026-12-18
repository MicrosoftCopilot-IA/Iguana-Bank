import { API_URL } from "./config.js";

async function request(path, options) {
  const res = await fetch(`${API_URL}${path}`, options);
  if (!res.ok) throw new Error("No se pudo conectar con el servidor");
  return res.json();
}

export const getUsersByEmail = (email) =>
  request(`/users?email=${encodeURIComponent(email)}`);

export const getUsersByDocument = (document) =>
  request(`/users?document=${encodeURIComponent(document)}`);

export const createUser = (user) =>
  request("/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });