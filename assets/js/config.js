/*
 * Configurações centrais do painel.
 * A calibração quantitativa ainda não foi concluída: classificações ficam vazias.
 */
(function (PHortA) {
  'use strict';

  PHortA.config = {
    ensaioAtivoId: 'terra-calcario-umido',

    classificacao: {
      /*
       * Reservado para futura calibração. Exemplo de faixa:
       * { desde: 0, ate: 650, rotulo: 'Úmido', classe: 'status-ideal' }
       * Enquanto estiver vazio, a interpretação exibida é 'Não calibrado'.
       */
      faixas: []
    },

    relogio: {
      intervaloMs: 1000
    },

    /* Limites usados pela importação local para proteger a renderização. */
    importacao: {
      limiteBytes: 5 * 1024 * 1024,
      limitePreview: 100
    }
  };
})(window.PHortA = window.PHortA || {});
