/*
 * Leitura, validação e conversão de CSV experimental.
 *
 * Nada é enviado a servidores: o arquivo é decodificado e analisado no próprio
 * navegador. O resultado usa a mesma estrutura de PHortA.ensaios, de modo que
 * histórico, comparação, cards, gráficos e tabelas continuam funcionando.
 */
(function (PHortA) {
  'use strict';

  var CAMPOS = {
    obrigatorios: [
      { chave: 'data', rotulo: 'data' },
      { chave: 'sensor', rotulo: 'sensor' },
      { chave: 'valor', rotulo: 'valor' }
    ],
    opcionais: [
      { chave: 'horario', rotulo: 'horario' },
      { chave: 'experimento', rotulo: 'experimento' }
    ]
  };

  var ALIASES = {
    data: ['data', 'date', 'dia', 'datahora', 'datetime', 'timestamp', 'dt'],
    horario: ['horario', 'hora', 'horas', 'time', 'timedata'],
    experimento: ['experimento', 'ensaio', 'experiment', 'condicao', 'substrato',
      'tratamento', 'grupo'],
    sensor: ['sensor', 'sensorid', 'idsensor', 'nomesensor', 'identificacao',
      'dispositivo', 'equipamento'],
    valor: ['valor', 'valorbruto', 'value', 'leitura', 'medida', 'medicao',
      'umidade', 'umidadebruta', 'reading', 'raw', 'rawvalue']
  };

  var ESTILOS = ['v1', 'resistente', 'serie-c', 'serie-d'];
  var FORMAS = ['circulo', 'quadrado'];

  var MENSAGENS_COLUNA = {
    data: 'Não conseguimos identificar a coluna que contém as datas.',
    sensor: 'Não conseguimos identificar a coluna que contém o nome dos sensores.',
    valor: 'Não conseguimos identificar a coluna que contém as leituras do sensor.'
  };

  function mensagemColunaAusente(campo) {
    return MENSAGENS_COLUNA[campo] || 'Não conseguimos identificar uma coluna importante.';
  }

  function semAcento(texto) {
    var normalizado = String(texto);

    if (typeof normalizado.normalize === 'function') {
      normalizado = normalizado.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    } else {
      normalizado = normalizado.replace(/[áàãâä]/g, 'a').replace(/[éèêë]/g, 'e')
        .replace(/[íìîï]/g, 'i').replace(/[óòõôö]/g, 'o')
        .replace(/[úùûü]/g, 'u').replace(/ç/g, 'c');
    }

    return normalizado.toLowerCase();
  }

  function chaveTexto(texto) {
    return semAcento(texto).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  }

  /* Reconhece "nome do sensor", "sensor_id" e variações parecidas sem exigir
   * uma lista rígida de cabeçalhos. */
  function corresponderAlias(chave, campo) {
    var aliases = ALIASES[campo] || [];
    var i;

    for (i = 0; i < aliases.length; i += 1) {
      if (chave === aliases[i] ||
        chave.indexOf(aliases[i] + '_') === 0 ||
        chave.indexOf('_' + aliases[i]) >= 0 ||
        chave.indexOf(aliases[i]) === 0) {
        return true;
      }
    }

    return false;
  }

  function slug(texto) {
    return chaveTexto(texto).replace(/_/g, '-') || 'sensor';
  }

  function doisDigitos(numero) {
    return String(numero).padStart(2, '0');
  }

  /* Decodifica UTF-8 (com ou sem BOM), UTF-16 e Windows-1252 (comum no Excel). */
  function decodificar(buffer) {
    var bytes;

    if (typeof TextDecoder === 'undefined' || !buffer) {
      return null;
    }

    bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

    function ler(codificacao, inicio) {
      try {
        return new TextDecoder(codificacao).decode(bytes.subarray(inicio));
      } catch (erro) {
        return null;
      }
    }

    if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      var utf8Bom = ler('utf-8', 3);
      return utf8Bom === null ? null : { texto: utf8Bom, codificacao: 'UTF-8 com BOM' };
    }

    if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
      var utf16le = ler('utf-16le', 2);
      return utf16le === null ? null : { texto: utf16le, codificacao: 'UTF-16 LE' };
    }

    if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
      var utf16be = ler('utf-16be', 2);
      return utf16be === null ? null : { texto: utf16be, codificacao: 'UTF-16 BE' };
    }

    var utf8 = ler('utf-8', 0);

    if (utf8 === null) {
      return null;
    }

    if (utf8.indexOf('\uFFFD') >= 0) {
      var latim = ler('windows-1252', 0);

      if (latim !== null && latim.indexOf('\uFFFD') < 0) {
        return { texto: latim, codificacao: 'Windows-1252' };
      }
    }

    return { texto: utf8, codificacao: 'UTF-8' };
  }

  function detectarDelimitador(texto) {
    var linhas = String(texto).split(/\r?\n/);
    var linha = '';
    var i;

    for (i = 0; i < linhas.length && !linha.trim(); i += 1) {
      linha = linhas[i];
    }

    function contar(caractere) {
      var dentroAspas = false;
      var total = 0;
      var atual;
      var i;

      for (i = 0; i < linha.length; i += 1) {
        atual = linha.charAt(i);

        if (atual === '"') {
          if (dentroAspas && linha.charAt(i + 1) === '"') {
            i += 1;
          } else {
            dentroAspas = !dentroAspas;
          }
        } else if (!dentroAspas && atual === caractere) {
          total += 1;
        }
      }

      return total;
    }

    var virgulas = contar(',');
    var pontoVirgulas = contar(';');
    var tabulacoes = contar('\t');

    if (tabulacoes > 0 && tabulacoes >= virgulas && tabulacoes >= pontoVirgulas) {
      return '\t';
    }

    return pontoVirgulas > virgulas ? ';' : ',';
  }

  /* Separa registros respeitando aspas, aspas escapadas e quebras de linha. */
  function separarRegistros(texto, delimitador) {
    var registros = [];
    var campos = [];
    var campo = '';
    var dentroAspas = false;
    var linha = 1;
    var atual;
    var i;

    function fecharRegistro() {
      campos.push(campo);
      registros.push({ linha: linha, campos: campos });
      campos = [];
      campo = '';
    }

    for (i = 0; i < texto.length; i += 1) {
      atual = texto.charAt(i);

      if (dentroAspas) {
        if (atual === '"') {
          if (texto.charAt(i + 1) === '"') {
            campo += '"';
            i += 1;
          } else {
            dentroAspas = false;
          }
        } else {
          if (atual === '\n') {
            linha += 1;
          }

          campo += atual;
        }

        continue;
      }

      if (atual === '"' && campo === '') {
        dentroAspas = true;
      } else if (atual === delimitador) {
        campos.push(campo);
        campo = '';
      } else if (atual === '\r' || atual === '\n') {
        if (atual === '\r' && texto.charAt(i + 1) === '\n') {
          i += 1;
        }

        fecharRegistro();
        linha += 1;
      } else {
        campo += atual;
      }
    }

    if (campo !== '' || campos.length > 0) {
      fecharRegistro();
    }

    return registros;
  }

  function mapearCabecalhos(campos) {
    var todos = CAMPOS.obrigatorios.concat(CAMPOS.opcionais);
    var mapa = {};
    var originais = {};
    var avisos = [];
    var erros = [];
    var i;
    var j;
    var chave;
    var campo;
    var encontrado;

    for (i = 0; i < campos.length; i += 1) {
      chave = chaveTexto(campos[i]);

      if (!chave) {
        continue;
      }

      encontrado = null;

      for (j = 0; j < todos.length && !encontrado; j += 1) {
        campo = todos[j].chave;

        if (corresponderAlias(chave, campo)) {
          encontrado = campo;
        }
      }

      if (!encontrado) {
        avisos.push('Coluna "' + campos[i] + '" não reconhecida; o valor será preservado nos detalhes do registro, mas não usado na análise.');
        continue;
      }

      if (mapa[encontrado] !== undefined) {
        avisos.push('Coluna "' + campos[i] + '" repetida; será usada apenas a primeira ocorrência de ' + encontrado + '.');
        continue;
      }

      mapa[encontrado] = i;
      originais[i] = campos[i];
    }

    CAMPOS.obrigatorios.forEach(function (obrigatorio) {
      if (mapa[obrigatorio.chave] === undefined) {
        erros.push(mensagemColunaAusente(obrigatorio.chave));
      }
    });

    return { mapa: mapa, originais: originais, avisos: avisos, erros: erros };
  }

  /* Separa "15/09/2026 22:06" e "2026-09-15T22:06" em data e horário. */
  function separarDataHora(valor) {
    var texto = String(valor === undefined || valor === null ? '' : valor).trim();
    var partes = /^(.+?)[ T](\d{1,2}:\d{2}(?::\d{2})?)$/.exec(texto);

    if (!partes) {
      return null;
    }

    return { data: partes[1].trim(), horario: partes[2] };
  }

  function parseData(valor) {
    var texto = String(valor === undefined || valor === null ? '' : valor).trim();
    var partes = /^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/.exec(texto);
    var ISO;
    var compacto;
    var dia;
    var mes;
    var anoTexto;
    var ano;
    var data;

    if (partes) {
      dia = Number(partes[1]);
      mes = Number(partes[2]);
      anoTexto = partes[3] || '';
    } else {
      ISO = /^(\d{4})[\-\/](\d{1,2})[\-\/](\d{1,2})$/.exec(texto);
      compacto = /^(\d{4})(\d{2})(\d{2})$/.exec(texto);

      if (ISO) {
        anoTexto = ISO[1];
        mes = Number(ISO[2]);
        dia = Number(ISO[3]);
      } else if (compacto) {
        anoTexto = compacto[1];
        mes = Number(compacto[2]);
        dia = Number(compacto[3]);
      } else if (/^\d{5}(?:\.0+)?$/.test(texto)) {
        /* Número de série do Excel, comum quando a planilha é exportada. */
        data = new Date(Date.UTC(1899, 11, 30) + Number(texto) * 86400000);

        if (isNaN(data.getTime())) {
          return null;
        }

        dia = data.getUTCDate();
        mes = data.getUTCMonth() + 1;
        anoTexto = String(data.getUTCFullYear());
      } else {
        return null;
      }
    }

    if (anoTexto.length === 2) {
      ano = Number(anoTexto) <= 68 ? 2000 + Number(anoTexto) : 1900 + Number(anoTexto);
    } else if (anoTexto.length === 4) {
      ano = Number(anoTexto);
    } else {
      /* Sem ano informado: a chave interna usa 0000, sem inventar ano na tela. */
      ano = 0;
    }

    if (ano !== 0 && (ano < 1900 || ano > 2100)) {
      return null;
    }

    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
      return null;
    }

    data = new Date(ano || 2000, mes - 1, dia);

    if (data.getFullYear() !== (ano || 2000) || data.getMonth() !== mes - 1 || data.getDate() !== dia) {
      return null;
    }

    return {
      valor: doisDigitos(dia) + '/' + doisDigitos(mes) + (anoTexto ? '/' + anoTexto : ''),
      chave: String(ano).padStart(4, '0') + doisDigitos(mes) + doisDigitos(dia),
      original: texto
    };
  }

  function parseHorario(valor) {
    var texto = String(valor === undefined || valor === null ? '' : valor).trim();
    var partes = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(texto);
    var horas;
    var minutos;
    var segundos;

    if (!partes) {
      return null;
    }

    horas = Number(partes[1]);
    minutos = Number(partes[2]);
    segundos = partes[3] ? Number(partes[3]) : 0;

    if (horas > 23 || minutos > 59 || segundos > 59) {
      return null;
    }

    return {
      valor: doisDigitos(horas) + ':' + doisDigitos(minutos) + (partes[3] ? ':' + doisDigitos(segundos) : ''),
      original: texto
    };
  }

  /* Aceita ponto ou vírgula decimal; se ambos existem, o último é o decimal. */
  function parseValor(valor) {
    var texto = String(valor === undefined || valor === null ? '' : valor)
      .replace(/[\s\u00A0]/g, '');
    var virgula = texto.lastIndexOf(',');
    var ponto = texto.lastIndexOf('.');

    if (!texto) {
      return null;
    }

    if (virgula >= 0 && ponto >= 0) {
      texto = virgula > ponto
        ? texto.replace(/\./g, '').replace(',', '.')
        : texto.replace(/,/g, '');
    } else if (virgula >= 0) {
      texto = texto.replace(',', '.');
    }

    if (!/^[+-]?\d+(\.\d+)?$/.test(texto)) {
      return null;
    }

    return isFinite(Number(texto)) ? Number(texto) : null;
  }

  /* Usa as escolhas feitas pelo usuário quando a detecção automática falha. */
  function aplicarMapeamento(campos, escolhas) {
    var mapa = {};
    var originais = {};
    var avisos = [];
    var erros = [];
    var chaves = CAMPOS.obrigatorios.concat(CAMPOS.opcionais);
    var i;

    chaves.forEach(function (campo) {
      var textoIndice = escolhas[campo.chave];
      var indice;

      if (textoIndice === undefined || textoIndice === null || textoIndice === '') {
        return;
      }

      indice = Number(textoIndice);

      if (!isFinite(indice) || indice < 0 || indice >= campos.length) {
        return;
      }

      mapa[campo.chave] = indice;
      originais[indice] = campos[indice];
    });

    CAMPOS.obrigatorios.forEach(function (campo) {
      if (mapa[campo.chave] === undefined) {
        erros.push(mensagemColunaAusente(campo.chave));
      }
    });

    for (i = 0; i < campos.length; i += 1) {
      if (originais[i] === undefined && campos[i]) {
        avisos.push('A coluna "' + campos[i] + '" foi preservada nos detalhes do registro.');
      }
    }

    return { mapa: mapa, originais: originais, avisos: avisos, erros: erros };
  }

  /* Infere colunas a partir dos valores quando os cabeçalhos não ajudam. */
  function inferirMapeamento(registros) {
    var mapa = {};
    var originais = {};
    var avisos = [];
    var erros = [];
    var pontos = [];
    var amostras = [];
    var usados = {};
    var max = 0;
    var i;
    var j;

    registros.forEach(function (registro) {
      max = Math.max(max, registro.campos.length);
    });

    for (i = 0; i < max; i += 1) {
      pontos[i] = { data: 0, horario: 0, valor: 0, texto: 0 };
      amostras[i] = [];
    }

    registros.forEach(function (registro) {
      registro.campos.forEach(function (campo, indice) {
        var texto = String(campo === undefined || campo === null ? '' : campo).trim();
        var separado;

        if (!texto) {
          return;
        }

        if (amostras[indice].length < 60) {
          amostras[indice].push(texto);
        }

        separado = separarDataHora(texto);

        if (separado) {
          pontos[indice].data += 3;
          pontos[indice].horario += 3;
          return;
        }

        if (parseData(texto)) {
          pontos[indice].data += 3;
          return;
        }

        if (parseHorario(texto)) {
          pontos[indice].horario += 3;
          return;
        }

        if (parseValor(texto) !== null) {
          pontos[indice].valor += 3;
          return;
        }

        pontos[indice].texto += 1;
      });
    });

    function escolher(campo) {
      var melhor = -1;
      var maior = 0;

      for (i = 0; i < max; i += 1) {
        if (!usados[i] && pontos[i][campo] > maior) {
          maior = pontos[i][campo];
          melhor = i;
        }
      }

      if (melhor >= 0) {
        mapa[campo] = melhor;
        originais[melhor] = 'Coluna ' + (melhor + 1);
        usados[melhor] = true;
      }
    }

    ['data', 'horario', 'valor'].forEach(escolher);

    var candidatosTexto = [];

    for (i = 0; i < max; i += 1) {
      if (!usados[i] && pontos[i].texto > 0) {
        candidatosTexto.push(i);
      }
    }

    var porAlias = candidatosTexto.filter(function (indice) {
      return amostras[indice].some(function (valor) {
        return corresponderAlias(chaveTexto(valor), 'sensor');
      });
    });

    if (porAlias.length === 1 || (porAlias.length === 0 && candidatosTexto.length === 1)) {
      j = porAlias.length === 1 ? porAlias[0] : candidatosTexto[0];
      mapa.sensor = j;
      originais[j] = 'Coluna ' + (j + 1);
      usados[j] = true;
    } else if (candidatosTexto.length > 1) {
      avisos.push('Encontramos mais de uma coluna de texto. Confirme qual delas identifica o sensor.');
    }

    var restantes = candidatosTexto.filter(function (indice) {
      return !usados[indice];
    });

    if (restantes.length === 1) {
      j = restantes[0];
      mapa.experimento = j;
      originais[j] = 'Coluna ' + (j + 1);
      usados[j] = true;
    }

    CAMPOS.obrigatorios.forEach(function (campo) {
      if (mapa[campo.chave] === undefined) {
        erros.push(mensagemColunaAusente(campo.chave));
      }
    });

    return { mapa: mapa, originais: originais, avisos: avisos, erros: erros };
  }

  /* Exibe colunas e exemplos para a associação manual amigável. */
  function inspecionar(texto) {
    var delimitador = detectarDelimitador(texto);
    var registros = separarRegistros(texto, delimitador).filter(function (registro) {
      return registro.campos.some(function (campo) {
        return !!String(campo === undefined || campo === null ? '' : campo).trim();
      });
    });
    var vazio = {
      delimitador: delimitador,
      temCabecalho: true,
      colunas: [],
      sugestoes: {}
    };

    if (registros.length === 0) {
      return vazio;
    }

    var primeira = registros[0].campos;
    var mapaCabecalho = mapearCabecalhos(primeira);
    var temCabecalho = mapaCabecalho.erros.length === 0;

    if (!temCabecalho) {
      var pareceDado = primeira.some(function (campo) {
        var texto = String(campo === undefined || campo === null ? '' : campo).trim();

        return !!texto && (!!separarDataHora(texto) || !!parseData(texto) ||
          !!parseHorario(texto) || parseValor(texto) !== null);
      });

      temCabecalho = !pareceDado && primeira.some(function (campo) {
        var texto = String(campo === undefined || campo === null ? '' : campo).trim();

        return !!texto && !!chaveTexto(texto);
      });
    }

    var corpo = temCabecalho ? registros.slice(1) : registros;
    var inferido = inferirMapeamento(corpo);
    var sugestoes = {};

    if (temCabecalho) {
      Object.keys(mapaCabecalho.mapa).forEach(function (chave) {
        sugestoes[chave] = mapaCabecalho.mapa[chave];
      });
    }
    var max = 0;
    var colunas = [];
    var i;

    Object.keys(inferido.mapa).forEach(function (chave) {
      if (sugestoes[chave] === undefined) {
        sugestoes[chave] = inferido.mapa[chave];
      }
    });

    registros.forEach(function (registro) {
      max = Math.max(max, registro.campos.length);
    });

    for (i = 0; i < max; i += 1) {
      colunas.push({
        indice: i,
        nome: temCabecalho && primeira[i]
          ? String(primeira[i]).trim()
          : 'Coluna ' + (i + 1),
        exemplos: corpo.map(function (registro) {
          return String(registro.campos[i] === undefined || registro.campos[i] === null
            ? '' : registro.campos[i]).trim();
        }).filter(function (valor) {
          return !!valor;
        }).slice(0, 3)
      });
    }

    return {
      delimitador: delimitador,
      temCabecalho: temCabecalho,
      colunas: colunas,
      sugestoes: sugestoes
    };
  }

  function analisar(texto, nomeArquivo, opcoes) {
    opcoes = opcoes || {};

    var limite = (PHortA.config && PHortA.config.importacao &&
      PHortA.config.importacao.limiteBytes) || 5 * 1024 * 1024;
    var resultado = {
      nomeArquivo: String(nomeArquivo || 'arquivo.csv'),
      codificacao: opcoes.codificacao || 'UTF-8',
      delimitador: ',',
      colunas: {},
      avisos: [],
      errosCriticos: [],
      registros: [],
      totalLinhas: 0,
      validos: 0,
      invalidos: 0,
      duplicados: 0,
      sensores: [],
      experimentos: [],
      intervalo: null,
      sugestaoExperimento: '',
      precisaMapeamento: false,
      inspecao: null
    };
    var linhas;
    var cabecalho;
    var mapeamento;
    var inspecaoAutomatizada;
    var inicio;
    var semCabecalho;
    var necessarias;
    var vistos = {};
    var contagemExperimentos = {};
    var i;

    if (!texto || !String(texto).trim()) {
      resultado.errosCriticos.push('O arquivo está vazio.');
      return resultado;
    }

    texto = String(texto).replace(/^\uFEFF/, '');

    if (texto.length > limite) {
      resultado.errosCriticos.push('Arquivo muito grande. O limite nesta versão é de ' +
        Math.round(limite / 1024 / 1024) + ' MB.');
      return resultado;
    }

    resultado.delimitador = detectarDelimitador(texto);
    linhas = separarRegistros(texto, resultado.delimitador);

    if (linhas.length === 0) {
      resultado.errosCriticos.push('Não foi possível identificar o cabeçalho do arquivo.');
      return resultado;
    }

    inspecaoAutomatizada = inspecionar(texto);
    semCabecalho = opcoes.semCabecalho === true ||
      (!opcoes.mapeamento && !inspecaoAutomatizada.temCabecalho);
    inicio = semCabecalho ? 0 : 1;
    cabecalho = linhas[0].campos.map(function (campo, indice) {
      return semCabecalho || !String(campo).trim()
        ? 'Coluna ' + (indice + 1)
        : String(campo).trim();
    });

    if (opcoes.mapeamento) {
      mapeamento = aplicarMapeamento(cabecalho, opcoes.mapeamento);
    } else if (semCabecalho) {
      mapeamento = inferirMapeamento(linhas);
    } else {
      mapeamento = mapearCabecalhos(cabecalho);

      if (mapeamento.erros.length > 0) {
        var inferido = inferirMapeamento(linhas.slice(1));

        if (inferido.erros.length === 0) {
          mapeamento = inferido;
          mapeamento.avisos.unshift('Organizamos as colunas automaticamente a partir dos valores encontrados.');
        }
      }
    }

    resultado.colunas = mapeamento.mapa;
    resultado.avisos = mapeamento.avisos.slice();

    if (mapeamento.erros.length > 0) {
      resultado.errosCriticos = resultado.errosCriticos.concat(mapeamento.erros);
      resultado.precisaMapeamento = true;
      resultado.inspecao = inspecaoAutomatizada;
      return resultado;
    }

    necessarias = 0;

    ['data', 'horario', 'experimento', 'sensor', 'valor'].forEach(function (chave) {
      if (mapeamento.mapa[chave] !== undefined) {
        necessarias = Math.max(necessarias, mapeamento.mapa[chave] + 1);
      }
    });

    for (i = inicio; i < linhas.length; i += 1) {
      var bruto = linhas[i].campos;
      var registro = {
        linha: linhas[i].linha,
        data: '',
        dataChave: '',
        dataOriginal: '',
        horario: '',
        horarioOriginal: '',
        experimento: '',
        sensor: '',
        valor: null,
        valorOriginal: '',
        extras: {},
        estado: 'valido',
        estadoBase: 'valido',
        motivos: [],
        duplicidadeExistente: false,
        tipoDuplicidade: null,
        conflitoExistente: false
      };
      var vazio = bruto.every(function (campo) {
        return !String(campo).trim();
      });

      function campo(indice) {
        if (indice === undefined || bruto[indice] === undefined) {
          return '';
        }

        return String(bruto[indice]).trim();
      }

      function falhar(motivo) {
        registro.motivos.push(motivo);
      }

      if (vazio) {
        falhar('Linha vazia.');
        registro.estado = 'invalido';
        registro.estadoBase = 'invalido';
        resultado.registros.push(registro);
        continue;
      }

      if (bruto.length < necessarias) {
        falhar('Linha incompleta: faltam informações nesta linha.');
      }

      var textoData = campo(mapeamento.mapa.data);
      var separado = separarDataHora(textoData);
      var data = parseData(separado ? separado.data : textoData);

      if (!data) {
        falhar('Data que não conseguimos interpretar: "' + textoData + '".');
      } else {
        registro.data = data.valor;
        registro.dataChave = data.chave;
        registro.dataOriginal = data.original;
      }

      var textoHorario = separado && separado.horario
        ? separado.horario
        : campo(mapeamento.mapa.horario);

      if (textoHorario) {
        var horario = parseHorario(textoHorario);

        if (!horario) {
          falhar('Horário que não conseguimos interpretar: "' + textoHorario + '".');
        } else {
          registro.horario = horario.valor;
          registro.horarioOriginal = horario.original;
        }
      }

      registro.sensor = campo(mapeamento.mapa.sensor);

      if (!registro.sensor) {
        falhar('Sensor não informado.');
      }

      var textoValor = campo(mapeamento.mapa.valor);
      registro.valorOriginal = textoValor;
      registro.valor = parseValor(textoValor);

      if (registro.valor === null) {
        falhar('Leitura que não conseguimos interpretar: "' + textoValor + '".');
      }

      registro.experimento = campo(mapeamento.mapa.experimento);

      cabecalho.forEach(function (nome, indice) {
        if (mapeamento.originais[indice] === undefined && campo(indice)) {
          registro.extras[nome] = campo(indice);
        }
      });

      if (registro.motivos.length > 0) {
        registro.estado = 'invalido';
        registro.estadoBase = 'invalido';
      } else {
        var chave = [registro.dataChave, registro.horario,
          registro.experimento.toLowerCase(), registro.sensor.toLowerCase(),
          registro.valor].join('|');

        if (vistos[chave] !== undefined) {
          registro.estado = 'duplicado';
          registro.estadoBase = 'duplicado';
          registro.tipoDuplicidade = 'arquivo';
          registro.motivos.push('Registro duplicado neste arquivo (linha ' + vistos[chave] + ').');
        } else {
          vistos[chave] = registro.linha;
        }
      }

      resultado.registros.push(registro);
    }

    resultado.totalLinhas = linhas.length - inicio;
    resultado.validos = resultado.registros.filter(function (registro) {
      return registro.estado === 'valido';
    }).length;
    resultado.invalidos = resultado.registros.filter(function (registro) {
      return registro.estado === 'invalido';
    }).length;
    resultado.duplicados = resultado.registros.filter(function (registro) {
      return registro.estado === 'duplicado';
    }).length;

    var validos = resultado.registros.filter(function (registro) {
      return registro.estado === 'valido';
    });

    validos.forEach(function (registro) {
      if (resultado.sensores.indexOf(registro.sensor) < 0) {
        resultado.sensores.push(registro.sensor);
      }

      if (registro.experimento) {
        if (resultado.experimentos.indexOf(registro.experimento) < 0) {
          resultado.experimentos.push(registro.experimento);
        }

        var chaveNome = registro.experimento.toLowerCase();
        contagemExperimentos[chaveNome] = (contagemExperimentos[chaveNome] || 0) + 1;

        if (!resultado.sugestaoExperimento ||
          contagemExperimentos[chaveNome] > contagemExperimentos[resultado.sugestaoExperimento.toLowerCase()]) {
          resultado.sugestaoExperimento = registro.experimento;
        }
      }
    });

    if (validos.length > 0) {
      var primeiro = validos[0];
      var ultimo = validos[0];

      validos.forEach(function (registro) {
        if (registro.dataChave < primeiro.dataChave) {
          primeiro = registro;
        }

        if (registro.dataChave > ultimo.dataChave) {
          ultimo = registro;
        }
      });

      resultado.intervalo = { inicio: primeiro.data, fim: ultimo.data };
    }

    var vazias = resultado.registros.filter(function (registro) {
      return registro.motivos.indexOf('Linha vazia.') >= 0;
    }).length;

    if (vazias > 0) {
      resultado.avisos.push(vazias + ' linha(s) vazia(s) encontrada(s) e ignorada(s).');
    }

    if (resultado.experimentos.length > 1) {
      resultado.avisos.push('O arquivo menciona ' + resultado.experimentos.length +
        ' experimentos. Confirme o destino antes de importar para não misturar ensaios.');
    }

    if (resultado.validos === 0) {
      resultado.errosCriticos.push('Nenhum registro válido foi encontrado no arquivo.');
    }

    return resultado;
  }

  /* Verifica o que já existe no ensaio de destino, sem apagar o estado do arquivo. */
  function analisarDuplicidadesExistentes(resultado, ensaio) {
    var existentes = {};
    var porSensor = {};
    var total = 0;

    if (!resultado || !Array.isArray(resultado.registros)) {
      return 0;
    }

    resultado.registros.forEach(function (registro) {
      registro.estado = registro.estadoBase;
      registro.duplicidadeExistente = false;
      registro.conflitoExistente = false;
      registro.tipoDuplicidade = registro.estadoBase === 'duplicado' ? 'arquivo' : null;
      registro.motivos = registro.motivos.filter(function (motivo) {
        return motivo.indexOf('Já existe leitura igual') !== 0 &&
          motivo.indexOf('Já existe leitura para este sensor') !== 0;
      });
    });

    if (!ensaio || !Array.isArray(ensaio.medicoes) || !Array.isArray(ensaio.sensores)) {
      return 0;
    }

    ensaio.medicoes.forEach(function (medicao) {
      var data = parseData(medicao.data);
      var horario = typeof medicao.horario === 'string' ? medicao.horario : '';

      if (!data) {
        return;
      }

      ensaio.sensores.forEach(function (sensor) {
        var valor = medicao.valores && medicao.valores[sensor.id];
        var chaveSensor;

        if (typeof valor !== 'number' || !isFinite(valor)) {
          return;
        }

        existentes[data.chave + '|' + horario + '|' + valor] = true;
        chaveSensor = data.chave + '|' + horario + '|' + chaveTexto(sensor.nome);

        if (porSensor[chaveSensor] === undefined) {
          porSensor[chaveSensor] = valor;
        }
      });
    });

    resultado.registros.forEach(function (registro) {
      var chave;
      var chaveSensor;

      if (registro.estadoBase !== 'valido') {
        return;
      }

      chave = registro.dataChave + '|' + registro.horario + '|' + registro.valor;

      if (existentes[chave]) {
        registro.duplicidadeExistente = true;
        registro.estado = 'duplicado';
        registro.tipoDuplicidade = 'destino';
        registro.motivos.push('Já existe leitura igual no experimento de destino.');
        total += 1;
        return;
      }

      chaveSensor = registro.dataChave + '|' + registro.horario + '|' +
        chaveTexto(registro.sensor);

      if (porSensor[chaveSensor] !== undefined && porSensor[chaveSensor] !== registro.valor) {
        registro.conflitoExistente = true;
        registro.motivos.push('Já existe leitura para este sensor na mesma data/horário com outro valor; ' +
          'o valor importado substituirá o anterior.');
      }
    });

    return total;
  }

  /* Constrói um ensaio no formato usado pelo painel, mesclando quando destino existir. */
  function paraEnsaio(resultado, opcoes) {
    opcoes = opcoes || {};

    var nome = String(opcoes.nome || '').trim();
    var existente = opcoes.existente || null;
    var selecionados = (resultado && resultado.registros ? resultado.registros : []).filter(function (registro) {
      return registro.estado === 'valido' && !registro.duplicidadeExistente;
    });
    var sensores = [];
    var medicoes = [];
    var indiceMedicoes = {};
    var idsUsados = {};
    var sufixo = 1;
    var i;

    if (!nome || selecionados.length === 0) {
      return null;
    }

    if (existente && Array.isArray(existente.sensores)) {
      existente.sensores.forEach(function (sensor) {
        sensores.push({
          id: sensor.id,
          nome: sensor.nome,
          nomeCompleto: sensor.nomeCompleto || sensor.nome,
          estilo: sensor.estilo || ESTILOS[sensores.length % ESTILOS.length],
          forma: sensor.forma || FORMAS[sensores.length % FORMAS.length]
        });
        idsUsados[sensor.id] = true;
      });
    }

    function encontrarSensor(nomeSensor) {
      var encontrado = null;
      var alvo = chaveTexto(nomeSensor);
      var j;

      for (j = 0; j < sensores.length; j += 1) {
        if (chaveTexto(sensores[j].nome) === alvo) {
          encontrado = sensores[j];
          break;
        }
      }

      return encontrado;
    }

    selecionados.forEach(function (registro) {
      var sensor = encontrarSensor(registro.sensor);
      var id;

      if (sensor) {
        return;
      }

      id = slug(registro.sensor);

      while (idsUsados[id]) {
        sufixo += 1;
        id = slug(registro.sensor) + '-' + sufixo;
      }

      sensor = {
        id: id,
        nome: registro.sensor,
        nomeCompleto: 'Sensor ' + registro.sensor,
        estilo: ESTILOS[sensores.length % ESTILOS.length],
        forma: FORMAS[sensores.length % FORMAS.length]
      };

      sensores.push(sensor);
      idsUsados[id] = true;
    });

    if (existente && Array.isArray(existente.medicoes)) {
      existente.medicoes.forEach(function (medicao) {
        var valores = {};
        var k;

        for (k in medicao.valores) {
          if (Object.prototype.hasOwnProperty.call(medicao.valores, k)) {
            valores[k] = medicao.valores[k];
          }
        }

        medicoes.push({
          data: medicao.data,
          horario: medicao.horario || '',
          valores: valores,
          detalhes: (medicao.detalhes || []).slice()
        });
      });
    }

    medicoes.forEach(function (medicao, indice) {
      indiceMedicoes[medicao.data + '|' + medicao.horario] = indice;
    });

    selecionados.forEach(function (registro) {
      var sensor = encontrarSensor(registro.sensor);
      var chave = registro.data + '|' + registro.horario;
      var indice = indiceMedicoes[chave];
      var medicao;

      if (!sensor) {
        return;
      }

      if (indice === undefined) {
        medicao = {
          data: registro.data,
          horario: registro.horario,
          valores: {},
          detalhes: []
        };
        medicoes.push(medicao);
        indiceMedicoes[chave] = medicoes.length - 1;
      } else {
        medicao = medicoes[indice];
      }

      medicao.valores[sensor.id] = registro.valor;

      medicao.detalhes.push({
        linha: registro.linha,
        sensor: registro.sensor,
        horarioOriginal: registro.horarioOriginal,
        valorOriginal: registro.valorOriginal,
        dataOriginal: registro.dataOriginal,
        extras: registro.extras,
        arquivo: resultado.nomeArquivo
      });
    });

    medicoes.sort(function (a, b) {
      var dataA = parseData(a.data);
      var dataB = parseData(b.data);
      var chaveA = dataA ? dataA.chave : '99990101';
      var chaveB = dataB ? dataB.chave : '99990101';

      if (chaveA !== chaveB) {
        return chaveA < chaveB ? -1 : 1;
      }

      return String(a.horario).localeCompare(String(b.horario));
    });

    var comparacaoIds = [];

    if (existente && existente.comparacao && Array.isArray(existente.comparacao.sensores)) {
      existente.comparacao.sensores.forEach(function (id) {
        if (sensores.some(function (sensor) { return sensor.id === id; })) {
          comparacaoIds.push(id);
        }
      });
    }

    if (comparacaoIds.length < 2) {
      comparacaoIds = sensores.slice(0, 2).map(function (sensor) {
        return sensor.id;
      });
    }

    var interpretacao;

    if (existente && existente.interpretacao) {
      interpretacao = {
        menor: existente.interpretacao.menor || 'não definido',
        maior: existente.interpretacao.maior || 'não definido'
      };
    } else if (opcoes.interpretacao === 'menor-umido') {
      interpretacao = { menor: 'mais úmido', maior: 'mais seco' };
    } else if (opcoes.interpretacao === 'maior-umido') {
      interpretacao = { menor: 'mais seco', maior: 'mais úmido' };
    } else {
      interpretacao = { menor: 'não definido', maior: 'não definido' };
    }

    var id;

    if (existente) {
      id = existente.id;
    } else {
      id = 'importado-' + slug(nome) + '-' + Date.now().toString(36);
      i = 1;

      while (Array.isArray(opcoes.idsExistentes) && opcoes.idsExistentes.indexOf(id) >= 0) {
        i += 1;
        id = 'importado-' + slug(nome) + '-' + Date.now().toString(36) + '-' + i;
      }
    }

    return {
      id: id,
      nome: nome,
      periodo: {
        inicio: medicoes.length > 0 ? medicoes[0].data : '—',
        fim: medicoes.length > 0 ? medicoes[medicoes.length - 1].data : '—'
      },
      interpretacao: interpretacao,
      sensores: sensores,
      comparacao: { sensores: comparacaoIds },
      medicoes: medicoes,
      descricao: opcoes.descricao || '',
      substrato: opcoes.substrato || '',
      dataInicio: opcoes.dataInicio || '',
      observacoes: opcoes.observacoes || '',
      origem: existente ? (existente.origem || 'nativo') : 'importado',
      arquivos: (existente && Array.isArray(existente.arquivos) ? existente.arquivos.slice() : [])
        .concat([resultado.nomeArquivo]),
      importadoEm: new Date().toISOString()
    };
  }

  PHortA.importacaoCsv = {
    CAMPOS: CAMPOS,
    decodificar: decodificar,
    detectarDelimitador: detectarDelimitador,
    separarRegistros: separarRegistros,
    mapearCabecalhos: mapearCabecalhos,
    parseData: parseData,
    separarDataHora: separarDataHora,
    parseHorario: parseHorario,
    parseValor: parseValor,
    analisar: analisar,
    inspecionar: inspecionar,
    analisarDuplicidadesExistentes: analisarDuplicidadesExistentes,
    paraEnsaio: paraEnsaio,
    slug: slug,
    chaveTexto: chaveTexto
  };
})(window.PHortA);
