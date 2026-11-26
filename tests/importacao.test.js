/*
 * Testes da importação local de CSV — sem dependências externas.
 * Executar com: node tests/importacao.test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');

function carregarModulos() {
  const dados = {};
  const janela = {
    localStorage: {
      getItem(chave) {
        return Object.prototype.hasOwnProperty.call(dados, chave) ? dados[chave] : null;
      },
      setItem(chave, valor) {
        dados[chave] = String(valor);
      },
      removeItem(chave) {
        delete dados[chave];
      }
    }
  };

  const contexto = vm.createContext({
    window: janela,
    console,
    Date,
    Math,
    Intl,
    JSON,
    String,
    Number,
    Array,
    Object,
    TextDecoder
  });

  ['config', 'ensaios', 'import-storage', 'csv-import'].forEach((nome) => {
    const arquivo = path.join(RAIZ, 'assets', 'js', `${nome}.js`);
    vm.runInContext(fs.readFileSync(arquivo, 'utf8'), contexto, { filename: arquivo });
  });

  return { PHortA: janela.PHortA, dados };
}

const testes = [];

function teste(nome, fn) {
  testes.push({ nome, fn });
}

const { PHortA } = carregarModulos();
const csv = PHortA.importacaoCsv;

/* Objetos criados dentro do VM têm outro protótipo; normaliza para comparação. */
function copia(valor) {
  return JSON.parse(JSON.stringify(valor));
}

const CSV_BASE = [
  'data,horario,experimento,sensor,valor',
  '15/09/2026,22:06,Terra + calcário + úmido,V1.2,609',
  '15/09/2026,22:06,Terra + calcário + úmido,Resistente,686',
  '16/09/2026,14:30,Terra + calcário + úmido,V1.2,615',
  '16/09/2026,14:30,Terra + calcário + úmido,Resistente,710'
].join('\n');

teste('parseValor aceita ponto e vírgula decimal e milhar', () => {
  assert.strictEqual(csv.parseValor('609'), 609);
  assert.strictEqual(csv.parseValor('609,5'), 609.5);
  assert.strictEqual(csv.parseValor('1.234,56'), 1234.56);
  assert.strictEqual(csv.parseValor('1,234.56'), 1234.56);
  assert.strictEqual(csv.parseValor('-12'), -12);
  assert.strictEqual(csv.parseValor('abc'), null);
  assert.strictEqual(csv.parseValor(''), null);
});

teste('parseData valida dias, meses, anos e ISO', () => {
  assert.strictEqual(csv.parseData('15/09/2026').valor, '15/09/2026');
  assert.strictEqual(csv.parseData('5/9').valor, '05/09');
  assert.strictEqual(csv.parseData('5/9').chave, '00000905');
  assert.strictEqual(csv.parseData('2026-09-15').valor, '15/09/2026');
  assert.strictEqual(csv.parseData('31/02/2026'), null);
  assert.strictEqual(csv.parseData('15/13/2026'), null);
  assert.strictEqual(csv.parseData('15/09/1800'), null);
});

teste('parseHorario valida e normaliza', () => {
  assert.strictEqual(csv.parseHorario('22:06').valor, '22:06');
  assert.strictEqual(csv.parseHorario('9:05:03').valor, '09:05:03');
  assert.strictEqual(csv.parseHorario('25:00'), null);
  assert.strictEqual(csv.parseHorario('12:60'), null);
});

teste('detecta vírgula e ponto e vírgula no cabeçalho', () => {
  assert.strictEqual(csv.detectarDelimitador('data,horario,sensor,valor'), ',');
  assert.strictEqual(csv.detectarDelimitador('data;horario;sensor;valor'), ';');
});

teste('separa campos entre aspas e mantém número da linha original', () => {
  const texto = 'data;sensor;valor\r\n"15/09/2026";"Sensor; A";"1.234,56"\r\n16/09/2026;B;700\r\n';
  const registros = csv.separarRegistros(texto, ';');

  assert.strictEqual(registros.length, 3);
  assert.strictEqual(registros[1].campos[1], 'Sensor; A');
  assert.strictEqual(registros[1].campos[2], '1.234,56');
  assert.strictEqual(registros[2].linha, 3);
});

