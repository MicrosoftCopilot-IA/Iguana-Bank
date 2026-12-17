export const API_BASE_URL = 'http://localhost:3000';

export function apiUrl(path = '') {
  return new URL(path.replace(/^\//, ''), `${API_BASE_URL}/`).toString();
}
