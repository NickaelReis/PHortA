/*
 * Relógio e data compartilhados pelo painel e pela página de experimentos.
 * Uma única implementação garante que as duas páginas mostrem a mesma hora
 * local do navegador e usem o mesmo intervalo de atualização.
 */
(function (PHortA) {
  'use strict';

  function formatarDataExtensa(data) {
    return data.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function formatarHora(data, comSegundos) {
    var opcoes = { hour: '2-digit', minute: '2-digit' };

    if (comSegundos) {
      opcoes.second = '2-digit';
    }

    return data.toLocaleTimeString('pt-BR', opcoes);
  }

  function atualizar() {
    var agora = new Date();
    var data = document.getElementById('data-atual');
    var hora = document.getElementById('hora-atual');

    if (data) {
      data.textContent = formatarDataExtensa(agora);
    }

    if (hora) {
      hora.textContent = formatarHora(agora, true);
    }
  }

  function iniciar() {
    atualizar();

    var intervalo = (PHortA.config && PHortA.config.relogio &&
      PHortA.config.relogio.intervaloMs) || 1000;

    window.setInterval(atualizar, intervalo);
  }

  PHortA.relogio = {
    formatarDataExtensa: formatarDataExtensa,
    formatarHora: formatarHora,
    atualizar: atualizar,
    iniciar: iniciar
  };
})(window.PHortA = window.PHortA || {});
