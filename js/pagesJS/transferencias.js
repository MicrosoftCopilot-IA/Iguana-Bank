import { getSession } from './session.js';

const API_URL = 'http://localhost:3000';
const LOGIN_URL = '../pages/login.html';

const theme = { background: '#2B3550', color: '#FFFFFF' };
const TYPE_LABELS = { ahorros: 'Cuenta de Ahorros', corriente: 'Cuenta Corriente' };

const form = document.getElementById('form-transferencia');
const selectOrigen = document.getElementById('cuenta-origen');
const saldoOrigen = document.getElementById('saldo-origen');
const inputDestino = document.getElementById('cuenta-destino');
const btnBuscar = document.getElementById('btn-buscar');
const resultadoDestino = document.getElementById('resultado-destino');
const inputMonto = document.getElementById('monto');
const inputConcepto = document.getElementById('concepto');
const errorBox = document.getElementById('form-transferencia-error');
const submitBtn = form.querySelector('button[type="submit"]');
const comprobante = document.getElementById('comprobante');
const comprobanteDatos = document.getElementById('comprobante-datos');
const btnImprimir = document.getElementById('btn-imprimir');
const btnNueva = document.getElementById('btn-nueva');

let user = null;
let accounts = [];   
let destination = null; 

const esc = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const money = (value) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(value));

const last4 = (number) => String(number).slice(-4);
const digitsOnly = (text) => String(text).replace(/\D/g, '');

function maskName(fullName) {
  const [first, ...rest] = String(fullName).trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

function parseAmount(raw) {
  const clean = String(raw).replace(/[\s.$]/g, '');
  if (!/^\d+$/.test(clean)) return NaN;
  const value = Number(clean);
  return Number.isSafeInteger(value) ? value : NaN;
}

async function api(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined
  });
  if (!response.ok) throw new Error(`El servidor respondió con el error ${response.status}.`);
  return response.json();
}

const patchBalance = (id, balance) =>
  api(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify({ balance }) });

const networkMessage = (error) =>
  error instanceof TypeError
    ? 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.'
    : error.message;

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

function setDestinationMessage(message, ok) {
  resultadoDestino.textContent = message;
  resultadoDestino.className =
    'rounded-xl border px-4 py-3 text-sm ' +
    (ok ? 'border-success/40 bg-success/10' : 'border-error/50 bg-error/10');
}

function hideDestinationMessage() {
  resultadoDestino.className = 'hidden rounded-xl border px-4 py-3 text-sm';
  resultadoDestino.textContent = '';
}

function fillAccounts(selectedId) {
  selectOrigen.innerHTML = accounts
    .map(
      (a) =>
        `<option value="${esc(a.id)}">${esc(TYPE_LABELS[a.type] ?? 'Cuenta')} •••• ${esc(last4(a.number))} — ${esc(money(a.balance))}</option>`
    )
    .join('');
  if (selectedId !== undefined) selectOrigen.value = String(selectedId);
}

function selectedAccount() {
  return accounts.find((a) => String(a.id) === selectOrigen.value);
}

function updateBalanceHint() {
  const account = selectedAccount();
  saldoOrigen.textContent = account ? `Saldo disponible: ${money(account.balance)}` : '';
}

function disableForm(message) {
  selectOrigen.innerHTML = `<option>${esc(message)}</option>`;
  form.querySelectorAll('input, select, button').forEach((el) => (el.disabled = true));
}

