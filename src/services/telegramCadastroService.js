const axios = require('axios');
const {
  API_URL_TELEGRAM_USUARIO,
  API_URL_TELEGRAM_SOLICITA_CADASTRO,
  API_URL_TELEGRAM_VINCULA,
  API_USER,
  API_PASSWORD
} = require('../config/env');

function configApi(timeout = 10000) {
  return {
    timeout,
    auth: {
      username: API_USER,
      password: API_PASSWORD
    }
  };
}

function normalizarFuncionario(data) {
  const funcionario = Array.isArray(data) ? data[0] : data;

  if (!funcionario || funcionario.autorizado === false) {
    return null;
  }

  return {
    filial: funcionario.filial || funcionario.RA_FILIAL,
    matricula: funcionario.matricula || funcionario.RA_MAT,
    nome: funcionario.nome || funcionario.RA_NOME,
    email: funcionario.email || funcionario.RA_EMAIL,
    telegramId: funcionario.telegramId || funcionario.RA_XTELID,
    usuarioProtheus: funcionario.usuarioProtheus || funcionario.USR_CODIGO
  };
}

async function buscarFuncionarioPorTelegramId(telegramId) {
  if (!API_URL_TELEGRAM_USUARIO) {
    return null;
  }

  try {
    const response = await axios.post(
      API_URL_TELEGRAM_USUARIO,
      { telegramId: String(telegramId) },
      configApi()
    );

    return normalizarFuncionario(response.data);
  } catch (error) {
    if (error.response?.status === 404) {
      return null;
    }

    throw error;
  }
}

async function solicitarCodigoCadastro({ email, telegramId, codigo, nomeTelegram }) {
  if (!API_URL_TELEGRAM_SOLICITA_CADASTRO) {
    throw new Error('API_URL_TELEGRAM_SOLICITA_CADASTRO não configurada.');
  }

  const response = await axios.post(
    API_URL_TELEGRAM_SOLICITA_CADASTRO,
    {
      email,
      telegramId: String(telegramId),
      codigo,
      nomeTelegram
    },
    configApi()
  );

  return response.data;
}

async function vincularTelegramFuncionario({ email, telegramId }) {
  if (!API_URL_TELEGRAM_VINCULA) {
    throw new Error('API_URL_TELEGRAM_VINCULA não configurada.');
  }

  const response = await axios.post(
    API_URL_TELEGRAM_VINCULA,
    {
      email,
      telegramId: String(telegramId)
    },
    configApi()
  );

  if (response.data?.success === false) {
    throw new Error(response.data.message || 'Não foi possível vincular o Telegram ao funcionário.');
  }

  return response.data;
}

module.exports = {
  buscarFuncionarioPorTelegramId,
  solicitarCodigoCadastro,
  vincularTelegramFuncionario
};
