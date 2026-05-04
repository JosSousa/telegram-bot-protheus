# 🤖 Telegram Bot – Fechamento de Estoque (Protheus)

Bot desenvolvido em Node.js para automatizar o processo de **fechamento de estoque no Protheus**, permitindo que usuários autorizados executem a rotina diretamente pelo Telegram de forma segura e controlada.

---

# 🚀 Funcionalidades

- 🔐 Controle de acesso por usuário Telegram
- 🏢 Listagem de empresas via API
- 🏬 Listagem de filiais por empresa
- 📊 Exibição do último fechamento realizado
- 📅 Sugestão automática do próximo fechamento
- ✏️ Permite digitar data manual
- 🧾 Exibição de CNPJ da filial para validação
- ⚡ Execução assíncrona (não trava o bot)
- 🔔 Notificação automática ao finalizar processo
- 🛡️ Tratamento de erros e logs

---

# 🧠 Fluxo do Bot

/start
   ↓
Seleciona Empresa
   ↓
Seleciona Filial
   ↓
Visualiza:
   - CNPJ
   - Último fechamento
   - Próximo fechamento sugerido
   ↓
Confirma ou altera data
   ↓
Dispara fechamento (assíncrono)
   ↓
Recebe notificação no mesmo chat ao finalizar

---

# 📁 Estrutura do Projeto

src/
 ├── bot/
 │    └── bot.js
 ├── services/
 │    ├── protheusService.js
 │    ├── empresaService.js
 │    └── filialService.js
 ├── config/
 │    ├── env.js
 │    └── db.js (opcional futuro)
 └── index.js

.env
.gitignore
package.json

---

# ⚙️ Configuração do Ambiente

## 📌 1. Criar arquivo `.env`

# Token do bot Telegram
TELEGRAM_TOKEN=SEU_TOKEN_AQUI

# IDs autorizados (separados por vírgula)
TELEGRAM_ALLOWED_USERS=123456789,987654321

# API Protheus - Fechamento
API_URL=http://localhost:8181/rest/fechaestoquemv

# API Protheus - Empresas
API_URL_EMPRESAS=http://localhost:8181/rest/empresas

# API Protheus - Filiais
API_URL_FILIAIS=http://localhost:8181/rest/listafiliais

# Credenciais da API
API_USER=usuario
API_PASSWORD=senha

---

# 🔐 Variáveis de Ambiente (Explicação)

| Variável | Descrição |
|--------|----------|
| TELEGRAM_TOKEN | Token do bot criado no BotFather |
| TELEGRAM_ALLOWED_USERS | IDs do Telegram autorizados a usar o bot |
| API_URL | Endpoint de fechamento de estoque |
| API_URL_EMPRESAS | Endpoint para listar empresas |
| API_URL_FILIAIS | Endpoint para listar filiais |
| API_USER | Usuário de autenticação da API |
| API_PASSWORD | Senha da API |

---

# ▶️ Como executar

npm install
node src/index.js

---

# 💬 Comandos do Bot

| Comando | Função |
|--------|-------|
| /start | Inicia o fluxo |
| /me | Retorna seu ID do Telegram |

---

# 🔗 Integração com Protheus

## 📌 Headers utilizados

tenantid: <empresa>
filial: <filial>
cnpj: <cnpj>
datafechamento: <YYYYMMDD>

---

## 📌 Body enviado

{}

---

# ⚡ Execução Assíncrona

O fechamento é executado em **background**, permitindo:

- iniciar múltiplos processos
- não travar o bot
- notificar o usuário ao finalizar

---

# 🧾 Exemplo de resposta no chat

🚀 Fechamento iniciado!

Empresa: 01
Filial: 01 - Matriz
CNPJ: 12345678000199
Data: 30/06/2024

Você será avisado quando finalizar.

---

# 🔔 Notificação final

✅ Fechamento finalizado com sucesso!

ou

❌ Erro no fechamento.

---

# 🛡️ Segurança

- Apenas usuários autorizados podem executar ações
- Token e credenciais protegidos via `.env`
- `.env` não versionado (gitignore)

---

# 📌 Boas práticas aplicadas

- Separação por camadas (bot / services)
- Uso de async/await
- Execução assíncrona controlada
- Validação de dados
- Logging de erros
- Código escalável

---

# 🚀 Melhorias futuras

- 📊 Consulta de status de fechamento
- 📜 Histórico de execuções
- 👥 Controle de usuários via banco (SRA Protheus)
- 🔐 Perfis de acesso (admin / operador)
- 📦 Uso de fila (Redis / Bull)
- 🐳 Dockerização
- 🌐 Deploy em servidor

---

# 👨‍💻 Autor

Projeto desenvolvido para automação de processos no Protheus via Telegram.

---

# 📄 Licença

Uso interno / corporativo.
