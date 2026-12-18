const montoInput = document.getElementById('monto');
const form = document.getElementById("form-retiro");
const formSection = document.getElementById("retiro-form");
const codeSection = document.getElementById("codigo-retiro");
const codeDisplay = document.getElementById("numero-codigo");
const timeDisplay = document.getElementById("tiempo-restante");
const expiredMessage = document.getElementById("codigo-expirado");
const CODE_DURATION_MS = 10 * 60 * 1000;

montoInput.addEventListener('input', function (e) {
    // 1. Elimina todo lo que no sea un dígito
    let valorLimpio = e.target.value.replace(/\D/g, '');

    // 2. Si está vacío, deja el campo en blanco
    if (!valorLimpio) {
        e.target.value = '';
        return;
    }

    // 3. Formatea con puntos de miles (es-CO usa puntos para miles)
    e.target.value = new Intl.NumberFormat('es-CO').format(valorLimpio);
});

if (!form || !formSection || !codeSection || !codeDisplay || !timeDisplay || !expiredMessage) {
    throw new Error("No se encontraron los elementos necesarios para confirmar el retiro.");
}

function generateCode() {
    const range = 1_000_000;
    const limit = Math.floor(0x1_0000_0000 / range) * range;
    const randomValue = new Uint32Array(1);

    do {
        crypto.getRandomValues(randomValue);
    } while (randomValue[0] >= limit);

    return String(randomValue[0] % range).padStart(6, "0");
}

function formatTime(milliseconds) {
    const totalSeconds = Math.ceil(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

form.addEventListener("submit", (event) => {
    event.preventDefault();

    const expiresAt = Date.now() + CODE_DURATION_MS;
    codeDisplay.textContent = generateCode();
    expiredMessage.classList.add("hidden");
    formSection.classList.add("hidden");
    codeSection.classList.remove("hidden");

    const updateTime = () => {
        const remaining = expiresAt - Date.now();
        if (remaining <= 0) {
            window.clearInterval(timer);
            codeDisplay.textContent = "";
            timeDisplay.textContent = "";
            codeSection.classList.add("hidden");
            formSection.classList.remove("hidden");
            expiredMessage.classList.remove("hidden");
            return;
        }

        timeDisplay.textContent = formatTime(remaining);
    };

    updateTime();
    const timer = window.setInterval(updateTime, 1000);
});