/*
 * Testes de integração das duas páginas do PHortA, com DOM simulado.
 * Executar com: node tests/integracao.test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const HTML_PAINEL = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const HTML_EXPERIMENTOS = fs.readFileSync(path.join(RAIZ, 'experimentos.html'), 'utf8');
function scriptsDe(html) {
  return Array.from(
    html.matchAll(/<script src="assets\/js\/([^"]+)\.js" defer><\/script>/g),
    (item) => item[1]
  );
}

function linksDoMenu(html) {
  const bloco = /<nav class="navegacao-secoes"[^>]*>([\s\S]*?)<\/nav>/.exec(html);
  return bloco
    ? Array.from(bloco[1].matchAll(/href="(#[^"]+)"/g), (item) => item[1])
    : [];
}

function criarAmbiente(estado, pagina, hash) {
  const html = pagina === 'experimentos' ? HTML_EXPERIMENTOS : HTML_PAINEL;
  const IDS = Array.from(new Set(Array.from(html.matchAll(/id="([^"]+)"/g), (item) => item[1])));
  const elementos = {};
  const ouvintesJanela = {};
  const scrolls = [];
  const confirmacoes = [];
  const estadoLocal = estado || {};
  let foco = null;
  let respostaConfirmacao = true;

  function garantir(id) {
    if (!elementos[id]) {
      const el = {
        id,
        attrs: {},
        listeners: {},
        filhos: [],
        className: '',
        hidden: id.startsWith('importacao-') ||
          id.endsWith('-acessibilidade') || id === 'experimentos-vazio' ||
          id === 'experimentos-feedback',
        disabled: false,
        checked: false,
        value: '',
        files: [],
        textContent: '',
        clientWidth: 900,
        clientHeight: 260,
        offsetHeight: 260,
        style: {
          props: {},
          setProperty(chave, valor) { this.props[chave] = String(valor); },
          getPropertyValue(chave) { return this.props[chave] || ''; }
        },
        classList: {
          contains(classe) {
            return String(el.className).split(/\s+/).indexOf(classe) >= 0;
          }
        },
        setAttribute(chave, valor) { el.attrs[chave] = String(valor); },
        getAttribute(chave) {
          return Object.prototype.hasOwnProperty.call(el.attrs, chave) ? el.attrs[chave] : null;
        },
        addEventListener(tipo, fn) {
          (el.listeners[tipo] = el.listeners[tipo] || []).push(fn);
        },
        dispatch(tipo, evento) {
          (el.listeners[tipo] || []).forEach((fn) => fn(evento || {}));
        },
        appendChild(filho) { el.filhos.push(filho); return filho; },
        contains() { return false; },
        focus() { foco = id; },
        getBoundingClientRect() { return { top: 1000, bottom: 1260 }; }
      };

      Object.defineProperty(el, 'childNodes', {
        get() { return el.filhos; }
      });

      Object.defineProperty(el, 'innerHTML', {
        get() { return el.filhos.map((filho) => filho.outerHTML || '').join(''); },
        set(valor) { if (valor === '') { el.filhos = []; } }
      });

      elementos[id] = el;
    }

    return elementos[id];
  }

  IDS.forEach(garantir);

  ['sensores', 'historico', 'comparacao', 'medicoes', 'importacao'].forEach((id) => {
    if (IDS.indexOf(id) >= 0) {
      garantir(id).className = 'secao';
    }
  });

  const links = linksDoMenu(html).map((hash) => ({
    hash,
    listeners: {},
    addEventListener(tipo, fn) { (this.listeners[tipo] = this.listeners[tipo] || []).push(fn); },
    dispatch(tipo, evento) { (this.listeners[tipo] || []).forEach((fn) => fn(evento || {})); }
  }));

  const documento = {
    readyState: 'complete',
    documentElement: garantir('html'),
    body: {
      attrs: { 'data-pagina': pagina === 'experimentos' ? 'experimentos' : 'painel' },
      getAttribute(chave) {
        return Object.prototype.hasOwnProperty.call(this.attrs, chave) ? this.attrs[chave] : null;
      }
    },
    getElementById(id) { return elementos[id] || null; },
    createElement(tag) {
      const el = garantir(`novo-${tag}-${Math.random()}`);
      el.tag = tag;
      el.outerHTML = '';
      return el;
    },
    createTextNode(texto) { return { texto, outerHTML: '' }; },
    querySelector() { return garantir('meta'); },
    querySelectorAll(seletor) {
      return seletor.indexOf('navegacao-secoes') >= 0 ? links : [];
    },
    addEventListener() {}
  };

  documento.documentElement.scrollHeight = 5000;
  documento.documentElement.style.scrollBehavior = '';

  function FileReader() {
    this.readAsArrayBuffer = function (arquivo) {
      this.result = arquivo.conteudo;
      this.onload();
    };
    this.readAsText = function (arquivo) {
      this.result = Buffer.from(arquivo.conteudo).toString('utf8');
      this.onload();
    };
  }

  const janela = {
    document: documento,
    innerHeight: 800,
    pageYOffset: 0,
    location: { hash: hash || '', href: '' },
    localStorage: {
      getItem(chave) {
        return Object.prototype.hasOwnProperty.call(estadoLocal, chave) ? estadoLocal[chave] : null;
      },
      setItem(chave, valor) { estadoLocal[chave] = String(valor); },
      removeItem(chave) { delete estadoLocal[chave]; }
    },
    matchMedia() { return { matches: false }; },
    confirm(texto) { confirmacoes.push(texto); return respostaConfirmacao; },
    getComputedStyle() { return { scrollMarginTop: '16px' }; },
    scrollTo(opcoes) { scrolls.push(opcoes); },
    history: { pushState() {}, replaceState() {} },
    setInterval() {},
    addEventListener(tipo, fn) { (ouvintesJanela[tipo] = ouvintesJanela[tipo] || []).push(fn); },
    requestAnimationFrame(fn) { fn(); },
    FileReader
  };

  janela.window = janela;

  const contexto = vm.createContext({
    window: janela,
    document: documento,
    console,
    Date,
    Math,
    Intl,
    JSON,
    String,
    Number,
    Array,
    Object,
    TextDecoder,
    TextEncoder,
    FileReader
  });

  scriptsDe(html).forEach((nome) => {
    const arquivo = path.join(RAIZ, 'assets', 'js', `${nome}.js`);
    vm.runInContext(fs.readFileSync(arquivo, 'utf8'), contexto, { filename: arquivo });
  });

  return {
    PHortA: janela.PHortA,
    el: (id) => elementos[id] || null,
    ids: IDS,
    links,
    scrolls,
    confirmacoes,
    definirConfirmacao(valor) { respostaConfirmacao = valor; },
    estadoLocal,
    foco: () => foco,
    destino: () => janela.location.href
  };
}

const CSV = [
  'data,horario,experimento,sensor,valor',
  '10/10/2026,08:15,Ensaio importado,Sensor A,100',
  '10/10/2026,08:15,Ensaio importado,Sensor B,120',
  '11/10/2026,09:20,Ensaio importado,Sensor A,110',
  '11/10/2026,09:20,Ensaio importado,Sensor B,130'
].join('\n');

function selecionarArquivo(ambiente, texto, nome) {
  const campo = ambiente.el('arquivo-csv');

  campo.files = [{
    name: nome || 'medicoes.csv',
    size: Buffer.byteLength(texto),
    type: 'text/csv',
    conteudo: new TextEncoder().encode(texto).buffer
  }];
  campo.dispatch('change', { target: campo });
}

const verificacoes = [];

function textoDe(elemento) {
  if (!elemento) {
    return '';
  }

  return [elemento.textContent || '']
    .concat((elemento.filhos || []).map(textoDe))
    .join(' ');
}

function botaoPorRotulo(ambiente, id, rotulo) {
  const encontrados = [];

  function visitar(elemento) {
    if (!elemento) {
      return;
    }

    const descricao = String(
      (elemento.attrs && elemento.attrs['aria-label']) || elemento.textContent || ''
    );

    if (elemento.tag === 'button' && descricao.indexOf(rotulo) >= 0) {
      encontrados.push(elemento);
    }

    (elemento.filhos || []).forEach(visitar);
  }

  visitar(ambiente.el(id));
  return encontrados;
}

function importarPadrao(ambiente) {
  selecionarArquivo(ambiente, CSV);
  ambiente.el('importacao-confirmar').checked = true;
  ambiente.el('importacao-confirmar').dispatch('change');
  ambiente.el('importacao-executar').dispatch('click');
}

function verificar(nome, fn) {
  verificacoes.push({ nome, fn });
}

verificar('painel inicial mantém 2 cards, 14 medições e 7 comparações', () => {
  const ambiente = criarAmbiente();
  assert.strictEqual(ambiente.el('grade-sensores').filhos.length, 2);
  assert.strictEqual(ambiente.el('corpo-tabela').filhos.length, 14);
  assert.strictEqual(ambiente.el('corpo-tabela-comparacao').filhos.length, 7);
  assert.strictEqual(ambiente.el('seletor-ensaio').filhos.length, 1);
  assert.strictEqual(ambiente.el('nome-ensaio').textContent, 'Terra + calcário + úmido');
});

verificar('menu do painel mantém as quatro seções e adiciona Experimentos', () => {
  assert.ok(HTML_PAINEL.includes('<a href="experimentos.html">Experimentos</a>'));
  assert.ok(HTML_PAINEL.includes('href="#sensores"'));
  assert.ok(HTML_PAINEL.includes('href="#historico"'));
  assert.ok(HTML_PAINEL.includes('href="#comparacao"'));
  assert.ok(HTML_PAINEL.includes('href="#medicoes"'));
  assert.ok(!HTML_PAINEL.includes('id="importacao"'));
  assert.ok(!HTML_PAINEL.includes('id="arquivo-csv"'));
  assert.ok(HTML_PAINEL.includes('href="experimentos.html">Importar medições em Experimentos</a>'));
});

verificar('menu da página Experimentos tem os cinco itens e marca o atual', () => {
  assert.ok(HTML_EXPERIMENTOS.includes('<a href="experimentos.html" aria-current="page">Experimentos</a>'));
  ['sensores', 'historico', 'comparacao', 'medicoes'].forEach((id) => {
    assert.ok(HTML_EXPERIMENTOS.includes(`href="index.html#${id}"`));
  });
  assert.ok(HTML_EXPERIMENTOS.includes('<a class="link-voltar" href="index.html">'));
});

verificar('página Experimentos lista ensaios reais com métricas calculadas', () => {
  const ambiente = criarAmbiente({}, 'experimentos');

  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 1);
  assert.strictEqual(ambiente.el('experimentos-vazio').hidden, true);

  const texto = textoDe(ambiente.el('lista-experimentos').filhos[0]);

  assert.ok(texto.includes('Terra + calcário + úmido'));
  assert.ok(texto.includes('7 medições · 14 leituras'));
  assert.ok(texto.includes('V1.2, Resistente'));
  assert.ok(texto.includes('15/09 a 29/09'));
  assert.ok(texto.includes('Ensaio do painel'));
  assert.ok(texto.includes('Em exibição'));
});

verificar('botão Importar CSV leva ao formulário e move o foco', () => {
  const ambiente = criarAmbiente({}, 'experimentos');

  ambiente.el('importar-csv').dispatch('click', { preventDefault() {} });

  assert.ok(ambiente.scrolls.length > 0);
  assert.strictEqual(ambiente.scrolls[0].behavior, 'smooth');
  assert.strictEqual(ambiente.foco(), 'importacao');
});

verificar('arquivo sem colunas reconhecíveis pede ajuda sem revelar confirmação', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  selecionarArquivo(ambiente, 'foo;bar\n1;2', 'errado.csv');

  assert.strictEqual(ambiente.el('importacao-colunas').hidden, false);
  assert.strictEqual(ambiente.el('importacao-analise').hidden, true);
  assert.strictEqual(ambiente.el('importacao-confirmacao').hidden, true);
  assert.strictEqual(ambiente.el('importacao-executar').disabled, true);
  assert.ok(ambiente.el('importacao-erros').filhos.length > 0);
  assert.ok(textoDe(ambiente.el('importacao-erros')).includes('leituras'));
  assert.ok(ambiente.el('mapa-data').filhos.length >= 2);
});

verificar('arquivo válido gera pré-visualização, resumo e sugestão de novo ensaio', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  selecionarArquivo(ambiente, CSV);

  assert.strictEqual(ambiente.el('importacao-analise').hidden, false);
  assert.strictEqual(ambiente.el('corpo-tabela-importacao').filhos.length, 4);
  assert.strictEqual(ambiente.el('destino-novo').checked, true);
  assert.strictEqual(ambiente.el('importacao-novo-nome').value, 'Ensaio importado');
  assert.strictEqual(ambiente.el('importacao-existente').disabled, true);
  assert.strictEqual(ambiente.el('importacao-executar').disabled, true);

  ambiente.el('importacao-confirmar').checked = true;
  ambiente.el('importacao-confirmar').dispatch('change');
  assert.strictEqual(ambiente.el('importacao-executar').disabled, false);
});

verificar('confirmação salva, atualiza a lista e prepara o retorno ao painel', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  selecionarArquivo(ambiente, CSV);

  ambiente.el('destino-novo').checked = true;
  ambiente.el('importacao-novo-nome').value = 'Ensaio importado';
  ambiente.el('direcao-experimento').value = 'menor-umido';
  ambiente.el('descricao-experimento').value = 'Ensaio de teste';
  ambiente.el('importacao-confirmar').checked = true;
  ambiente.el('importacao-confirmar').dispatch('change');
  ambiente.el('importacao-executar').dispatch('click');

  const salvos = JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1']);

  assert.strictEqual(salvos.length, 1);
  assert.strictEqual(salvos[0].medicoes.length, 2);
  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 2);
  assert.strictEqual(ambiente.el('importacao-ver').textContent, 'Ver no painel');
  assert.ok(ambiente.el('importacao-feedback').textContent.includes('Importação concluída'));

  ambiente.el('importacao-ver').dispatch('click');
  assert.strictEqual(ambiente.destino(), 'index.html');
  assert.strictEqual(ambiente.PHortA.config.ensaioAtivoId, salvos[0].id);
});

verificar('dados importados aparecem no painel sem armazenamento paralelo', () => {
  const origem = criarAmbiente({}, 'experimentos');
  selecionarArquivo(origem, CSV);
  origem.el('direcao-experimento').value = 'menor-umido';
  origem.el('descricao-experimento').value = 'Ensaio de teste';
  origem.el('importacao-confirmar').checked = true;
  origem.el('importacao-confirmar').dispatch('change');
  origem.el('importacao-executar').dispatch('click');
  origem.el('importacao-ver').dispatch('click');

  const painel = criarAmbiente(origem.estadoLocal);

  assert.strictEqual(painel.el('nome-ensaio').textContent, 'Ensaio importado');
  assert.strictEqual(painel.el('corpo-tabela').filhos.length, 4);
  assert.strictEqual(painel.el('corpo-tabela-comparacao').filhos.length, 2);
  assert.strictEqual(painel.el('total-medicoes').textContent, '4');
  assert.strictEqual(painel.el('seletor-ensaio').filhos.length, 2);
  assert.strictEqual(painel.el('direcao-leitura').textContent, 'Menor = mais úmido');
  assert.ok(painel.el('detalhes-ensaio').textContent.includes('Ensaio de teste'));
  assert.strictEqual(Object.keys(painel.estadoLocal).filter((chave) =>
    chave.indexOf('import') >= 0).length, 1);
});

verificar('experimentos importados sobrevivem ao recarregamento da página', () => {
  const primeiro = criarAmbiente({}, 'experimentos');
  selecionarArquivo(primeiro, CSV);
  primeiro.el('importacao-confirmar').checked = true;
  primeiro.el('importacao-confirmar').dispatch('change');
  primeiro.el('importacao-executar').dispatch('click');

  const segundo = criarAmbiente(primeiro.estadoLocal, 'experimentos');

  assert.strictEqual(segundo.el('lista-experimentos').filhos.length, 2);
  const texto = textoDe(segundo.el('lista-experimentos').filhos[1]);
  assert.ok(texto.includes('Ensaio importado'));
  assert.ok(texto.includes('2 medições · 4 leituras'));
  assert.ok(texto.includes('Sensor A, Sensor B'));
  assert.ok(texto.includes('10/10/2026 a 11/10/2026'));
  assert.ok(texto.includes('Importado'));
});

verificar('importação em ensaio existente preserva as medições originais', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  const texto = [
    'data,horario,sensor,valor',
    '30/09,08:00,V1.2,1050',
    '30/09,08:00,Resistente,1100'
  ].join('\n');

  selecionarArquivo(ambiente, texto, 'extras.csv');

  assert.strictEqual(ambiente.el('destino-existente').checked, true);
  assert.strictEqual(ambiente.el('importacao-existente').value, 'terra-calcario-umido');

  ambiente.el('importacao-confirmar').checked = true;
  ambiente.el('importacao-confirmar').dispatch('change');
  ambiente.el('importacao-executar').dispatch('click');

  const salvos = JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1']);

  assert.strictEqual(salvos.length, 1);
  assert.strictEqual(salvos[0].medicoes.length, 8);
  assert.strictEqual(salvos[0].medicoes[0].valores['v1-2'], 609);
  assert.strictEqual(salvos[0].nome, 'Terra + calcário + úmido');
});

verificar('navegação interna do painel continua centralizando seções', () => {
  const ambiente = criarAmbiente();
  ambiente.links[1].dispatch('click', { button: 0, preventDefault() {} });

  assert.ok(ambiente.scrolls.length > 0);
  assert.strictEqual(ambiente.scrolls[0].behavior, 'smooth');
  assert.strictEqual(ambiente.foco(), 'historico');
});

verificar('link da página Experimentos abre a seção pedida no painel', () => {
  const ambiente = criarAmbiente({}, 'painel', '#historico');

  assert.ok(ambiente.scrolls.length > 0);
  assert.strictEqual(ambiente.foco(), 'historico');
});

verificar('as duas páginas são independentes e usam caminhos relativos', () => {
  assert.ok(HTML_PAINEL.startsWith('<!DOCTYPE html>'));
  assert.ok(HTML_EXPERIMENTOS.startsWith('<!DOCTYPE html>'));
  assert.ok(HTML_PAINEL.includes('<link rel="stylesheet" href="assets/css/styles.css">'));
  assert.ok(HTML_EXPERIMENTOS.includes('<link rel="stylesheet" href="assets/css/styles.css">'));
  assert.ok(HTML_EXPERIMENTOS.includes('<body data-pagina="experimentos">'));
  assert.ok(HTML_EXPERIMENTOS.includes('<script src="assets/js/app.js" defer></script>'));
});

verificar('relógio e estado dos dados funcionam nas duas páginas', () => {
  const painel = criarAmbiente();
  const gestao = criarAmbiente({}, 'experimentos');

  assert.ok(HTML_PAINEL.includes('assets/js/relogio.js'));
  assert.ok(HTML_EXPERIMENTOS.includes('assets/js/relogio.js'));
  assert.ok(HTML_PAINEL.includes('id="estado-dados"'));
  assert.ok(HTML_EXPERIMENTOS.includes('id="estado-dados"'));

  [painel, gestao].forEach((ambiente) => {
    assert.ok(ambiente.el('data-atual').textContent.length > 0);
    assert.ok(ambiente.el('hora-atual').textContent.length > 0);
    assert.ok(ambiente.el('estado-dados').textContent.includes('Dados de exemplo'));

    ambiente.PHortA.relogio.atualizar();
    assert.ok(ambiente.el('hora-atual').textContent.length > 0);
  });

  importarPadrao(gestao);
  const importado = JSON.parse(gestao.estadoLocal['phorta:importacoes:v1'])[0];

  gestao.PHortA.sensorService.definirAtivo(importado.id);
  gestao.PHortA.app.atualizar();
  assert.strictEqual(gestao.el('estado-dados').textContent, 'Dados importados neste navegador');
});

verificar('exclusão pede confirmação detalhada e remove apenas o experimento importado', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  importarPadrao(ambiente);

  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 2);
  const botoes = botaoPorRotulo(ambiente, 'lista-experimentos', 'Excluir experimento');

  assert.strictEqual(botoes.length, 1);
  assert.ok(botoes[0].attrs['aria-label'].includes('Ensaio importado'));

  botoes[0].dispatch('click');

  assert.strictEqual(ambiente.confirmacoes.length, 1);
  assert.ok(ambiente.confirmacoes[0].includes('Ensaio importado'));
  assert.ok(ambiente.confirmacoes[0].includes('2 medição(ões)'));
  assert.ok(ambiente.confirmacoes[0].includes('4 leitura(s)'));
  assert.strictEqual(JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1']).length, 0);
  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 1);
  assert.strictEqual(ambiente.el('experimentos-feedback').hidden, false);
  assert.ok(textoDe(ambiente.el('experimentos-feedback')).includes('excluído'));
});

verificar('excluir o experimento ativo volta para um ensaio disponível', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  importarPadrao(ambiente);
  const importado = JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1'])[0];

  ambiente.PHortA.sensorService.definirAtivo(importado.id);
  botaoPorRotulo(ambiente, 'lista-experimentos', 'Excluir experimento')[0].dispatch('click');

  assert.strictEqual(ambiente.PHortA.config.ensaioAtivoId, 'terra-calcario-umido');
  assert.strictEqual(ambiente.estadoLocal['phorta:ensaio-ativo'], 'terra-calcario-umido');
  assert.ok(textoDe(ambiente.el('estado-dados')).includes('Dados de exemplo'));
});

verificar('cancelar a confirmação mantém o experimento e seus registros', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  importarPadrao(ambiente);
  ambiente.definirConfirmacao(false);

  botaoPorRotulo(ambiente, 'lista-experimentos', 'Excluir experimento')[0].dispatch('click');

  assert.strictEqual(JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1']).length, 1);
  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 2);
});

verificar('desfazer a exclusão devolve o experimento à lista', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  importarPadrao(ambiente);

  botaoPorRotulo(ambiente, 'lista-experimentos', 'Excluir experimento')[0].dispatch('click');

  const desfazer = botaoPorRotulo(ambiente, 'experimentos-feedback', 'Desfazer exclusão');

  assert.strictEqual(desfazer.length, 1);

  desfazer[0].dispatch('click');

  assert.strictEqual(JSON.parse(ambiente.estadoLocal['phorta:importacoes:v1']).length, 1);
  assert.strictEqual(ambiente.el('lista-experimentos').filhos.length, 2);
  assert.ok(textoDe(ambiente.el('experimentos-feedback')).includes('voltou à lista'));
});

verificar('ensaio original não oferece botão de exclusão', () => {
  const ambiente = criarAmbiente({}, 'experimentos');

  assert.strictEqual(botaoPorRotulo(ambiente, 'lista-experimentos', 'Excluir experimento').length, 0);
  assert.strictEqual(ambiente.PHortA.experimentos.excluir('terra-calcario-umido'), false);
  assert.ok(textoDe(ambiente.el('experimentos-feedback')).includes('não pode ser excluído'));
});

verificar('pré-visualização amigável resume arquivo, sensores, período e problemas', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  selecionarArquivo(ambiente, CSV);

  const visao = textoDe(ambiente.el('importacao-visao'));

  assert.strictEqual(ambiente.el('importacao-visao').hidden, false);
  assert.ok(visao.includes('Encontramos 4 registros válidos'));
  assert.ok(visao.includes('medicoes.csv'));
  assert.ok(visao.includes('Ensaio importado'));
  assert.ok(visao.includes('Sensor A, Sensor B'));
  assert.ok(visao.includes('10/10/2026 a 11/10/2026'));
  assert.ok(visao.includes('Exemplos do que encontramos'));
  assert.ok(visao.includes('Nenhum problema encontrado'));
  assert.strictEqual(ambiente.el('importacao-executar').textContent, 'Importar 4 medições');
});

verificar('associação manual pela interface organiza colunas desconhecidas', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  const texto = 'data;valor;codigo\n15/09/2026;609;42\n16/09/2026;710;43';

  selecionarArquivo(ambiente, texto, 'manual.csv');

  assert.strictEqual(ambiente.el('importacao-colunas').hidden, false);
  assert.strictEqual(ambiente.el('importacao-analise').hidden, true);
  assert.ok(textoDe(ambiente.el('mapeamento-explicacao')).includes('Não conseguimos reconhecer'));
  assert.ok(textoDe(ambiente.el('mapa-data')).includes('ex.: 15/09/2026'));

  ambiente.el('mapa-data').value = '0';
  ambiente.el('mapa-valor').value = '1';
  ambiente.el('mapa-sensor').value = '2';
  ambiente.el('mapa-aplicar').dispatch('click');

  assert.strictEqual(ambiente.el('importacao-colunas').hidden, true);
  assert.strictEqual(ambiente.el('importacao-analise').hidden, false);
  assert.strictEqual(ambiente.el('corpo-tabela-importacao').filhos.length, 2);
  assert.strictEqual(ambiente.PHortA.importacao.estado().resultado.validos, 2);
});

verificar('arquivo sem cabeçalho é organizado automaticamente', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  const texto = '15/09/2026;22:06;V1.2;609\n16/09/2026;14:30;Resistente;710';

  selecionarArquivo(ambiente, texto, 'sem-cabecalho.csv');

  assert.strictEqual(ambiente.el('importacao-colunas').hidden, true);
  assert.strictEqual(ambiente.PHortA.importacao.estado().resultado.validos, 2);
  assert.strictEqual(ambiente.el('corpo-tabela-importacao').filhos.length, 2);
});

verificar('planilha do Excel recebe orientação simples para exportar CSV', () => {
  const ambiente = criarAmbiente({}, 'experimentos');
  const campo = ambiente.el('arquivo-csv');

  campo.files = [{
    name: 'medicoes.xlsx',
    size: 10,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    conteudo: new TextEncoder().encode('teste').buffer
  }];
  campo.dispatch('change', { target: campo });

  assert.strictEqual(ambiente.el('importacao-planilha').hidden, false);
  assert.ok(textoDe(ambiente.el('importacao-feedback')).includes('planilha'));
  assert.ok(HTML_EXPERIMENTOS.includes('CSV (separado por vírgulas)'));
  assert.strictEqual(ambiente.el('importacao-analise').hidden, true);
});

let falhas = 0;

verificacoes.forEach(({ nome, fn }) => {
  try {
    fn();
    console.log(`ok - ${nome}`);
  } catch (erro) {
    falhas += 1;
    console.error(`FALHA - ${nome}\n  ${erro.stack || erro.message}`);
  }
});

console.log(`\n${verificacoes.length - falhas}/${verificacoes.length} verificações passaram.`);
process.exitCode = falhas === 0 ? 0 : 1;
