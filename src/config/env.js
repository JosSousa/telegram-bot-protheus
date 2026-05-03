require('dotenv').config({ path: __dirname + '/../../.env' });

module.exports = {
  TELEGRAM_TOKEN: process.env.TELEGRAM_TOKEN,
  API_URL: process.env.API_URL,
  API_URL_EMPRESAS: process.env.API_URL_EMPRESAS,
  API_URL_FILIAIS: process.env.API_URL_FILIAIS,
  API_USER: process.env.API_USER,
  API_PASSWORD: process.env.API_PASSWORD,

  TELEGRAM_ALLOWED_USERS: process.env.TELEGRAM_ALLOWED_USERS
    ? process.env.TELEGRAM_ALLOWED_USERS.split(',').map(id => Number(id.trim()))
    : []
};