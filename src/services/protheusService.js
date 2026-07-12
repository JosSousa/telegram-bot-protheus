const axios = require('axios');
const { API_URL, API_USER, API_PASSWORD } = require('../config/env');

async function fecharEstoque({ empresa, filial, nomeFilial, cnpj, dataFechamento, usuarioProtheus }) {
  const response = await axios.post(
    API_URL,
    {
      filial: filial,
      nomeFilial: nomeFilial,
      cnpj: cnpj,
      datafechamento: dataFechamento, // YYYYMMDD
      usuarioProtheus: usuarioProtheus
    },
    {
      timeout: 3600000,
      headers: {
        tenantid: empresa
      },
      auth: {
        username: API_USER,
        password: API_PASSWORD
      }
    }
  );
  return response.data;
}

module.exports = { fecharEstoque };
