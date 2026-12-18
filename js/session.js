const KEY = "session";

export const saveSession = ({ id, name, role }) =>
  localStorage.setItem(KEY, JSON.stringify({ id, name, role }));

export const getSession = () => JSON.parse(localStorage.getItem(KEY));

export function requireSession() {
  if (!getSession()) location.replace("login.html");
}

export function logout() {
  localStorage.removeItem(KEY);
  location.replace("login.html");
}