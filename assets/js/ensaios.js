/*
 * Ensaios experimentais do PHortA.
 * Novos ensaios podem ser adicionados como novos objetos nesta lista;
 * o ensaio exibido é escolhido por config.ensaioAtivoId.
 *
 * Valores são leituras brutas dos sensores, sem conversão para porcentagem.
 */
(function (PHortA) {
  'use strict';

  PHortA.ensaios = [
    {
      id: 'terra-calcario-umido',
      nome: 'Terra + calcário + úmido',
      periodo: {
        inicio: '15/09',
        fim: '29/09'
      },
      interpretacao: {
        menor: 'mais úmido',
        maior: 'mais seco'
      },
      sensores: [
        { id: 'v1-2', nome: 'V1.2', nomeCompleto: 'Sensor V1.2', estilo: 'v1', forma: 'circulo' },
        { id: 'resistente', nome: 'Resistente', nomeCompleto: 'Sensor Resistente', estilo: 'resistente', forma: 'quadrado' }
      ],
      comparacao: {
        /* Ordem usada na diferença: |segundo − primeiro|. */
        sensores: ['v1-2', 'resistente']
      },
      medicoes: [
        { data: '15/09', horario: '22:06', valores: { 'v1-2': 609, resistente: 686 } },
        { data: '16/09', horario: '14:30', valores: { 'v1-2': 615, resistente: 710 } },
        { data: '17/09', horario: '10:22', valores: { 'v1-2': 625, resistente: 738 } },
        { data: '22/09', horario: '14:44', valores: { 'v1-2': 684, resistente: 846 } },
        { data: '24/09', horario: '10:46', valores: { 'v1-2': 693, resistente: 892 } },
        { data: '28/09', horario: '14:05', valores: { 'v1-2': 715, resistente: 995 } },
        { data: '29/09', horario: '09:36', valores: { 'v1-2': 1023, resistente: 1010 } }
      ]
    }
  ];
})(window.PHortA = window.PHortA || {});
