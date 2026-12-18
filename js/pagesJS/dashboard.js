import { getSession } from '../sesion.js';

const API_URL = 'http://localhost:3000';
const LOGIN_URL = '../login/login.html';

const THEMES = {
  amarillo: 'bg-accent text-on-accent',
  blanco: 'bg-white text-on-accent',
  negro: 'bg-black text-white'
};

const WEAK_PINS = [
  '0123', '1234', '2345', '3456', '4567', '5678', '6789',
  '3210', '4321', '5432', '6543', '7654', '8765', '9876'
];

const dashboardSections = ['espacio-usuario', 't-debito']
  .map((id) => document.getElementById(id));
const form = document.getElementById('form-tarjeta');
const errorBox = document.getElementById('form-tarjeta-error');
const submitBtn = form.querySelector('button[type="submit"]');
const submitText = submitBtn.textContent;
const list = document.getElementById('lista-tarjetas');
const preview = document.getElementById('tarjeta-preview');
const previewType = document.getElementById('tipo-tarjeta-preview');
const previewNickname = document.getElementById('apodo-tarjeta-preview');
const previewLogo = document.getElementById('logo-tarjeta-preview');

const PREVIEW_COLORS = {
  amarillo: 'card-preview-amarillo',
  blanco: 'card-preview-blanco',
  negro: 'card-preview-negro'
};

let user = null;
let cards = [];

const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined
  });
  if (!response.ok) throw new Error(`El servidor respondió con el error ${response.status}.`);
  return response.json();
}

async function hash(text) {
  const data = new TextEncoder().encode(text);
  const buffer = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomDigits(length) {
  const values = crypto.getRandomValues(new Uint8Array(length));
  return [...values].map((v) => v % 10).join('');
}

function expiryDate() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 5);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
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

