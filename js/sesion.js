const KEY = "session";

export function saveSession({ id, name, role }) {
  if (
    (typeof id !== "string" && typeof id !== "number") ||
    typeof name !== "string" ||
    !name.trim()
  ) {
    throw new Error("No se puede guardar una sesión sin usuario válido.");
  }
  localStorage.setItem(KEY, JSON.stringify({ id, name: name.trim(), role: role || "client" }));
}

export function getSession() {
  const savedSession = localStorage.getItem(KEY);
  if (savedSession === null) return null;

  let session;
  try {
    session = JSON.parse(savedSession);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    localStorage.removeItem(KEY);
    return null;
  }

  if (
    !session ||
    (typeof session.id !== "string" && typeof session.id !== "number") ||
    typeof session.name !== "string" ||
    !session.name.trim()
  ) {
    localStorage.removeItem(KEY);
    return null;
  }
  return session;
}

export function requireSession(redirectUrl) {
  if (getSession()) return true;
  window.location.replace(redirectUrl);
  return false;
}

export function logout(redirectUrl) {
  localStorage.removeItem(KEY);
  window.location.replace(redirectUrl);
}