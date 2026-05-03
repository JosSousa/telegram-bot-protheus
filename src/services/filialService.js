const axios = require('axios');
const { API_URL_FILIAIS, API_USER, API_PASSWORD } = require('../config/env');

async function listarFiliais(empresa) {
  const response = await axios.get(API_URL_FILIAIS, {
    timeout: 5000,
    headers: {
      tenantid: empresa // 👈 ESSENCIAL
    },
    auth: {
      username: API_USER,
      password: API_PASSWORD
    }
  });

  const data = response.data.items || response.data.data || response.data;

  return data.map(filial => ({
    codigo: filial.codigo || filial.FILIAL,
    nome: filial.nome || filial.NOME,
    cnpj: filial.cnpj || filial.CNPJ,
    ultimoFechamento: filial.ultimoFechamento || filial.ULTIMO_FECHAMENTO
  }));
}

module.exports = { listarFiliais };