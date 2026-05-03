require('dotenv').config({ path: "../api/" });

const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

const token = process.env.TELEGRAM_TOKEN;
const apiUrl = process.env.API_URL;

const bot = new TelegramBot(token, { polling: true });

// controla estado por usuário
const userState = {};

bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;

  userState[chatId] = { step: 'ASK_USER' };

  bot.sendMessage(chatId, 'Informe o usuário do Protheus:');
});

bot.on('message', async (msg) => {
  const chatId = msg.chat.id;
  const texto = msg.text;

  if (!texto || texto.startsWith('/')) return;

  const state = userState[chatId];

  if (!state) return;

  // 🔹 Etapa 1: usuário
  if (state.step === 'ASK_USER') {
    state.username = texto;
    state.step = 'ASK_PASSWORD';

    return bot.sendMessage(chatId, 'Informe a senha:');
  }

  // 🔹 Etapa 2: senha
  if (state.step === 'ASK_PASSWORD') {
    state.password = texto;
    state.step = 'CONFIRM';

    return bot.sendMessage(chatId, 'Confirma fechamento de estoque?', {
      reply_markup: {
        inline_keyboard: [
          [
            { text: '✅ Confirmar', callback_data: 'CONFIRMAR' },
            { text: '❌ Cancelar', callback_data: 'CANCELAR' }
          ]
        ]
      }
    });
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

  // ✅ confirmar
  if (action === 'CONFIRMAR') {
    try {
      bot.sendMessage(chatId, '⏳ Processando...');

      const response = await axios.post(
        'http://localhost:8181/rest/fechaestoquemv',
        {
          tenantid: "01"
        },
        {
          timeout: 5000,
          auth: {
            username: process.env.API_USER,
            password: process.env.API_PASSWORD
          }
        }
      );

      bot.sendMessage(
        chatId,
        response.data?.resposta || '✅ Fechamento realizado com sucesso!'
      );

    } catch (error) {
      console.log('--- ERRO DETALHADO ---');

      if (error.response) {
        console.log('Status:', error.response.status);
        console.log('Data:', error.response.data);
      } else if (error.request) {
        console.log('Sem resposta da API');
      } else {
        console.log('Erro geral:', error.message);
      }

      bot.sendMessage(chatId, '❌ Erro ao comunicar com o servidor');
    }

    // limpa estado depois da execução
    delete userState[chatId];
  }

  bot.answerCallbackQuery(query.id);
});