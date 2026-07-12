const TelegramBot = require('node-telegram-bot-api');
const { TELEGRAM_TOKEN, TELEGRAM_ALLOWED_USERS } = require('../config/env');
const { fecharEstoque } = require('../services/protheusService');
const { listarEmpresas } = require('../services/empresaService');
const { listarFiliais } = require('../services/filialService');
const {
  buscarFuncionarioPorTelegramId,
  solicitarCodigoCadastro,
  vincularTelegramFuncionario
} = require('../services/telegramCadastroService');

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

const userState = {};
const CODIGO_CADASTRO_TTL_MS = 10 * 60 * 1000;
const MAX_TENTATIVAS_CODIGO = 3;
const TEXTOS_CANCELAR = ['cancelar', 'cancela', 'parar'];
const TEXTOS_FINALIZAR = ['sair', 'finalizar', 'fim', 'encerrar'];

function usuarioAutorizadoLocal(userId) {
  return TELEGRAM_ALLOWED_USERS.includes(userId);
}

async function buscarUsuarioAutorizado(userId) {
  const funcionario = await buscarFuncionarioPorTelegramId(userId);

  if (funcionario) {
    return {
      autorizado: true,
      origem: 'protheus',
      ...funcionario
    };
  }

  if (usuarioAutorizadoLocal(userId)) {
    return {
      autorizado: true,
      origem: 'env',
      nome: 'Usuário autorizado localmente',
      telegramId: String(userId)
    };
  }

  return null;
}

