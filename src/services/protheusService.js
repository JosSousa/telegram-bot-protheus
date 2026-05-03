const axios = require('axios');
const { API_URL, API_USER, API_PASSWORD } = require('../config/env');

async function fecharEstoque({ empresa, filial,cnpj, dataFechamento }) {
  const response = await axios.post(
    API_URL,
    {
      filial: filial,
      cnpj: cnpj,
      datafechamento: dataFechamento // YYYYMMDD
    },
    {
      timeout: 5000,
      headers: {
        tenantid: empresa
      },
      auth: {
        username: API_USER,
        password: API_PASSWORD
      }
    }
  );
  console.log('filial', filial);
  console.log('dataFechamento', dataFechamento);
  return response.data;
}

module.exports = { fecharEstoque };