teste('analisa CSV recomendado com quatro registros válidos', () => {
  const resultado = csv.analisar(CSV_BASE, 'medicoes.csv');

  assert.deepStrictEqual(copia(resultado.errosCriticos), []);
  assert.strictEqual(resultado.totalLinhas, 4);
  assert.strictEqual(resultado.validos, 4);
  assert.strictEqual(resultado.invalidos, 0);
  assert.strictEqual(resultado.duplicados, 0);
  assert.deepStrictEqual(copia(resultado.sensores), ['V1.2', 'Resistente']);
  assert.strictEqual(resultado.sugestaoExperimento, 'Terra + calcário + úmido');
  assert.deepStrictEqual(copia(resultado.intervalo), { inicio: '15/09/2026', fim: '16/09/2026' });
});

teste('analisa delimitador ; horário ausente e coluna extra preservada', () => {
  const texto = [
    'data;sensor;valor;observacao',
    '15/09/2026;V1.2;609,5;turno da noite',
    '16/09/2026;Resistente;710;'
  ].join('\n');
  const resultado = csv.analisar(texto, 'planilha.csv');

  assert.strictEqual(resultado.delimitador, ';');
  assert.strictEqual(resultado.validos, 2);
  assert.strictEqual(resultado.registros[0].horario, '');
  assert.strictEqual(resultado.registros[0].valor, 609.5);
  assert.strictEqual(resultado.registros[0].extras.observacao, 'turno da noite');
  assert.ok(resultado.avisos.some((aviso) => aviso.indexOf('observacao') >= 0));
});

teste('aceita aliases de cabeçalho usados por planilhas', () => {
  const resultado = csv.analisar('Data;Hora;Sensor;Valor\n15/09/2026;22:06;V1.2;609', 'alias.csv');

  assert.deepStrictEqual(copia(resultado.errosCriticos), []);
  assert.strictEqual(resultado.validos, 1);
  assert.strictEqual(resultado.registros[0].horario, '22:06');
});

teste('informa linhas vazias, incompletas e valores inválidos com número da linha', () => {
  const texto = [
    'data,horario,experimento,sensor,valor',
    '',
    '15/09/2026,22:06,Terra,V1.2',
    '31/02/2026,22:06,Terra,V1.2,609',
    '16/09/2026,25:00,Terra,V1.2,615',
    '17/09/2026,10:00,Terra,,625',
    '18/09/2026,10:00,Terra,V1.2,dez'
  ].join('\n');
  const resultado = csv.analisar(texto, 'problemas.csv');
  const motivos = resultado.registros.map((registro) => registro.motivos.join(' ')).join(' ');

  assert.strictEqual(resultado.validos, 0);
  assert.strictEqual(resultado.invalidos, 6);
  assert.strictEqual(resultado.registros[0].linha, 2);
  assert.ok(motivos.includes('Linha vazia'));
  assert.ok(motivos.includes('Linha incompleta'));
  assert.ok(motivos.includes('Data que não conseguimos interpretar'));
  assert.ok(motivos.includes('Horário que não conseguimos interpretar'));
  assert.ok(motivos.includes('Sensor não informado'));
  assert.ok(motivos.includes('Leitura que não conseguimos interpretar'));
  assert.ok(resultado.errosCriticos.some((erro) => erro.includes('Nenhum registro válido')));
});

teste('bloqueia arquivo vazio e pede ajuda quando falta a coluna de leitura', () => {
  assert.ok(csv.analisar('', 'vazio.csv').errosCriticos.some((erro) => erro.includes('vazio')));

  const resultado = csv.analisar('data,sensor\n15/09/2026,V1.2', 'errado.csv');

  assert.strictEqual(resultado.precisaMapeamento, true);
  assert.ok(resultado.errosCriticos.some((erro) =>
    erro.includes('Não conseguimos identificar a coluna que contém as leituras do sensor')));
  assert.strictEqual(resultado.inspecao.colunas.length, 2);
});

teste('identifica duplicidades dentro do arquivo', () => {
  const texto = [
    'data,horario,sensor,valor',
    '15/09/2026,22:06,V1.2,609',
    '15/09/2026,22:06,V1.2,609'
  ].join('\n');
  const resultado = csv.analisar(texto, 'duplicados.csv');

  assert.strictEqual(resultado.validos, 1);
  assert.strictEqual(resultado.duplicados, 1);
  assert.ok(resultado.registros[1].motivos[0].includes('linha 2'));
});

