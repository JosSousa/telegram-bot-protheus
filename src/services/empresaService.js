const axios = require('axios');
const { API_URL_EMPRESAS, API_USER, API_PASSWORD } = require('../config/env');

// exemplo - ajuste para sua API real
async function listarEmpresas() {
  const response = await axios.get(API_URL_EMPRESAS,
      {
        timeout: 5000,
        auth: {
          username: API_USER,
          password: API_PASSWORD
        }
      }
    );
    
  return response.data; 
  // esperado:
  // [
  //   { codigo: "01", nome: "Empresa A" },
  //   { codigo: "02", nome: "Empresa B" }
  // ]
}

module.exports = { listarEmpresas };