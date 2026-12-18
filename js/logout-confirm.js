import { logout } from './session.js';

const theme = {
  background: '#2B3550',
  color: '#FFFFFF'
};

document.querySelectorAll('.js-logout').forEach((link) => {
  link.addEventListener('click', async (event) => {
    event.preventDefault();

    const { isConfirmed } = await Swal.fire({
      ...theme,
      title: '¿Seguro que quieres cerrar sesión?',
      text: 'Si la cierras tendrás que volver a ingresar para ver tu cuenta.',
      icon: 'warning',
      showCancelButton: true,
      reverseButtons: true,
      confirmButtonColor: '#CD1900',
      cancelButtonColor: '#667A99',
      confirmButtonText: 'Sí, cerrar sesión',
      cancelButtonText: 'Cancelar'
    });

    if (!isConfirmed) return;

    await Swal.fire({
      ...theme,
      title: 'Sesión cerrada',
      text: '¡Hasta pronto :)!',
      icon: 'success',
      timer: 1500,
      showConfirmButton: false
    });

    logout();
  });
});