async function lookupDestination() {
  clearError();
  const number = digitsOnly(inputDestino.value);
  if (!number) {
    setDestinationMessage('Escribe el número de la cuenta destino.', false);
    return null;
  }

  btnBuscar.disabled = true;
  try {
    const [account] = await api(`/accounts?number=${number}`);
    if (!account) {
      setDestinationMessage('No encontramos una cuenta con ese número.', false);
      return null;
    }
    if (account.status !== 'active') {
      setDestinationMessage('Esa cuenta está bloqueada y no puede recibir transferencias.', false);
      return null;
    }

    let name = 'Titular de la cuenta';
    try {
      const owner = await api(`/users/${account.userId}`);
      name = maskName(owner.name);
    } catch (error) {
      console.error(error);
    }

    destination = { account, name };
    setDestinationMessage(
      `${TYPE_LABELS[account.type] ?? 'Cuenta'} •••• ${last4(account.number)} · ${name}`,
      true
    );
    return destination;
  } catch (error) {
    console.error(error);
    setDestinationMessage(networkMessage(error), false);
    return null;
  } finally {
    btnBuscar.disabled = false;
  }
}

async function executeTransfer({ from, to, toName, amount, concept }) {
  const [freshFrom, freshTo] = await Promise.all([
    api(`/accounts/${from.id}`),
    api(`/accounts/${to.id}`)
  ]);
  if (freshFrom.status !== 'active') throw new Error('Tu cuenta de origen está bloqueada.');
  if (freshTo.status !== 'active') throw new Error('La cuenta destino está bloqueada.');

  const fromBalance = Number(freshFrom.balance);
  const toBalance = Number(freshTo.balance);
  if (amount > fromBalance) throw new Error('Saldo insuficiente para esta transferencia.');

  const newFrom = fromBalance - amount;
  const newTo = toBalance + amount;
  const reference = `TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const base = { reference, amount, concept, createdAt };

  let debited = false;
  let credited = false;
  try {
    await patchBalance(from.id, newFrom);
    debited = true;
    await patchBalance(to.id, newTo);
    credited = true;

    await api('/transactions', {
      method: 'POST',
      body: JSON.stringify({
        ...base,
        type: 'transfer_out',
        accountId: from.id,
        userId: from.userId,
        counterpartAccountId: to.id,
        counterpartNumber: to.number,
        counterpartName: toName,
        balanceAfter: newFrom
      })
    });
    await api('/transactions', {
      method: 'POST',
      body: JSON.stringify({
        ...base,
        type: 'transfer_in',
        accountId: to.id,
        userId: to.userId,
        counterpartAccountId: from.id,
        counterpartNumber: from.number,
        counterpartName: maskName(user.name),
        balanceAfter: newTo
      })
    });
  } catch (error) {
    console.error(error);
    // Intenta devolver los saldos a como estaban
    if (credited) await patchBalance(to.id, toBalance).catch(() => {});
    if (debited) await patchBalance(from.id, fromBalance).catch(() => {});
    throw new Error('No pudimos completar la transferencia. Revisa tu saldo e inténtalo de nuevo.');
  }

  return { ...base, from, to, toName, balanceAfter: newFrom };
}

function detailRows(rows) {
  return `<dl class="space-y-2 text-left text-sm">${rows
    .map(
      ([label, value, highlight]) => `
      <div class="flex justify-between gap-4 border-b border-white/10 pb-2">
        <dt class="text-white/60">${esc(label)}</dt>
        <dd class="text-right font-semibold ${highlight ? 'text-accent' : ''}">${esc(value)}</dd>
      </div>`
    )
    .join('')}</dl>`;
}

function summaryHTML({ from, dest, amount, concept }) {
  return detailRows([
    ['Desde', `${TYPE_LABELS[from.type] ?? 'Cuenta'} •••• ${last4(from.number)}`],
    ['Para', dest.name],
    ['Cuenta destino', `•••• ${last4(dest.account.number)}`],
    ['Concepto', concept || '—'],
    ['Monto', money(amount), true]
  ]);
}

function receiptRows(r) {
  const date = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(r.createdAt));
  return [
    ['Referencia', r.reference],
    ['Fecha', date],
    ['Estado', 'Exitosa'],
    ['Cuenta origen', `${TYPE_LABELS[r.from.type] ?? 'Cuenta'} •••• ${last4(r.from.number)}`],
    ['Para', r.toName],
    ['Cuenta destino', `•••• ${last4(r.to.number)}`],
    ['Concepto', r.concept || '—'],
    ['Monto enviado', money(r.amount), true],
    ['Saldo disponible', money(r.balanceAfter)]
  ];
}

function showReceipt(receipt) {
  comprobanteDatos.innerHTML = receiptRows(receipt)
    .map(
      ([label, value, highlight]) => `
      <div class="flex justify-between gap-4 border-b border-white/10 pb-3">
        <dt class="text-muted">${esc(label)}</dt>
        <dd class="text-right font-semibold ${highlight ? 'text-accent' : ''}">${esc(value)}</dd>
      </div>`
    )
    .join('');
  form.classList.add('hidden');
  comprobante.classList.remove('hidden');
  comprobante.focus();
  comprobante.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

selectOrigen.addEventListener('change', updateBalanceHint);

inputDestino.addEventListener('input', () => {
  destination = null;
  hideDestinationMessage();
});

btnBuscar.addEventListener('click', lookupDestination);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();

  const from = selectedAccount();
  if (!from) return showError('Elige la cuenta de origen.', 'cuenta-origen');

  const amount = parseAmount(inputMonto.value);
  if (Number.isNaN(amount)) return showError('Ingresa un monto numérico, solo números enteros.', 'monto');
  if (amount <= 0) return showError('El monto debe ser mayor a 0.', 'monto');
  if (amount > Number(from.balance)) {
    return showError(`Saldo insuficiente. Tu saldo disponible es ${money(from.balance)}.`, 'monto');
  }

  submitBtn.disabled = true;
  try {
    const dest = destination ?? (await lookupDestination());
    if (!dest) return showError('Busca una cuenta destino válida.', 'cuenta-destino');
    if (String(dest.account.id) === String(from.id)) {
      return showError('La cuenta destino no puede ser la misma de origen.', 'cuenta-destino');
    }

    const concept = inputConcepto.value.trim();

    const result = await Swal.fire({
      ...theme,
      title: 'Confirma tu transferencia',
      icon: 'question',
      html: summaryHTML({ from, dest, amount, concept }),
      showCancelButton: true,
      reverseButtons: true,
      confirmButtonText: 'Sí, transferir',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#00B37A',
      cancelButtonColor: '#667A99',
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      preConfirm: async () => {
        try {
          return await executeTransfer({ from, to: dest.account, toName: dest.name, amount, concept });
        } catch (error) {
          console.error(error);
          Swal.showValidationMessage(networkMessage(error));
        }
      }
    });

    if (!result.isConfirmed) return;
    const receipt = result.value;

    from.balance = receipt.balanceAfter;
    fillAccounts(from.id);
    updateBalanceHint();
    inputDestino.value = '';
    inputMonto.value = '';
    inputConcepto.value = '';
    destination = null;
    hideDestinationMessage();

    showReceipt(receipt);
  } finally {
    submitBtn.disabled = false;
  }
});

btnImprimir.addEventListener('click', () => window.print());

btnNueva.addEventListener('click', () => {
  comprobante.classList.add('hidden');
  form.classList.remove('hidden');
  inputDestino.focus();
});

async function init() {
  user = getSession();
  if (!user) {
    window.location.href = LOGIN_URL;
    return;
  }

  try {
    const all = await api(`/accounts?userId=${encodeURIComponent(user.id)}`);
    accounts = all.filter((a) => a.status === 'active');
  } catch (error) {
    console.error(error);
    disableForm('No pudimos cargar tus cuentas');
    showError(networkMessage(error));
    return;
  }

  if (!accounts.length) {
    disableForm('No tienes cuentas activas');
    showError('Necesitas al menos una cuenta activa para hacer transferencias.');
    return;
  }

  fillAccounts();
  updateBalanceHint();
}

init();