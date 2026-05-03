const TelegramBot = require('node-telegram-bot-api');
const { TELEGRAM_TOKEN, TELEGRAM_ALLOWED_USERS } = require('../config/env');
const { fecharEstoque } = require('../services/protheusService');
const { listarEmpresas } = require('../services/empresaService');
const { listarFiliais } = require('../services/filialService');

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

const userState = {};

function usuarioAutorizado(userId) {
  return TELEGRAM_ALLOWED_USERS.includes(userId);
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
  return `Confirmar fechamento?\n\nEmpresa: ${state.empresa}\nFilial: ${state.filial} - ${state.nomeFilial}\nCNPJ: ${state.cnpj || 'Não informado'}\nData fechamento: ${state.dataFechamento}`;
}

function tecladoConfirmacao() {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Confirmar', callback_data: 'CONFIRMAR' },
          { text: '❌ Cancelar', callback_data: 'CANCELAR' }
        ]
      ]
    }
  };
}

function startBot() {
  bot.onText(/\/me/, (msg) => {
    bot.sendMessage(msg.chat.id, `Seu ID Telegram é: ${msg.from.id}`);
  });

  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;

    if (!usuarioAutorizado(msg.from.id)) {
      return bot.sendMessage(
        chatId,
        `⛔ Acesso não autorizado.\n\nSeu ID Telegram é: ${msg.from.id}`
      );
    }

    try {
      await bot.sendMessage(chatId, '🔎 Buscando empresas...');

      const empresas = await listarEmpresas();

      if (!empresas || empresas.length === 0) {
        return bot.sendMessage(chatId, 'Nenhuma empresa encontrada.');
      }

      userState[chatId] = { step: 'ASK_EMPRESA' };

      const keyboard = empresas.map((emp) => ([
        {
          text: `${emp.codigo} - ${emp.nome}`,
          callback_data: `EMPRESA_${emp.codigo}`
        }
      ]));

      return bot.sendMessage(chatId, 'Selecione a empresa:', {
        reply_markup: {
          inline_keyboard: keyboard
        }
      });

    } catch (error) {
      console.error('Erro ao buscar empresas:', error.response?.data || error.message);
      return bot.sendMessage(chatId, '❌ Erro ao buscar empresas');
    }
  });

  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const texto = msg.text;

    if (!texto || texto.startsWith('/')) return;

    const state = userState[chatId];
    if (!state) return;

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

    if (!usuarioAutorizado(userId)) {
      return bot.answerCallbackQuery(query.id, {
        text: 'Acesso não autorizado',
        show_alert: true
      });
    }

    const state = userState[chatId];

    if (!state) {
      await bot.answerCallbackQuery(query.id);
      return bot.sendMessage(chatId, 'Sessão expirada. Envie /start para começar novamente.');
    }

    if (action === 'CANCELAR') {
      delete userState[chatId];
      await bot.answerCallbackQuery(query.id);
      return bot.sendMessage(chatId, 'Operação cancelada.');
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
            inline_keyboard: keyboard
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
        return bot.sendMessage(chatId, 'Filial não encontrada. Envie /start para tentar novamente.');
      }

      const proximoFechamento = calcularProximoFechamento(
        filialSelecionada.ultimoFechamento
      );

      state.filial = filial;
      state.nomeFilial = filialSelecionada.nome;
      state.cnpj = filialSelecionada.cnpj;
      state.ultimoFechamento = filialSelecionada.ultimoFechamento;
      state.dataFechamento = proximoFechamento;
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
                { text: '✏️ Digitar outra data', callback_data: 'DIGITAR_DATA' },
                { text: '❌ Cancelar', callback_data: 'CANCELAR' }
              ]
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
        'Informe a data do fechamento no formato DD/MM/AAAA.\nExemplo: 30/06/2024'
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

      await bot.sendMessage(
        chatId,
        `🚀 Fechamento iniciado!\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}\nCNPJ: ${cnpj}\nData: ${dataFechamentoChat}\n\nVocê será avisado aqui quando finalizar.`
      );

      fecharEstoque({
        empresa,
        filial,
        cnpj,
        dataFechamento: dataFechamentoApi
      })
        .then(async (result) => {
          await bot.sendMessage(
            chatId,
            result?.resposta || `✅ Fechamento finalizado!\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}`
          );
        })
        .catch(async (error) => {
          await bot.sendMessage(
            chatId,
            `❌ Erro no fechamento.\n\nEmpresa: ${empresa}\nFilial: ${filial} - ${nomeFilial}\nErro: ${error.response?.data?.message || error.message}`
          );
        });

      delete userState[chatId];
    }
  });
}

module.exports = { startBot };