function clearError() {
  errorBox.textContent = '';
  errorBox.classList.add('hidden');
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

function cardTemplate(card) {
  const isCredit = card.type === 'credito';
  const theme = THEMES[card.color] ?? THEMES.amarillo;
  const caption = [card.nickname, isCredit && card.cutDay ? `Corte: día ${card.cutDay}` : '']
    .filter(Boolean)
    .map(esc)
    .join(' · ');

  return `
    <div>
      <article aria-label="Tarjeta ${isCredit ? 'crédito' : 'débito'} Iguana Bank"
        class="flex aspect-[1.586/1] w-full flex-col justify-between rounded-card border border-white/10 p-6 shadow-2xl shadow-black/40 ${theme}">
        <div class="flex items-start justify-between gap-4">
          <h3 class="text-lg font-bold tracking-wide">Iguana Bank</h3>
          <span class="text-xs font-semibold uppercase tracking-[0.18em]">${isCredit ? 'Crédito' : 'Débito'}</span>
        </div>
        <div>
          <div class="mb-3 h-8 w-11 rounded-md border border-current/40"></div>
          <p class="font-mono text-base tracking-widest whitespace-nowrap sm:text-lg">•••• •••• •••• ${esc(card.number.slice(-4))}</p>
        </div>
        <div class="flex items-end justify-between gap-4">
          <div class="min-w-0">
            <p class="text-[0.65rem] font-medium uppercase tracking-[0.18em] opacity-70">Titular</p>
            <p class="truncate text-sm font-semibold uppercase tracking-[0.1em]">${esc(card.holder)}</p>
          </div>
          <div>
            <p class="text-[0.65rem] font-medium uppercase tracking-[0.18em] opacity-70">Válida hasta</p>
            <p class="font-mono text-sm font-semibold">${esc(card.expiresAt)}</p>
          </div>
        </div>
      </article>
      ${caption ? `<p class="mt-2 text-sm text-muted">${caption}</p>` : ''}
    </div>`;
}

function renderCards() {
  list.innerHTML = cards.map(cardTemplate).join('');
}

function updateCardPreview() {
  const type = form.querySelector('input[name="tipo"]:checked').value;
  const color = form.querySelector('input[name="color"]:checked').value;

  preview.classList.remove('debito-acento', 'credito-acento', ...Object.values(PREVIEW_COLORS));
  preview.classList.add(type === 'credito' ? 'credito-acento' : 'debito-acento', PREVIEW_COLORS[color]);
  previewType.textContent = type === 'credito' ? 'Crédito' : 'Débito';
  previewNickname.textContent = form.elements.namedItem('apodo').value.trim() || 'Mi tarjeta';
  previewLogo.classList.toggle('hidden', type !== 'credito');
}

function updateCardAvailability() {
  const title = document.getElementById('titulo-nueva-tarjeta');
  const availableType = ['debito', 'credito'].find(
    (type) => !cards.some((card) => card.type === type)
  );

  if (!availableType) {
    title.textContent = 'Ya tienes el máximo de dos tarjetas';
    return;
  }

  if (cards.length === 0) {
    title.textContent = `¡Bienvenido, ${user.name.trim().split(/\s+/)[0]}! Solicita tu primera tarjeta`;
    return;
  }

  const typeInput = form.querySelector(`input[name="tipo"][value="${availableType}"]`);
  typeInput.checked = true;
  title.textContent = `Solicita tu tarjeta de ${availableType === 'credito' ? 'crédito' : 'débito'}`;
}

function showView(hasCards) {
  dashboardSections.forEach((section) => section.classList.toggle('hidden', !hasCards));
}

form.addEventListener('input', updateCardPreview);
form.addEventListener('change', updateCardPreview);
updateCardPreview();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const data = new FormData(form);
  const type = data.get('tipo');

  if (cards.length >= 2) {
    showError('Ya tienes el máximo de dos tarjetas: una de débito y una de crédito.');
    return;
  }
  if (cards.some((card) => card.type === type)) {
    showError(`Ya tienes una tarjeta de ${type === 'credito' ? 'crédito' : 'débito'}. Solo puedes crear una de cada tipo.`);
    return;
  }

  const pin = data.get('pin');

  if (!/^\d{4}$/.test(pin)) {
    showError('El PIN debe tener exactamente 4 números.', 'pin');
    return;
  }
  if (pin !== data.get('confirmar_pin')) {
    showError('Los PIN no coinciden.', 'confirmar-pin');
    return;
  }
  if (/^(\d)\1{3}$/.test(pin) || WEAK_PINS.includes(pin)) {
    showError('Ese PIN es muy fácil de adivinar. Elige otro.', 'pin');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creando tarjeta...';

  try {
    const card = {
      userId: user.id,
      holder: data.get('nombre').trim(),
      nickname: data.get('apodo').trim(),
      type,
      color: data.get('color'),
      cutDay: type === 'credito' ? Number(data.get('fecha_corte')) : null,
      number: randomDigits(16),
      expiresAt: expiryDate(),
      pin: await hash(pin),
      status: 'active',
      createdAt: new Date().toISOString()
    };

    const created = await api('/cards', { method: 'POST', body: JSON.stringify(card) });

    cards.push(created);
    renderCards();
    form.reset();
    form.elements.namedItem('nombre').value = user.name;
    updateCardAvailability();
    updateCardPreview();
    showView(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    console.error(error);
    showError(
      error instanceof TypeError
        ? 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.'
        : error.message
    );
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = submitText;
  }
});

async function init() {
  user = getSession();
  if (!user) {
    window.location.href = LOGIN_URL;
    return;
  }

  const firstName = user.name.trim().split(' ')[0];
  document.getElementById('nombre-usuario').textContent = firstName;
  document.getElementById('nombre-titular').value = user.name;
  document.getElementById('titulo-debito').textContent = 'Tus tarjetas';
  document.getElementById('tipo-tarjeta')?.remove();

  try {
    cards = await api(`/cards?userId=${encodeURIComponent(user.id)}`);
  } catch (error) {
    console.error(error);
    showView(false);
    showError('No pudimos cargar tus tarjetas. Revisa tu conexión e inténtalo de nuevo.');
    return;
  }

  renderCards();
  updateCardAvailability();
  showView(cards.length > 0);
}

init();