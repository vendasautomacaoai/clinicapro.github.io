# ClínicaPro

Plataforma completa **White Label** de gestão médica e odontológica com site público institucional, portal do paciente, prontuário eletrônico (SOAP), odontograma interativo, financeiro, controle de equipe/membros e módulo automatizado de conformidade com a **LGPD**.

- Site oficial (GitHub Pages): **https://clinicapro.github.io/**
- Sistema desenvolvido por: **Synapse Automação**

## Principais Funcionalidades

- **Site Público Institucional (`/`)**: Apresentação da clínica, equipe médica configurável, especialidades, agendamento online com validação automática de consentimento LGPD e personalização em tempo real pelo painel administrativo.
- **Portal do Paciente (`/portal`)**: Acesso ao histórico de atendimentos, solicitações de agenda e aba **Privacidade & LGPD** para gerenciar consentimentos, revogações e exportação de dados pessoais.
- **Painel Administrativo & Clínico (`/paineladmin`)**:
  - Gestão de agenda, pacientes, prontuário eletrônico SOAP, prescrições, odontograma e faturamento.
  - Personalização completa da marca (**White Label** — alteração do nome da clínica reflete em todo o site e portal).
  - Gerenciamento de membros e permissões (desenvolvedor, médico, dentista, recepção, financeiro).
  - **Conformidade LGPD**: Captura automática de consentimento de dados pessoais e sensíveis de saúde, gestão da política de privacidade, logs de auditoria imutáveis e exportação de relatórios.

## Rotas Principais

| Rota | Descrição |
| --- | --- |
| `/` | Site público da clínica |
| `/portal` | Portal do paciente |
| `/paineladmin` | Tela de login e painel administrativo (também disponível em `/admin`, `/painel` e `#/paineladmin`) |

## Configuração Zero-Variável de Ambiente

O **ClínicaPro** funciona imediatamente após o clone ou publicação no GitHub Pages, sem exigir arquivos `.env` ou variáveis de ambiente obrigatórias:

- Na primeira execução (quando ainda não existem usuários cadastrados), ao acessar `/paineladmin`, o sistema exibe a tela de **Configuração Inicial** para criar a primeira conta de administrador/desenvolvedor diretamente pela interface.
- Em servidor Node.js, a chave de assinatura de sessão é gerada automaticamente com criptografia forte (`crypto.randomBytes`) e armazenada localmente em `data/.session-secret` (ignorado pelo `.gitignore`).
- Em hospedagem estática no **GitHub Pages (`https://clinicapro.github.io/`)**, o aplicativo detecta automaticamente a ausência de servidor `/api` e ativa a persistência local no navegador junto com o suporte de roteamento SPA (`dist/404.html` e `dist/.nojekyll`).

## Publicação Automática no GitHub Pages

O repositório já inclui o workflow `.github/workflows/deploy.yml` configurado com suporte automático tanto para domínio raiz (`https://<usuario>.github.io/`) quanto para subdiretório (`https://<usuario>.github.io/<repositorio>/`):

1. Envie o código para a branch `main` (ou `master`).
2. No GitHub, acesse **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions** (não use *Deploy from a branch*, pois o código-fonte precisa ser compilado pelo Vite).
3. A cada `git push`, o GitHub Actions compila o projeto (`npm run build`) com o `base_path` correto e publica a pasta `dist/` automaticamente.

## Como Executar Localmente ou em Servidor Node.js

Pré-requisito: **Node.js 22+** (com `npm`).

```bash
# 1. Instalar dependências
npm install

# 2. Modo desenvolvimento (Vite + Express integrados na porta 3000)
npm run dev

# 3. Build de produção + execução
npm run build
npm start
```

### Scripts Disponíveis

- `npm run dev`: Inicia o servidor de desenvolvimento na porta `3000`.
- `npm run build`: Gera o bundle de produção em `dist/` (incluindo `404.html`, `.nojekyll` e assets).
- `npm start`: Executa o servidor de produção (`node server.ts`).
- `npm run lint`: Verifica tipos TypeScript com `tsc --noEmit`.

## Variáveis Opcionais

Nenhuma variável é obrigatória. Caso deseje personalizar em servidor Node.js:

- `PORT`: Porta HTTP do servidor (padrão: `3000`).
- `GEMINI_API_KEY`: Opcional; ativa recursos opcionais de assistência clínica com IA. Quando não informada, o preenchimento manual do prontuário funciona normalmente sem avisos bloqueantes.

## Segurança & GitHub

- `.gitignore` exclui `node_modules/`, `dist/`, `.env*` (preservando `.env.example`) e `data/` (protegendo dados locais de pacientes e segredos de sessão).
- Senhas são armazenadas com hash salgado por usuário.
- Logs de auditoria registram alterações clínicas, acessos e eventos LGPD.
