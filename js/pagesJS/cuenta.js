import { getSession } from './session.js';

const API_URL = 'http://localhost:3000';
const LOGIN_URL = '../pages/login.html';
const TRANSFER_URL = 'transferencias.html';

const theme = { background: '#2B3550', color: '#FFFFFF' };
const TYPE_LABELS = { ahorros: 'Cuenta de Ahorros', corriente: 'Cuenta Corriente' };
const INCOME_TYPES = ['transfer_in', 'deposit', 'yield', 'cashback'];

const BADGE_BASE = 'rounded-pill px-2.5 py-0.5 text-xs font-semibold';
const BADGE_ACTIVE = `${BADGE_BASE} bg-success/15 text-success`;
const BADGE_BLOCKED = `${BADGE_BASE} bg-error text-white`;
const LOCK_BASE = 'cursor-pointer rounded-pill border px-5 py-3 text-sm font-semibold transition-colors';

const $ = (id) => document.getElementById(id);
const listaCuentas = $('lista-cuentas');
const listaMovimientos = $('lista-movimientos');
const detalle = $('detalle');
const btnBloqueo = $('btn-bloqueo');
const modalNueva = $('modal-nueva');
const formNueva = $('form-nueva-cuenta');
const errorNueva = $('error-nueva-cuenta');
const operaciones = document.querySelectorAll('[data-op]');

let user = null;
let accounts = [];
let selectedId = null;

const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = (value) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(value));

const last4 = (number) => String(number).slice(-4);
const formatNumber = (number) => String(number).replace(/(\d{4})(?=\d)/g, '$1 ');

const sameId = (a, b) => String(a) === String(b);
const selected = () => accounts.find((a) => sameId(a.id, selectedId));

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined
  });
  if (!response.ok) throw new Error(`El servidor respondió con el error ${response.status}.`);
  return response.json();
}

const networkMessage = (error) =>
  error instanceof TypeError
    ? 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.'
    : error.message;

function randomDigits(length) {
  const values = crypto.getRandomValues(new Uint8Array(length));
  return [...values].map((v) => v % 10).join('');
}

function renderSummary() {
  const total = accounts.reduce((sum, a) => sum + Number(a.balance), 0);
  $('saldo-total').textContent = money(total);
}

function accountCard(account) {
  const blocked = account.status === 'blocked';
  const isSelected = sameId(account.id, selectedId);
  const border = isSelected ? 'border-accent' : 'border-white/10 transition-colors hover:border-accent/50';

  return `
    <li>
      <a href="#detalle" data-id="${esc(account.id)}" ${isSelected ? 'aria-current="true"' : ''}
        class="block rounded-2xl border ${border} bg-surface p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold">${esc(TYPE_LABELS[account.type] ?? 'Cuenta')}</span>
          <span class="${blocked ? BADGE_BLOCKED : BADGE_ACTIVE}">${blocked ? 'Bloqueada' : 'Activa'}</span>
        </div>
        <p class="mt-1 text-sm text-muted">•••• ${esc(last4(account.number))}</p>
        <p class="mt-3 text-xl font-extrabold ${blocked ? 'text-muted' : ''}">${esc(money(account.balance))}</p>
      </a>
    </li>`;
}

function renderList() {
  listaCuentas.innerHTML = accounts.length
    ? accounts.map(accountCard).join('')
    : '<li class="rounded-2xl border border-dashed border-white/20 p-6 text-center text-sm text-muted">Aún no tienes cuentas. Abre la primera con el botón "+ Nueva cuenta".</li>';
}

function renderDetail() {
  const account = selected();
  detalle.classList.toggle('hidden', !account);
  if (!account) return;

  const blocked = account.status === 'blocked';

  $('titulo-detalle').textContent = TYPE_LABELS[account.type] ?? 'Cuenta';
  $('estado-cuenta').textContent = blocked ? 'Bloqueada' : 'Activa';
  $('estado-cuenta').className = blocked ? BADGE_BLOCKED : BADGE_ACTIVE;
  $('numero-cuenta').textContent = formatNumber(account.number);
  $('saldo-cuenta').textContent = money(account.balance);

  $('aviso-bloqueo').classList.toggle('hidden', !blocked);
  operaciones.forEach((button) => (button.disabled = blocked));

  btnBloqueo.textContent = blocked ? 'Desbloquear cuenta' : 'Bloquear cuenta';
  btnBloqueo.className = `${LOCK_BASE} ${blocked ? 'border-success hover:bg-success' : 'border-error hover:bg-error'}`;
  $('texto-bloqueo').textContent = blocked
    ? 'Tu cuenta está bloqueada. Desbloquéala cuando quieras volver a operar.'
    : '¿No reconoces un movimiento o perdiste tu tarjeta? Bloquea la cuenta al instante.';
}

function describe(tx) {
  if (tx.type === 'transfer_out') return `Transferencia a ${tx.counterpartName ?? 'otra cuenta'}`;
  if (tx.type === 'transfer_in') return `Transferencia de ${tx.counterpartName ?? 'otra cuenta'}`;
  return tx.description ?? tx.concept ?? 'Movimiento';
}

function movementItem(tx) {
  const income = INCOME_TYPES.includes(tx.type);
  const date = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(tx.createdAt));
  const note = tx.concept && tx.type.startsWith('transfer') ? ` · ${tx.concept}` : '';

  return `
    <li class="flex items-center gap-4 py-4">
      <span aria-hidden="true" class="grid size-10 shrink-0 place-items-center rounded-full font-bold ${income ? 'bg-success/15 text-success' : 'bg-white/10'}">${income ? '↓' : '↑'}</span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold">${esc(describe(tx))}</p>
        <p class="truncate text-xs text-muted">${esc(date + note)}</p>
      </div>
      <p class="text-sm font-bold ${income ? 'text-success' : ''}">${income ? '+' : '−'}${esc(money(tx.amount))}</p>
    </li>`;
}