teste('verifica duplicidade e conflito contra ensaio existente', () => {
  const texto = [
    'data,horario,sensor,valor',
    '15/09,22:06,V1.2,609',
    '15/09,22:06,V1.2,700'
  ].join('\n');
  const resultado = csv.analisar(texto, 'destino.csv');
  const existente = PHortA.ensaios[0];
  const duplicados = csv.analisarDuplicidadesExistentes(resultado, existente);

  assert.strictEqual(duplicados, 1);
  assert.strictEqual(resultado.registros[0].duplicidadeExistente, true);
  assert.strictEqual(resultado.registros[1].conflitoExistente, true);
  assert.strictEqual(resultado.registros[1].estado, 'valido');

  csv.analisarDuplicidadesExistentes(resultado, null);
  assert.strictEqual(resultado.registros[0].duplicidadeExistente, false);
  assert.strictEqual(resultado.registros[1].conflitoExistente, false);
});

teste('cria novo ensaio agrupando leituras por data e horário', () => {
  const resultado = csv.analisar(CSV_BASE, 'medicoes.csv');
  const ensaio = csv.paraEnsaio(resultado, { nome: 'Novo ensaio' });

  assert.ok(ensaio.id.startsWith('importado-'));
  assert.strictEqual(ensaio.medicoes.length, 2);
  assert.deepStrictEqual(Object.keys(ensaio.medicoes[0].valores).sort(), ['resistente', 'v1-2']);
  assert.strictEqual(ensaio.periodo.inicio, '15/09/2026');
  assert.strictEqual(ensaio.periodo.fim, '16/09/2026');
  assert.deepStrictEqual(copia(ensaio.interpretacao), { menor: 'não definido', maior: 'não definido' });
  assert.strictEqual(ensaio.medicoes[0].detalhes[0].arquivo, 'medicoes.csv');
  assert.strictEqual(ensaio.arquivos[0], 'medicoes.csv');
});

teste('respeita direção de leitura informada para novo ensaio', () => {
  const resultado = csv.analisar(CSV_BASE, 'medicoes.csv');
  const ensaio = csv.paraEnsaio(resultado, { nome: 'Ensaio A', interpretacao: 'menor-umido' });

  assert.deepStrictEqual(copia(ensaio.interpretacao), { menor: 'mais úmido', maior: 'mais seco' });
});

teste('mescla com ensaio existente sem apagar medições anteriores', () => {
  const existente = PHortA.ensaios[0];
  const texto = [
    'data,horario,sensor,valor',
    '30/09,08:00,V1.2,1050',
    '30/09,08:00,Resistente,1100'
  ].join('\n');
  const resultado = csv.analisar(texto, 'novas.csv');
  csv.analisarDuplicidadesExistentes(resultado, existente);
  const ensaio = csv.paraEnsaio(resultado, { nome: existente.nome, existente });

  assert.strictEqual(ensaio.id, existente.id);
  assert.strictEqual(ensaio.medicoes.length, existente.medicoes.length + 1);
  assert.strictEqual(ensaio.medicoes[0].valores['v1-2'], 609);
  assert.strictEqual(ensaio.medicoes[ensaio.medicoes.length - 1].valores['v1-2'], 1050);
  assert.deepStrictEqual(copia(ensaio.interpretacao), copia(existente.interpretacao));
  assert.strictEqual(ensaio.arquivos.length, 1);
});

teste('armazena e recupera ensaios importados no navegador', () => {
  const modulo = carregarModulos();
  const ensaio = { id: 'teste-1', nome: 'Teste', medicoes: [] };

  assert.strictEqual(modulo.PHortA.importStorage.disponivel(), true);
  assert.strictEqual(modulo.PHortA.importStorage.adicionar(ensaio), true);
  assert.strictEqual(modulo.PHortA.importStorage.carregar().length, 1);
  assert.strictEqual(modulo.PHortA.importStorage.adicionar({ id: 'teste-1', nome: 'Novo', medicoes: [] }), true);
  assert.strictEqual(modulo.PHortA.importStorage.carregar()[0].nome, 'Novo');
  assert.strictEqual(modulo.PHortA.importStorage.salvarAtivo('teste-1'), true);
  assert.strictEqual(modulo.PHortA.importStorage.carregarAtivo(), 'teste-1');
  assert.strictEqual(modulo.PHortA.importStorage.limparAtivo(), true);
  assert.strictEqual(modulo.PHortA.importStorage.carregarAtivo(), null);
  assert.strictEqual(modulo.PHortA.importStorage.remover('teste-1'), true);
  assert.strictEqual(modulo.PHortA.importStorage.carregar().length, 0);
});