function gerarCodigoCadastro() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function nomeTelegram(msg) {
  return [msg.from.first_name, msg.from.last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
}

function formatarData(data) {
  if (!data || String(data).length !== 8) return 'Sem data';

  const dataString = String(data);
  const ano = dataString.substring(0, 4);
  const mes = dataString.substring(4, 6);
  const dia = dataString.substring(6, 8);

  return `${dia}/${mes}/${ano}`;
}

function converterDataParaApi(dataBR) {
  const [dia, mes, ano] = dataBR.split('/');
  return `${ano}${mes}${dia}`;
}

function calcularProximoFechamento(ultimoFechamento) {
  const data = String(ultimoFechamento);

  if (!data || data.length !== 8) return null;

  const ano = Number(data.substring(0, 4));
  const mes = Number(data.substring(4, 6));

  const ultimoDiaMesSeguinte = new Date(ano, mes + 1, 0);

  const dia = String(ultimoDiaMesSeguinte.getDate()).padStart(2, '0');
  const mesNovo = String(ultimoDiaMesSeguinte.getMonth() + 1).padStart(2, '0');
  const anoNovo = ultimoDiaMesSeguinte.getFullYear();

  return `${dia}/${mesNovo}/${anoNovo}`;
}

function dataValidaBR(data) {
  return /^\d{2}\/\d{2}\/\d{4}$/.test(data);
}

function montarMensagemConfirmacao(state) {
  return `Confirmar fechamento?\n\nEmpresa: ${state.empresa}\nFilial: ${state.filial} - ${state.nomeFilial}\nCNPJ: ${state.cnpj || 'Não informado'}\nData fechamento: ${state.dataFechamento}\nUsuário Protheus: ${state.usuario?.usuarioProtheus || 'Não identificado'}`;
}

function botoesControleSessao({ mostrarCancelar = true } = {}) {
  const botoes = [];

  if (mostrarCancelar) {
    botoes.push({ text: '❌ Cancelar processo', callback_data: 'CANCELAR' });
  }

  botoes.push({ text: '🚪 Finalizar chat', callback_data: 'FINALIZAR_CHAT' });

  return botoes;
}

function adicionarControlesSessao(keyboard, opcoes) {
  return [
    ...keyboard,
    botoesControleSessao(opcoes)
  ];
}

function tecladoConfirmacao() {
  return {
    reply_markup: {
      inline_keyboard: adicionarControlesSessao([
        [
          { text: '✅ Confirmar', callback_data: 'CONFIRMAR' },
        ]
      ])
    }
  };
}

function tecladoMenuFuncionalidades() {
  return {
    reply_markup: {
      inline_keyboard: adicionarControlesSessao([
        [
          {
            text: '📦 Fechamento de estoque',
            callback_data: 'MENU_FECHAMENTO_ESTOQUE'
          }
        ]
      ], { mostrarCancelar: false })
    }
  };
}

function textoNormalizado(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function textoSolicitaCancelamento(texto) {
  return TEXTOS_CANCELAR.includes(textoNormalizado(texto));
}

function textoSolicitaFinalizacao(texto) {
  return TEXTOS_FINALIZAR.includes(textoNormalizado(texto));
}

async function cancelarProcesso(chatId, usuario) {
  delete userState[chatId];
  await bot.sendMessage(chatId, 'Processo cancelado.');

  if (usuario) {
    return enviarMenuFuncionalidades(chatId, usuario);
  }

  return bot.sendMessage(chatId, 'Envie qualquer mensagem para começar novamente.');
}

async function finalizarChat(chatId) {
  delete userState[chatId];
  return bot.sendMessage(chatId, 'Chat finalizado. Quando precisar, envie qualquer mensagem para iniciar novamente.');
}

async function iniciarCadastro(msg) {
  const chatId = msg.chat.id;

  userState[chatId] = {
    step: 'CADASTRO_EMAIL',
    telegramId: msg.from.id
  };

  return bot.sendMessage(
    chatId,
    'Para liberar seu acesso, informe seu e-mail cadastrado no Protheus.',
    {
      reply_markup: {
        inline_keyboard: adicionarControlesSessao([], { mostrarCancelar: true })
      }
    }
  );
}

async function enviarMenuFuncionalidades(chatId, usuario) {
  userState[chatId] = {
    step: 'MENU_FUNCIONALIDADES',
    usuario
  };

  const saudacao = usuario?.nome
    ? `Olá, ${usuario.nome}.`
    : 'Olá.';

  return bot.sendMessage(
    chatId,
    `${saudacao}\nSelecione uma funcionalidade:`,
    tecladoMenuFuncionalidades()
  );
}

async function iniciarFechamentoEstoque(chatId, usuario) {
  try {
    await bot.sendMessage(chatId, '🔎 Buscando empresas...');

    const empresas = await listarEmpresas();

    if (!empresas || empresas.length === 0) {
      return bot.sendMessage(chatId, 'Nenhuma empresa encontrada.');
    }

    userState[chatId] = {
      step: 'ASK_EMPRESA',
      usuario,
      funcionalidade: 'FECHAMENTO_ESTOQUE'
    };

    const keyboard = empresas.map((emp) => ([
      {
        text: `${emp.codigo} - ${emp.nome}`,
        callback_data: `EMPRESA_${emp.codigo}`
      }
    ]));

    return bot.sendMessage(chatId, 'Selecione a empresa:', {
      reply_markup: {
        inline_keyboard: adicionarControlesSessao(keyboard)
      }
    });

  } catch (error) {
    console.error('Erro ao buscar empresas:', error.response?.data || error.message);
    return bot.sendMessage(chatId, '❌ Erro ao buscar empresas');
  }
}

async function enviarMenuInicial(msg) {
  const chatId = msg.chat.id;

  let usuario;

  try {
    usuario = await buscarUsuarioAutorizado(msg.from.id);
  } catch (error) {
    console.error('Erro ao validar usuário Telegram:', error.response?.data || error.message);
    return bot.sendMessage(chatId, '❌ Erro ao validar seu acesso. Tente novamente em instantes.');
  }

  if (!usuario) {
    await bot.sendMessage(
      chatId,
      `Ainda não encontrei seu Telegram vinculado no Protheus.\n\nSeu ID Telegram é: ${msg.from.id}`
    );

    return iniciarCadastro(msg);
  }

  return enviarMenuFuncionalidades(chatId, usuario);
}

function startBot() {
  bot.onText(/\/me/, (msg) => {
    bot.sendMessage(msg.chat.id, `Seu ID Telegram é: ${msg.from.id}`);
  });

  bot.onText(/\/start/, enviarMenuInicial);
  bot.onText(/\/cadastrar/, iniciarCadastro);
  bot.onText(/\/cancelar/, async (msg) => {
    const state = userState[msg.chat.id];
    return cancelarProcesso(msg.chat.id, state?.usuario);
  });
  bot.onText(/\/sair/, async (msg) => finalizarChat(msg.chat.id));
  bot.onText(/\/finalizar/, async (msg) => finalizarChat(msg.chat.id));

  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const texto = msg.text;

    if (!texto || texto.startsWith('/')) return;

    const state = userState[chatId];

    if (textoSolicitaFinalizacao(texto)) {
      return finalizarChat(chatId);
    }

    if (textoSolicitaCancelamento(texto)) {
      return cancelarProcesso(chatId, state?.usuario);
    }

    if (!state) {
      return enviarMenuInicial(msg);
    }

    if (state.step === 'MENU_FUNCIONALIDADES') {
      return enviarMenuFuncionalidades(chatId, state.usuario);
    }

    if (state.step === 'CADASTRO_EMAIL') {
      const email = texto.trim().toLowerCase();

      if (!emailValido(email)) {
        return bot.sendMessage(chatId, 'E-mail inválido. Informe o e-mail cadastrado no Protheus.');
      }

      const codigo = gerarCodigoCadastro();

      try {
        await solicitarCodigoCadastro({
          email,
          telegramId: msg.from.id,
          codigo,
          nomeTelegram: nomeTelegram(msg)
        });

        userState[chatId] = {
          step: 'CADASTRO_CODIGO',
          email,
          codigo,
          telegramId: msg.from.id,
          tentativas: 0,
          expiraEm: Date.now() + CODIGO_CADASTRO_TTL_MS
        };

        return bot.sendMessage(
          chatId,
          'Se esse e-mail estiver cadastrado e ativo no Protheus, você receberá um código. Digite o código aqui para concluir o cadastro.',
          {
            reply_markup: {
              inline_keyboard: adicionarControlesSessao([], { mostrarCancelar: true })
            }
          }
        );
      } catch (error) {
        console.error('Erro ao solicitar código de cadastro:', error.response?.data || error.message);
        return bot.sendMessage(chatId, '❌ Não consegui iniciar o cadastro agora. Tente novamente em instantes.');
      }
    }

    if (state.step === 'CADASTRO_CODIGO') {
      const codigoDigitado = texto.trim();

      if (Date.now() > state.expiraEm) {
        delete userState[chatId];
        await bot.sendMessage(chatId, 'Código expirado. Vamos começar de novo.');
        return iniciarCadastro(msg);
      }

      if (codigoDigitado !== state.codigo) {
        state.tentativas += 1;

        if (state.tentativas >= MAX_TENTATIVAS_CODIGO) {
          delete userState[chatId];
          return bot.sendMessage(chatId, 'Código inválido muitas vezes. Envie uma nova mensagem para reiniciar o cadastro.');
        }

        return bot.sendMessage(chatId, 'Código inválido. Confira o e-mail e tente novamente.');
      }

      try {
        await vincularTelegramFuncionario({
          email: state.email,
          telegramId: msg.from.id
        });

        delete userState[chatId];
        await bot.sendMessage(chatId, '✅ Cadastro concluído. Seu Telegram foi vinculado ao Protheus.');
        return enviarMenuInicial(msg);
      } catch (error) {
        console.error('Erro ao vincular Telegram ao funcionário:', error.response?.data || error.message);
        return bot.sendMessage(chatId, '❌ Não consegui concluir o cadastro. Tente novamente em instantes.');
      }
    }

    if (state.step === 'DIGITAR_DATA_FECHAMENTO') {
      if (!dataValidaBR(texto)) {
        return bot.sendMessage(
          chatId,
          'Data inválida. Informe no formato DD/MM/AAAA.\nExemplo: 30/06/2024'
        );
      }

      state.dataFechamento = texto;
      state.step = 'CONFIRM';

      return bot.sendMessage(
        chatId,
        montarMensagemConfirmacao(state),
        tecladoConfirmacao()
      );
    }
  });

  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const userId = query.from.id;
    const action = query.data;

    if (action === 'FINALIZAR_CHAT') {
      await bot.answerCallbackQuery(query.id);
      return finalizarChat(chatId);
    }

    if (action === 'CANCELAR') {
      const state = userState[chatId];

      await bot.answerCallbackQuery(query.id);
      return cancelarProcesso(chatId, state?.usuario);
    }

    let usuario;

    try {
      usuario = await buscarUsuarioAutorizado(userId);
    } catch (error) {
      console.error('Erro ao validar callback Telegram:', error.response?.data || error.message);
      return bot.answerCallbackQuery(query.id, {
        text: 'Erro ao validar acesso',
        show_alert: true
      });
    }

    if (!usuario) {
      return bot.answerCallbackQuery(query.id, {
        text: 'Acesso não autorizado',
        show_alert: true
      });
    }

    const state = userState[chatId];

    if (!state) {
      await bot.answerCallbackQuery(query.id);
      return bot.sendMessage(chatId, 'Sessão expirada. Envie qualquer mensagem para começar novamente.');
    }

    if (action === 'MENU_FECHAMENTO_ESTOQUE') {
      await bot.answerCallbackQuery(query.id);
      return iniciarFechamentoEstoque(chatId, state.usuario || usuario);
    }

    if (action.startsWith('EMPRESA_')) {
      const empresa = action.replace('EMPRESA_', '');

      state.empresa = empresa;
      state.step = 'ASK_FILIAL';

      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(chatId, '🔎 Buscando filiais...');

      try {
        const filiais = await listarFiliais(empresa);

        if (!filiais || filiais.length === 0) {
          return bot.sendMessage(chatId, 'Nenhuma filial encontrada.');
        }

        state.filiais = filiais;

        const keyboard = filiais.map((f) => {
          const dataFormatada = formatarData(f.ultimoFechamento);

          return [
            {
              text: `${f.codigo} - ${f.nome} | Último fechamento: ${dataFormatada}`,
              callback_data: `FILIAL_${f.codigo}`
            }
          ];
        });

        return bot.sendMessage(chatId, 'Selecione a filial:', {
          reply_markup: {
            inline_keyboard: adicionarControlesSessao(keyboard)
          }
        });

      } catch (error) {
        console.error('Erro ao buscar filiais:', error.response?.data || error.message);
        return bot.sendMessage(chatId, '❌ Erro ao buscar filiais');
      }
    }

    if (action.startsWith('FILIAL_')) {
      const filial = action.replace('FILIAL_', '');

      const filialSelecionada = state.filiais.find(
        (f) => String(f.codigo) === String(filial)
      );

      if (!filialSelecionada) {
        await bot.answerCallbackQuery(query.id);
        return bot.sendMessage(chatId, 'Filial não encontrada. Envie qualquer mensagem para tentar novamente.');
      }

      const proximoFechamento = calcularProximoFechamento(
        filialSelecionada.ultimoFechamento
      );

      state.filial = filial;
      state.nomeFilial = filialSelecionada.nome;
      state.cnpj = filialSelecionada.cnpj;
      state.ultimoFechamento = filialSelecionada.ultimoFechamento;
      state.dataFechamento = proximoFechamento;

      if (!state.nomeFilial) {
        return bot.sendMessage(
          chatId,
          '❌ A API de filiais não retornou o nome da filial. Verifique o campo nome/filial retornado por listaFiliais antes de continuar.'
        );
      }

      state.step = 'CONFIRMAR_DATA';

      await bot.answerCallbackQuery(query.id);

      return bot.sendMessage(
        chatId,
        `Filial selecionada:\n\n${filial} - ${filialSelecionada.nome}\nCNPJ: ${filialSelecionada.cnpj || 'Não informado'}\nÚltimo fechamento: ${formatarData(filialSelecionada.ultimoFechamento)}\n\nPróximo fechamento disponível: ${proximoFechamento}\n\nEssa data está correta?`,
        {
          reply_markup: {
            inline_keyboard: [
              [
                { text: '✅ Sim, continuar', callback_data: 'CONFIRMAR_DATA' }
              ],
              [
                { text: '✏️ Digitar outra data', callback_data: 'DIGITAR_DATA' }
              ],
              botoesControleSessao()
            ]
          }
        }
      );
    }

    if (action === 'DIGITAR_DATA') {
      state.step = 'DIGITAR_DATA_FECHAMENTO';

      await bot.answerCallbackQuery(query.id);

      return bot.sendMessage(
        chatId,
        'Informe a data do fechamento no formato DD/MM/AAAA.\nExemplo: 30/06/2024',
        {
          reply_markup: {
            inline_keyboard: adicionarControlesSessao([])
          }
        }
      );
    }

    if (action === 'CONFIRMAR_DATA') {
      state.step = 'CONFIRM';

      await bot.answerCallbackQuery(query.id);

      return bot.sendMessage(
        chatId,
        montarMensagemConfirmacao(state),
        tecladoConfirmacao()
      );
    }

    if (action === 'CONFIRMAR') {
      await bot.answerCallbackQuery(query.id);

      const empresa = state.empresa;
      const filial = state.filial;
      const nomeFilial = state.nomeFilial;
      const cnpj = state.cnpj;
      const dataFechamentoChat = state.dataFechamento;
      const dataFechamentoApi = converterDataParaApi(state.dataFechamento);
      const usuarioSessao = state.usuario || usuario;
      const usuarioProtheus = usuarioSessao?.usuarioProtheus;

      if (!usuarioProtheus) {
        return bot.sendMessage(
          chatId,
          '❌ Não encontrei um usuário Protheus vinculado ao seu funcionário. Verifique o vínculo em SYS_USR_VINCFUNC antes de continuar.'
        );
      }

      await bot.sendMessage(
        chatId,
        `🚀 Fechamento iniciado!\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}\nCNPJ: ${cnpj}\nData: ${dataFechamentoChat}\nUsuário Protheus: ${usuarioProtheus}\n\nVocê será avisado aqui quando finalizar.`,
        {
          reply_markup: {
            inline_keyboard: adicionarControlesSessao([], { mostrarCancelar: false })
          }
        }
      );

      fecharEstoque({
        empresa,
        filial,
        nomeFilial,
        cnpj,
        dataFechamento: dataFechamentoApi,
        usuarioProtheus
      })
        .then(async (result) => {
          await bot.sendMessage(
            chatId,
            result?.resposta || `✅ Fechamento finalizado!\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}`
          );

          await enviarMenuFuncionalidades(chatId, usuarioSessao);
        })
        .catch(async (error) => {
          await bot.sendMessage(
            chatId,
            `❌ Erro no fechamento.\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}\nErro: ${error.response?.data?.message || error.message}`
          );

          await enviarMenuFuncionalidades(chatId, usuarioSessao);
        });

      delete userState[chatId];
    }
  });
}

module.exports = { startBot };
