/*
 * Ponto de entrada: preferências de acessibilidade e montagem do painel.
 */
(function (PHortA) {
  'use strict';

  var CHAVES = {
    tema: 'phorta:tema',
    escalaTexto: 'phorta:escala-texto',
    altoContraste: 'phorta:alto-contraste',
    animacoes: 'phorta:reduzir-animacoes'
  };
  var NIVEIS_TEXTO = [0.9, 1, 1.1, 1.2, 1.3];

  function raiz() {
    return document.documentElement;
  }

  function salvar(chave, valor) {
    try {
      window.localStorage.setItem(chave, String(valor));
    } catch (erro) {
      /* Sem armazenamento disponível, a preferência vale apenas nesta visita. */
    }
  }

  function temaAtual() {
    return raiz().getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro';
  }

  function aplicarTema(tema) {
    raiz().setAttribute('data-tema', tema);

    var botao = document.getElementById('botao-tema');
    botao.setAttribute('aria-checked', tema === 'escuro' ? 'true' : 'false');
    botao.title = tema === 'escuro' ? 'Ativar tema claro' : 'Ativar tema escuro';

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', tema === 'escuro' ? '#0e1a13' : '#123c2b');
    }

    salvar(CHAVES.tema, tema);
  }

  function indiceTextoAtual() {
    var valor = parseFloat(raiz().style.getPropertyValue('--escala-texto')) || 1;
    var indice = NIVEIS_TEXTO.indexOf(valor);
    return indice >= 0 ? indice : 1;
  }

  function aplicarTexto(indice) {
    var seguro = Math.min(Math.max(indice, 0), NIVEIS_TEXTO.length - 1);
    var valor = NIVEIS_TEXTO[seguro];

    raiz().style.setProperty('--escala-texto', String(valor));
    document.getElementById('nivel-texto').textContent = Math.round(valor * 100) + '%';
    document.getElementById('diminuir-texto').disabled = seguro === 0;
    document.getElementById('aumentar-texto').disabled = seguro === NIVEIS_TEXTO.length - 1;
    salvar(CHAVES.escalaTexto, String(valor));
  }

  function aplicarContraste(ativo) {
    raiz().setAttribute('data-contraste', ativo ? 'alto' : 'normal');
    document.getElementById('alternar-contraste').setAttribute('aria-checked', String(ativo));
    salvar(CHAVES.altoContraste, ativo ? 'alto' : 'normal');
  }

  function aplicarAnimacoes(reduzidas) {
    raiz().setAttribute('data-animacoes', reduzidas ? 'reduzidas' : 'normais');
    document.getElementById('alternar-animacoes').setAttribute('aria-checked', String(reduzidas));
    salvar(CHAVES.animacoes, reduzidas ? 'reduzidas' : 'normais');
  }

  function alternarPainel(abrir) {
    var botao = document.getElementById('botao-acessibilidade');
    var painel = document.getElementById('painel-acessibilidade');
    var deveAbrir = typeof abrir === 'boolean' ? abrir : painel.hidden;

    painel.hidden = !deveAbrir;
    botao.setAttribute('aria-expanded', String(deveAbrir));

    if (deveAbrir) {
      document.getElementById('diminuir-texto').focus();
    }
  }

  function configurarPreferencias() {
    aplicarTema(temaAtual());
    aplicarTexto(indiceTextoAtual());
    aplicarContraste(raiz().getAttribute('data-contraste') === 'alto');
    aplicarAnimacoes(raiz().getAttribute('data-animacoes') === 'reduzidas');
  }

  /* Navegação interna: centraliza a seção de destino na viewport. */

  function secaoPorHash(hash) {
    if (!hash || hash.charAt(0) !== '#') {
      return null;
    }

    var secao = document.getElementById(hash.slice(1));
    return secao && secao.classList.contains('secao') ? secao : null;
  }

  function reduzMovimento() {
    var preferenciaSistema = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return raiz().getAttribute('data-animacoes') === 'reduzidas' || preferenciaSistema;
  }

  function margemSegura(secao) {
    var estilo = window.getComputedStyle ? window.getComputedStyle(secao) : null;
    var valor = estilo && parseFloat(estilo.scrollMarginTop);

    return typeof valor === 'number' && isFinite(valor) ? valor : 16;
  }

  function posicaoCentral(secao) {
    var alturaJanela = window.innerHeight || document.documentElement.clientHeight;
    var deslocamento = window.pageYOffset || document.documentElement.scrollTop || 0;
    var topoSecao = secao.getBoundingClientRect().top + deslocamento;
    var alturaSecao = secao.offsetHeight;
    var margem = margemSegura(secao);
    var destino;

    if (alturaSecao + margem * 2 >= alturaJanela) {
      destino = topoSecao - margem;
    } else {
      destino = topoSecao - (alturaJanela - alturaSecao) / 2;
    }

    var limite = Math.max(0, document.documentElement.scrollHeight - alturaJanela);
    return Math.max(0, Math.min(destino, limite));
  }

  function rolarPara(destino) {
    if (!reduzMovimento() && 'scrollBehavior' in document.documentElement.style) {
      window.scrollTo({ top: destino, behavior: 'smooth' });
    } else {
      window.scrollTo(0, destino);
    }
  }

  function navegarPara(secao) {
    var destino = posicaoCentral(secao);
    rolarPara(destino);

    try {
      secao.focus({ preventScroll: true });
    } catch (erro) {
      secao.focus();
      rolarPara(destino);
    }
  }

  function registrarHistorico(hash) {
    try {
      window.history.pushState({ phortaSecao: true }, '', hash);
    } catch (erro) {
      try {
        window.history.replaceState(null, '', hash);
      } catch (segundoErro) {
        /* file:// pode bloquear a History API; a rolagem continua funcionando. */
      }
    }
  }

  function configurarNavegacaoInterna() {
    var links = document.querySelectorAll('.navegacao-secoes a[href^="#"]');

    Array.prototype.forEach.call(links, function (link) {
      link.addEventListener('click', function (evento) {
        var secao;

        if (evento.defaultPrevented ||
          (evento.button !== undefined && evento.button !== 0) ||
          evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) {
          return;
        }

        secao = secaoPorHash(link.hash);

        if (!secao) {
          return;
        }

        evento.preventDefault();

        if (window.location.hash !== link.hash) {
          registrarHistorico(link.hash);
        }

        navegarPara(secao);
      });
    });

    window.addEventListener('popstate', function () {
      var secao = secaoPorHash(window.location.hash);

      if (secao) {
        navegarPara(secao);
      }
    });
  }

  function porId(id) {
    return document.getElementById(id);
  }

  function noPainel() {
    return !!porId('grade-sensores');
  }

  function popularSeletorEnsaios() {
    var seletor = porId('seletor-ensaio');
    var ativo = PHortA.sensorService.obterEnsaio();

    if (!seletor) {
      return;
    }

    seletor.innerHTML = '';

    PHortA.sensorService.listarEnsaios().forEach(function (ensaio) {
      var opcao = document.createElement('option');

      opcao.value = ensaio.id;
      opcao.textContent = ensaio.nome;
      seletor.appendChild(opcao);
    });

    if (ativo) {
      seletor.value = ativo.id;
    }
  }

  function renderizarPainel() {
    if (!noPainel()) {
      return;
    }

    var ensaio = PHortA.sensorService.obterEnsaio();
    var leituras = PHortA.sensorService.obterLeituras();
    var historico = PHortA.sensorService.obterHistorico();

    PHortA.dashboard.renderizar(ensaio, leituras, historico);
    PHortA.comparacao.renderizar(ensaio);
    popularSeletorEnsaios();
  }

  function configurarEventos() {
    var seletor = porId('seletor-ensaio');

    if (seletor) {
      seletor.addEventListener('change', function (evento) {
        if (PHortA.sensorService.definirAtivo(evento.target.value)) {
          renderizarPainel();
        }
      });
    }

    document.getElementById('botao-tema').addEventListener('click', function () {
      aplicarTema(temaAtual() === 'escuro' ? 'claro' : 'escuro');
    });

    document.getElementById('botao-acessibilidade').addEventListener('click', function () {
      alternarPainel();
    });

    document.getElementById('fechar-acessibilidade').addEventListener('click', function () {
      alternarPainel(false);
      document.getElementById('botao-acessibilidade').focus();
    });

    document.getElementById('diminuir-texto').addEventListener('click', function () {
      aplicarTexto(indiceTextoAtual() - 1);
    });

    document.getElementById('aumentar-texto').addEventListener('click', function () {
      aplicarTexto(indiceTextoAtual() + 1);
    });

    document.getElementById('alternar-contraste').addEventListener('click', function () {
      aplicarContraste(raiz().getAttribute('data-contraste') !== 'alto');
    });

    document.getElementById('alternar-animacoes').addEventListener('click', function () {
      aplicarAnimacoes(raiz().getAttribute('data-animacoes') !== 'reduzidas');
    });

    document.addEventListener('keydown', function (evento) {
      var painel = document.getElementById('painel-acessibilidade');

      if (evento.key === 'Escape' && !painel.hidden) {
        alternarPainel(false);
        document.getElementById('botao-acessibilidade').focus();
      }
    });

    document.addEventListener('click', function (evento) {
      var painel = document.getElementById('painel-acessibilidade');
      var botao = document.getElementById('botao-acessibilidade');

      if (!painel.hidden && !painel.contains(evento.target) && !botao.contains(evento.target)) {
        alternarPainel(false);
      }
    });
  }

  function atualizarEstadoDados() {
    var elemento = porId('estado-dados');
    var ativo;
    var importado;

    if (!elemento) {
      return;
    }

    ativo = PHortA.sensorService.obterEnsaio();
    importado = !!(ativo && PHortA.importStorage.carregar().some(function (ensaio) {
      return ensaio.id === ativo.id;
    }));

    elemento.textContent = importado
      ? 'Dados importados neste navegador'
      : 'Dados de exemplo · sem conexão em tempo real';
  }

  function configurarGraficos() {
    var agendado = false;
    window.addEventListener('resize', function () {
      if (agendado) {
        return;
      }

      agendado = true;
      window.requestAnimationFrame(function () {
        agendado = false;
        PHortA.dashboard.redesenharGrafico();
        PHortA.comparacao.redesenharGrafico();
      });
    });
  }

  function atualizar() {
    renderizarPainel();
    atualizarEstadoDados();

    if (PHortA.experimentos && typeof PHortA.experimentos.renderizar === 'function') {
      PHortA.experimentos.renderizar();
    }
  }

  function iniciar() {
    configurarPreferencias();
    configurarEventos();
    configurarNavegacaoInterna();

    if (PHortA.relogio && typeof PHortA.relogio.iniciar === 'function') {
      PHortA.relogio.iniciar();
    }

    atualizarEstadoDados();

    if (noPainel()) {
      renderizarPainel();
      configurarGraficos();

      /* Links vindos da página Experimentos apontam direto para uma seção. */
      var inicial = secaoPorHash(window.location.hash);
      if (inicial) {
        navegarPara(inicial);
      }
    } else {
      if (PHortA.experimentos && typeof PHortA.experimentos.iniciar === 'function') {
        PHortA.experimentos.iniciar();
      }

      if (PHortA.importacao && typeof PHortA.importacao.iniciar === 'function') {
        PHortA.importacao.iniciar();
      }
    }
  }

  PHortA.app = {
    renderizarPainel: renderizarPainel,
    atualizar: atualizar,
    irParaPainel: function () {
      window.location.href = 'index.html';
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})(window.PHortA);
