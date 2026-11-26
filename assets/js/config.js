/*
 * Configurações centrais do painel.
 * Os limites de umidade ficam aqui para facilitar futuras calibrações.
 */
(function (PHortA) {
  'use strict';

  PHortA.config = {
    limitesUmidade: {
      secoAte: 35,   // até 35%: solo seco
      idealAte: 70   // de 36% a 70%: solo ideal; acima disso: encharcado
    },

    sensores: [
      { id: 'sensor-01', nome: 'Sensor 01', umidadeInicial: 48, minutosAtras: 2 },
      { id: 'sensor-02', nome: 'Sensor 02', umidadeInicial: 61, minutosAtras: 4 },
      { id: 'sensor-03', nome: 'Sensor 03', umidadeInicial: 74, minutosAtras: 6 },
      { id: 'sensor-04', nome: 'Sensor 04', umidadeInicial: 29, minutosAtras: 9 }
    ],

    historico: {
      pontos: 13,
      intervaloMinutos: 30,
      valoresSimulados: [46, 44, 48, 51, 49, 53, 56, 54, 58, 61, 59, 56, 53]
    },

    relogio: {
      intervaloMs: 1000
    }
  };
})(window.PHortA = window.PHortA || {});
