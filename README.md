# Decode Analytics Academy

[![CI](https://github.com/Kaiqueaurelio/decodeanalyticsacademy/actions/workflows/ci.yml/badge.svg)](https://github.com/Kaiqueaurelio/decodeanalyticsacademy/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)

Plataforma acadêmica voltada a estudantes de Ciência da Computação, Sistemas de Informação e Engenharia de Computação. Este repositório contém a aplicação web e sua configuração de backend e dados.

## Tecnologias

- React, TypeScript e Vite
- Supabase para os serviços de backend usados pela aplicação
- Vitest para testes automatizados
- ESLint para análise estática
- Capacitor para os alvos móveis configurados no projeto

## Executar localmente

Requisitos: Node.js 22.x e npm.

```bash
npm ci
npm run dev
```

Para abrir uma versão de produção local:

```bash
npm run build
npm run preview
```

## Qualidade

Os comandos disponíveis incluem:

```bash
npm run lint
npm test
npm run test:security
```

O GitHub Actions valida tipos, executa os testes e gera o bundle de produção em pushes e pull requests direcionados às branches configuradas no workflow.

## Organização

```text
src/                    Aplicação React e componentes
src/test/               Testes automatizados
supabase/               Configuração e recursos do backend
docs/                   Documentação e notas do projeto
.github/workflows/      Validação contínua
```

## Configuração

Use o arquivo .env.example como referência para variáveis locais. Nunca inclua tokens, senhas ou chaves privadas em commits. Configure segredos de produção no ambiente de deploy.

## Integração MCP

O servidor MCP usa `@lovable.dev/mcp-js`, inclusive em uma função Supabase gerada. Essa biblioteca é uma dependência ativa do recurso MCP; removê-la exige migrar a implementação e regenerar/validar a função antes de excluir os pacotes.
