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

  function configurarEventos() {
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

  function iniciar() {
    configurarPreferencias();
    configurarEventos();

    var leituras = PHortA.sensorService.obterLeituras();
    var historico = PHortA.sensorService.obterHistorico();

    PHortA.dashboard.renderizar(leituras, historico);

    window.setInterval(PHortA.dashboard.atualizarRelogio, PHortA.config.relogio.intervaloMs);

    var agendado = false;
    window.addEventListener('resize', function () {
      if (agendado) {
        return;
      }

      agendado = true;
      window.requestAnimationFrame(function () {
        agendado = false;
        PHortA.dashboard.redesenharGrafico();
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})(window.PHortA);
