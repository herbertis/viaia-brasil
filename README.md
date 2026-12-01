# ViaIA Brasil — Assistente Inteligente de Viagens Nacionais

> **Produção ativa (Cloudflare Workers Edge):** [https://via.ia-brasil.workers.dev/](https://via.ia-brasil.workers.dev/)  
> **Painel Administrativo Corporativo (acesso restrito):** `https://via.ia-brasil.workers.dev/painel`  
> **Documentação Executiva em PDF:** [`ViaIA-Resumo-Executivo-Projeto.pdf`](./ViaIA-Resumo-Executivo-Projeto.pdf)

A **ViaIA Brasil** é uma plataforma conversacional full-stack (**React 19 + TypeScript + Vite 8 + Backend Proxy Node.js/Serverless**) criada pelo **Grupo 03** para planejar viagens **exclusivamente dentro do Brasil** em uma única conversa fluida por **texto ou voz**.

---

## Principais Funcionalidades

### 1. Planejamento Completo em Uma Única Conversa (Exclusivo Brasil)
- **Trava de Escopo Nacional em 3 camadas**: bloqueia automaticamente rotas internacionais no front-end (`src/services/aiAgent.ts`), no orquestrador de IA (`server/services/aiOrchestrator.ts`) e no agregador de voos (`server/services/flightAggregator.ts`), mantendo foco 100% em destinos brasileiros em reais (BRL).
- **74 aeroportos comerciais em todos os 27 estados (ANAC)**: capitais e polos regionais do interior, cobrindo **LATAM**, **GOL**, **Azul**, **Azul Conecta** e **Abaeté** (com **VOEPASS 2Z** sinalizada como encerrada conforme ANAC 2025).
- **Zero dados fictícios**: tarifas reais via **Google Flights Live (`tfs`)**, **SerpApi**, **SearchApi.io** e **Travelpayouts Aviasales v3**, com horários reais (`HH:MM`), conexões e `LiveFlightSearchCard` com **deep-links oficiais pré-preenchidos** (LATAM, GOL, Azul, Google Flights, Kayak BR e Skyscanner BR).
- **Estúdio Interativo no Chat**:
  - **Mapa real com GPS e Satélite** (`Leaflet + Esri ArcGIS` — Street, Dark Canvas e Satélite, 100% gratuito sem API key).
  - **Mapa de Assentos por Companhia** (`SeatAdvisorMap` travado à aeronave/companhia do voo selecionado: LATAM A320neo, GOL 737 MAX 8 e Azul Embraer E195-E2).
  - **Fotos HD reais** para todas as 74 cidades via **Wikimedia Commons** + galeria editorial.
  - **Restaurantes, bares e passeios reais** via **Photon OSM / Overpass API**, **clima ao vivo de 5 dias** via **Open-Meteo**, estimativa **Voo + Hotel** e orientações de segurança.

### 2. Experiência Visual, Mobile-First & Acessibilidade Universal (WCAG AAA)
- **Home Tecnológica**: campo gravitacional de partículas em `<canvas>` estilo Google Antigravity + globo terrestre holográfico giratório com órbitas de avião, carro e navio ao redor da marca ViaIA.
- **Menu Vertical Esquerdo estilo ChatGPT / Gemini**: barra retrátil no desktop (`>= 960px`) e drawer `<dialog>` top-layer determinístico com gesto de arrastar no mobile (`< 960px`), com zero overflow horizontal em `360px–430px`.
- **Acessibilidade e Inclusão**:
  - **Microfone por voz (`pt-BR`)** na barra de busca (Web Speech API, atalho `Alt + M`).
  - **Leitura em voz alta (TTS `pt-BR`)** em cada resposta da IA + modo de leitura automática.
  - **Central de Acessibilidade**: tamanho do texto (`100% / 115% / 130%`), **Alto Contraste WCAG AAA**, espaçamento facilitado para leitura (dislexia/baixa visão), redução de animações, *skip link* por teclado (`Tab`) e alvos de toque ampliados.
- **LGPD & Privacidade**: banner compacto de cookies (`viaia_consent`, `SameSite=Lax`) sem *dark patterns* + página dedicada `/privacidade` com limpeza de dados locais em 1 clique.

### 3. Autenticação, Modelo Freemium (3 Planos) & Painel Admin Corporativo (`/painel`)
- **Login & Cadastro**: e-mail e senha (com suporte a autofill/gerenciadores de senha e recuperação) + conexão com **Google** e **GitHub**.
- **3 Planos em `/planos`** (Mensal ou Anual com 20% de desconto) com regras diárias de proteção das APIs e IAs gratuitas:
  - **ViaIA Grátis (`R$ 0/mês`)**: `5` mensagens IA/dia · `2` buscas ao vivo/dia · até `2` passageiros (com bloqueio automático e alerta de upgrade ao atingir o limite).
  - **ViaIA Plus (`R$ 19,90/mês`)**: `40` mensagens IA/dia · `15` buscas ao vivo/dia · até `4` passageiros.
  - **ViaIA Pro & Família (`R$ 39,90/mês`)**: `150` mensagens IA/dia · `50` buscas ao vivo/dia · até `6` passageiros.
- **Painel Admin Restrito (`/painel`)**: oculto do menu comum e protegido por autenticação corporativa, permitindo controlar assinaturas dos cadastrados, trocar planos em tempo real, bloquear/liberar contas, zerar ou simular limites e editar as cotas globais por plano.

---

## Arquitetura & Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend (SPA)** | React 19, TypeScript 7, Vite 8, CSS3 (Custom Properties + `@container`), Lucide React |
| **Mapas & Dados Abertos** | Leaflet 1.9, Esri ArcGIS Tiles, Open-Meteo, Wikimedia Commons, Photon OSM, Overpass API |
| **Orquestração Multi-IA** | 1º **Google Gemini**, 2º **Groq Cloud**, 3º **Cloudflare Workers AI** (Llama 3.3 70B), 4º **NLU PT-BR** |
| **Voos Reais Brasil** | Google Flights Live (`tfs`), SerpApi, SearchApi.io, Travelpayouts Aviasales Data API v3 |
| **Backend & Edge** | **100% Cloudflare Workers** (`worker/index.ts` + `wrangler.jsonc` + Static Assets + `/api/*`) |
| **Qualidade** | `tsc -b` + `Oxlint` (0 erros e 0 avisos) |

---

## Como Rodar o Projeto na Sua Máquina

### Pré-requisitos
- **Node.js 22+** (recomendado LTS) e **npm 10+**
- Navegador moderno (Chrome, Edge, Safari ou Firefox)

### Passo a passo

1. **Clone o repositório e acesse a pasta do projeto:**
   ```bash
   git clone <URL-DO-SEU-REPOSITORIO-GITHUB>
   cd viaia-brasil
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Configure as variáveis de ambiente (opcional, mas recomendado para IA e voos ao vivo):**
   Copie o arquivo de exemplo `.env.example` para `.env`:
   ```bash
   cp .env.example .env
   ```
   Abra o arquivo `.env` (que está no `.gitignore` e **nunca** deve ser enviado ao Git) e preencha suas chaves gratuitas (sem cartão de crédito):
   ```env
   # 1. Provedores de IA (gratuitos)
   GEMINI_API_KEY=sua_chave_google_ai_studio
   GEMINI_MODEL=gemini-3.8-flash

   GROQ_API_KEY=sua_chave_groq_opcional
   GROQ_MODEL=openai/gpt-oss-120b

   # 2. APIs de voos reais (opcionais — Google Flights Live, mapas, fotos e clima já funcionam sem chave)
   SERPAPI_API_KEY=sua_chave_serpapi
   SEARCHAPI_API_KEY=sua_chave_searchapi
   TRAVELPAYOUTS_API_TOKEN=seu_token_travelpayouts
   ```
   > Mesmo sem nenhuma chave no `.env`, o projeto já funciona localmente com o motor NLU PT-BR, mapa real Leaflet/Esri, fotos Wikimedia, clima ao vivo Open-Meteo e deep-links pré-preenchidos das companhias brasileiras.

4. **Inicie o servidor de desenvolvimento (Frontend + API Backend juntos):**
   ```bash
   npm run dev
   ```
   O terminal exibirá os endereços de acesso:
   - **No computador:** `http://localhost:5173/`
   - **No celular (mesma rede Wi-Fi):** `http://<SEU-IP-LOCAL>:5173/`

### Outros comandos úteis

```bash
# Verificar tipagem TypeScript e gerar build de produção (pasta dist/)
npm run build

# Rodar linter estático (Oxlint)
npm run lint

# Rodar servidor Node.js standalone de produção após o build
npm run start:server

# Publicar frontend + API nativa no Cloudflare Workers (https://via.ia-brasil.workers.dev/)
npx wrangler login
npm run deploy:cloudflare
```

---

## Rotas Principais da Aplicação

- `/` — Tela inicial conversacional (texto e microfone por voz)
- `/planos` — Página de assinatura de planos (**Grátis**, **ViaIA Plus** e **ViaIA Pro & Família**)
- `/privacidade` — Política de Privacidade (LGPD) e controle de limpeza de dados locais
- `/painel` — Painel Administrativo Corporativo restrito (assinaturas e limites por plano)

---

## Estrutura de Pastas

```text
.
├── index.html                        # HTML base + tema inicial sem flash
├── src/
│   ├── App.tsx                       # Roteamento SPA, chat, voz, TTS, trava Brasil e cotas
│   ├── index.css                     # Design system Light/Dark, High Contrast AAA e mobile-first
│   ├── components/                   # Globo ViaIA, Canvas Antigravity, Drawer, Auth, Planos, Admin,
│   │                                 # Acessibilidade, Cookies, Privacidade, Mapas, Assentos e Voos
│   ├── data/                         # 74 aeroportos ANAC (brazilAviation.ts), assentos e visuais
│   └── services/                     # aiAgent, apiClient, accountService, quotaService,
│                                     # accessibilityService, cookieService
├── server/
│   ├── router.ts                     # Roteador REST unificado (/api/*)
│   ├── apiPlugin.ts                  # Middleware de API integrado ao Vite dev server
│   ├── standalone.ts                 # Servidor Node.js standalone de produção
│   └── services/                     # aiOrchestrator, flightAggregator, destinationBundleService
├── worker/index.ts                   # Entrypoint nativo Cloudflare Workers (/api/* + Static Assets + Workers AI)
├── wrangler.jsonc                    # Configuração oficial de deploy na Cloudflare
├── public/                           # Favicon SVG e fotos editoriais
└── ViaIA-Resumo-Executivo-Projeto.pdf
```

---

## Equipe — Grupo 03

Desenvolvido em ordem alfabética por:

**Armando · Darlan · Guilherme · Herbert · João Vitor · Maira · Ully**