teste('decodifica UTF-8 com BOM e Windows-1252', () => {
  const utf8 = new TextEncoder().encode('\uFEFFdata;sensor;valor\n15/09;V1.2;609');
  const latim = new Uint8Array(Buffer.from('data;sensor;valor\nTerra + úmido / água', 'latin1'));

  if (typeof TextEncoder !== 'undefined') {
    assert.strictEqual(csv.decodificar(utf8).codificacao, 'UTF-8 com BOM');
  }

  const decodificado = csv.decodificar(latim);

  assert.strictEqual(decodificado.codificacao, 'Windows-1252');
  assert.ok(decodificado.texto.includes('úmido / água'));
});

teste('entende data e horário juntos na mesma coluna', () => {
  const texto = 'Data e hora;Dispositivo;Leitura\n15/09/2026 22:06;V1.2;609\n16/09/2026 14:30;Resistente;710';
  const resultado = csv.analisar(texto, 'combinado.csv');

  assert.strictEqual(resultado.validos, 2);
  assert.strictEqual(resultado.registros[0].data, '15/09/2026');
  assert.strictEqual(resultado.registros[0].horario, '22:06');
  assert.strictEqual(resultado.registros[0].sensor, 'V1.2');
  assert.strictEqual(resultado.registros[0].valor, 609);
});

teste('organiza colunas em outra ordem e sem cabeçalho', () => {
  const semCabecalho = csv.analisar('15/09/2026;22:06;V1.2;609', 'sem-cabecalho.csv');
  const ordemDiferente = csv.analisar('medida,identificacao,date\n609,V1.2,2026-09-15T22:06:00', 'ordem.csv');

  assert.strictEqual(semCabecalho.validos, 1);
  assert.strictEqual(semCabecalho.colunas.sensor, 2);
  assert.strictEqual(semCabecalho.colunas.valor, 3);

  assert.strictEqual(ordemDiferente.validos, 1);
  assert.strictEqual(ordemDiferente.registros[0].horario, '22:06:00');
  assert.strictEqual(ordemDiferente.registros[0].sensor, 'V1.2');
});

teste('lê tabulação e número de série de data do Excel', () => {
  const tabulado = csv.analisar('data\tsensor\tvalor\n15/09/2026\tV1.2\t609', 'tab.csv');
  const excel = csv.analisar('data;sensor;valor\n46280;V1.2;609', 'excel.csv');

  assert.strictEqual(tabulado.delimitador, '\t');
  assert.strictEqual(tabulado.validos, 1);
  assert.strictEqual(excel.validos, 1);
  assert.ok(/^\d{2}\/\d{2}\/2026$/.test(excel.registros[0].data));
});

teste('inspeciona colunas com exemplos para a associação manual', () => {
  const inspecao = csv.inspecionar('a;b;c\nV1.2;609;15/09/2026');
  const primeira = inspecao.colunas[0];

  assert.strictEqual(inspecao.temCabecalho, true);
  assert.strictEqual(inspecao.colunas.length, 3);
  assert.strictEqual(primeira.nome, 'a');
  assert.deepStrictEqual(copia(primeira.exemplos), ['V1.2']);
});

teste('aplica a associação manual e respeita arquivo sem cabeçalho', () => {
  const manual = csv.analisar('a;b;c\nV1.2;609;15/09/2026', 'manual.csv', {
    mapeamento: { sensor: 0, valor: 1, data: 2 }
  });
  const semCabecalho = csv.analisar('15/09/2026;V1.2;609', 'sem.csv', {
    semCabecalho: true,
    mapeamento: { data: 0, sensor: 1, valor: 2 }
  });

  assert.strictEqual(manual.validos, 1);
  assert.strictEqual(manual.registros[0].sensor, 'V1.2');
  assert.strictEqual(semCabecalho.totalLinhas, 1);
  assert.strictEqual(semCabecalho.validos, 1);
});

let falhas = 0;

testes.forEach(({ nome, fn }) => {
  try {
    fn();
    console.log(`ok - ${nome}`);
  } catch (erro) {
    falhas += 1;
    console.error(`FALHA - ${nome}\n  ${erro.message}`);
  }
});

console.log(`\n${testes.length - falhas}/${testes.length} testes passaram.`);
process.exitCode = falhas === 0 ? 0 : 1;
