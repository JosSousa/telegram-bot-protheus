const TelegramBot = require('node-telegram-bot-api');
const { TELEGRAM_TOKEN } = require('../config/env');
const { fecharEstoque } = require('../services/protheusService');
const { listarEmpresas } = require('../services/empresaService');
const { listarFiliais } = require('../services/filialService');

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

const userState = {};

function formatarData(data) {
  if (!data || data.length !== 8) return 'Sem data';

  const ano = data.substring(0, 4);
  const mes = data.substring(4, 6);
  const dia = data.substring(6, 8);

  return `${dia}/${mes}/${ano}`;
}

function startBot() {

  // 🚀 START
  bot.onText(/\/start/, async (msg) => {
    const chatId = msg.chat.id;

    try {
      bot.sendMessage(chatId, '🔎 Buscando empresas...');

      const empresas = await listarEmpresas();

      if (!empresas || empresas.length === 0) {
        return bot.sendMessage(chatId, 'Nenhuma empresa encontrada.');
      }

      userState[chatId] = { step: 'ASK_EMPRESA' };

      const keyboard = empresas.map(emp => ([
        {
          text: `${emp.codigo} - ${emp.nome}`,
          callback_data: `EMPRESA_${emp.codigo}`
        }
      ]));

      bot.sendMessage(chatId, 'Selecione a empresa:', {
        reply_markup: {
          inline_keyboard: keyboard
        }
      });

    } catch (error) {
      bot.sendMessage(chatId, '❌ Erro ao buscar empresas');
    }
  });

  // 🔘 clique nos botões
  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const action = query.data;

    const state = userState[chatId];
    if (!state) return;

    // ❌ cancelar
    if (action === 'CANCELAR') {
      delete userState[chatId];
      bot.sendMessage(chatId, 'Operação cancelada.');
      return bot.answerCallbackQuery(query.id);
    }

    // 🏢 seleção da empresa → buscar filiais
    if (action.startsWith('EMPRESA_')) {
      const empresa = action.split('_')[1];

      state.empresa = empresa;
      state.step = 'ASK_FILIAL';

      bot.sendMessage(chatId, '🔎 Buscando filiais...');

      try {
        const filiais = await listarFiliais(empresa);

        if (!filiais || filiais.length === 0) {
          return bot.sendMessage(chatId, 'Nenhuma filial encontrada.');
        }

        const keyboard = filiais.map(f => {
          const dataFormatada = formatarData(f.ultimoFechamento);

          return [
            {
              text: `${f.codigo} - ${f.nome} (Último fechamento: ${dataFormatada})`,
              callback_data: `FILIAL_${f.codigo}`
            }
          ];
        });

        bot.sendMessage(chatId, 'Selecione a filial:', {
          reply_markup: {
            inline_keyboard: keyboard
          }
        });

      } catch (error) {
        bot.sendMessage(chatId, '❌ Erro ao buscar filiais');
      }

      return bot.answerCallbackQuery(query.id);
    }

    // 🏬 seleção da filial → confirmação
    if (action.startsWith('FILIAL_')) {
      const filial = action.split('_')[1];

      state.filial = filial;
      state.step = 'CONFIRM';

      bot.sendMessage(
        chatId,
        `Confirmar fechamento?\nEmpresa: ${state.empresa}\nFilial: ${filial}`,
        {
          reply_markup: {
            inline_keyboard: [
              [
                { text: '✅ Confirmar', callback_data: 'CONFIRMAR' },
                { text: '❌ Cancelar', callback_data: 'CANCELAR' }
              ]
            ]
          }
        }
      );

      return bot.answerCallbackQuery(query.id);
    }

    // ✅ confirmação final
    if (action === 'CONFIRMAR') {
      try {
        bot.sendMessage(chatId, '⏳ Processando...');

        const result = await fecharEstoque({
          empresa: state.empresa,
          filial: state.filial
        });

        bot.sendMessage(
          chatId,
          result?.resposta || '✅ Fechamento realizado com sucesso!'
        );

      } catch (error) {
        bot.sendMessage(chatId, '❌ Erro ao executar operação');
      }

      delete userState[chatId];
    }

    bot.answerCallbackQuery(query.id);
  });
}

module.exports = { startBot };