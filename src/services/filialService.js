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
    codigo: filial.codigo || filial.cod_filial || filial.FILIAL || filial.COD_FILIAL,
    nome: filial.nome || filial.filial || filial.NOME || filial.FILIAL,
    cnpj: filial.cnpj || filial.CNPJ,
    ultimoFechamento: filial.ultimoFechamento || filial.data_ultimo_fechamento || filial.ULTIMO_FECHAMENTO || filial.DATA_ULTIMO_FECHAMENTO
  }));
}

module.exports = { listarFiliais };
