const axios = require('axios');
const { API_URL, API_USER, API_PASSWORD } = require('../config/env');


async function fecharEstoque({ empresa }) {
  const response = await axios.post(
    API_URL,
    { 
        tenantid: empresa,
        filial: filial 
    },
    {
      timeout: 5000,
      auth: {
        username: API_USER,
        password: API_PASSWORD
      }
    }
  );

  return response.data;
}

module.exports = { fecharEstoque };