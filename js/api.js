import { API_URL } from "./config.js";

async function request(path, options) {
  const res = await fetch(`${API_URL}${path}`, options);
  if (!res.ok) throw new Error(`El servidor respondió con el error ${res.status}.`);
  return res.json();
}

export const getUsersByEmail = (email) =>
  request(`/usuarios?email=${encodeURIComponent(email)}`);

export const getUsersByDocument = (document) =>
  request(`/usuarios?documento=${encodeURIComponent(document)}`);

export const getUsers = () => request("/usuarios");

export const createUser = (user) =>
  request("/usuarios", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });

export const uploadUserImage = (image) => {
  const formData = new FormData();
  formData.append("imagen", image);
  return request("/imagenes-usuarios", {
    method: "POST",
    body: formData,
  });
};

export const deleteUserImage = (imageUrl) => {
  const filename = imageUrl.split("/").pop();
  return request(`/imagenes-usuarios/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  });
};