async function loadMovements() {
  const id = selectedId;
  if (id === null) return;
  listaMovimientos.innerHTML = '<li class="py-4 text-sm text-muted">Cargando movimientos...</li>';

  try {
    const items = await api(`/transactions?accountId=${encodeURIComponent(id)}`);
    if (!sameId(id, selectedId)) return; // el usuario cambió de cuenta mientras cargaba

    const latest = items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 20);
    listaMovimientos.innerHTML = latest.length
      ? latest.map(movementItem).join('')
      : '<li class="py-4 text-sm text-muted">Esta cuenta aún no tiene movimientos.</li>';
  } catch (error) {
    console.error(error);
    listaMovimientos.innerHTML = `<li class="py-4 text-sm text-muted">${esc(networkMessage(error))}</li>`;
  }
}

function render() {
  renderSummary();
  renderList();
  renderDetail();
}

listaCuentas.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-id]');
  if (!link || sameId(link.dataset.id, selectedId)) return;
  selectedId = link.dataset.id;
  render();
  loadMovements();
});

operaciones.forEach((button) =>
  button.addEventListener('click', () => {
    const op = button.dataset.op;
    if (op === 'transferir') {
      window.location.href = TRANSFER_URL;
      return;
    }
    Swal.fire({ ...theme, icon: 'info', title: 'Próximamente', text: `La opción de ${op} estará disponible muy pronto.` });
  })
);

async function generateNumber(type) {
  const prefix = type === 'corriente' ? '4' : '3';
  for (let attempt = 0; attempt < 5; attempt++) {
    const number = prefix + randomDigits(11); 
    const taken = await api(`/accounts?number=${number}`);
    if (!taken.length) return number;
  }
  throw new Error('No pudimos generar el número de cuenta. Inténtalo de nuevo.');
}

formNueva.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorNueva.classList.add('hidden');

  const type = new FormData(formNueva).get('tipo');
  const submit = formNueva.querySelector('button[type="submit"]');
  submit.disabled = true;

  try {
    const number = await generateNumber(type);
    const created = await api('/accounts', {
      method: 'POST',
      body: JSON.stringify({
        userId: user.id,
        type,
        number,
        balance: 0,
        status: 'active',
        createdAt: new Date().toISOString()
      })
    });

    accounts.push(created);
    selectedId = created.id;
    formNueva.reset();
    modalNueva.hidePopover(); 
    render();
    loadMovements();

    Swal.fire({
      ...theme,
      icon: 'success',
      title: '¡Cuenta abierta!',
      text: `Tu ${TYPE_LABELS[type]} quedó lista. N.° ${formatNumber(number)}`,
      confirmButtonColor: '#00B37A'
    });
  } catch (error) {
    console.error(error);
    errorNueva.textContent = networkMessage(error);
    errorNueva.classList.remove('hidden');
  } finally {
    submit.disabled = false;
  }
});

btnBloqueo.addEventListener('click', async () => {
  const account = selected();
  if (!account) return;
  const blocking = account.status === 'active';

  const result = await Swal.fire({
    ...theme,
    title: blocking ? '¿Bloquear esta cuenta?' : '¿Desbloquear esta cuenta?',
    text: blocking
      ? 'Mientras esté bloqueada no podrás depositar, retirar ni transferir. Podrás desbloquearla cuando quieras.'
      : 'Podrás volver a depositar, retirar y transferir desde esta cuenta.',
    icon: 'warning',
    showCancelButton: true,
    reverseButtons: true,
    confirmButtonText: blocking ? 'Sí, bloquear' : 'Sí, desbloquear',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: blocking ? '#CD1900' : '#00B37A',
    cancelButtonColor: '#667A99',
    showLoaderOnConfirm: true,
    allowOutsideClick: () => !Swal.isLoading(),
    preConfirm: async () => {
      try {
        return await api(`/accounts/${account.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: blocking ? 'blocked' : 'active' })
        });
      } catch (error) {
        console.error(error);
        Swal.showValidationMessage(networkMessage(error));
      }
    }
  });

  if (!result.isConfirmed) return;

  account.status = result.value.status;
  render();

  Swal.fire({
    ...theme,
    icon: 'success',
    title: blocking ? 'Cuenta bloqueada' : 'Cuenta desbloqueada',
    timer: 1800,
    showConfirmButton: false
  });
});

async function init() {
  user = getSession();
  if (!user) {
    window.location.href = LOGIN_URL;
    return;
  }

  $('nombre-header').textContent = user.name;
  $('nombre-perfil').textContent = user.name;

  api(`/users/${user.id}`)
    .then((profile) => {
      const since = profile.createdAt
        ? new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(new Date(profile.createdAt))
        : '';
      $('datos-perfil').textContent = [profile.email, since && `Cliente desde ${since}`].filter(Boolean).join(' · ');
    })
    .catch(console.error);

  try {
    accounts = await api(`/accounts?userId=${encodeURIComponent(user.id)}`);
  } catch (error) {
    console.error(error);
    listaCuentas.innerHTML = `<li class="rounded-xl border border-error/50 bg-error/10 px-4 py-3 text-sm">${esc(networkMessage(error))}</li>`;
    return;
  }

  selectedId = accounts[0]?.id ?? null;
  render();
  loadMovements();
}

init();