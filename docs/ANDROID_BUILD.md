# App Android (APK) da Decode Analytics Academy

O app Android é o mesmo código do site, empacotado com Capacitor
(`appId: com.decodeanalytics.academy`, nome “Decode Analytics Academy”).
O conteúdo vai **dentro** do APK (build do Vite), não é o site carregado
numa moldura. Site e PWA não mudam.

## Gerar o APK de teste (um comando)

Pré-requisitos gratuitos: Node 22+, JDK 21, Android SDK (platform 36 +
build-tools 36) e Python 3 com Pillow (para ícone/splash).

```bash
npm ci
npm run android:apk
```

Isso roda: build do Vite → `cap sync android` → gera ícone/splash a partir
do ícone/logo reais (`scripts/gerar-icones-android.py`) → Gradle
`assembleDebug`. O APK sai em
`android/app/build/outputs/apk/debug/app-debug.apk`.

Os PNGs de ícone/splash e o `gradle-wrapper.jar` não ficam no GitHub
(binário); o script regenera os PNGs e o wrapper vem com o Gradle
instalado/`cap add android`. Se a pasta `android/` não existir, rode antes
`npx cap add android` e reaplique nome/deep link (ver AndroidManifest).

## Instalar fora da Play Store (Drive ou loja alternativa)

1. Suba o `.apk` no Google Drive (ou loja alternativa) e compartilhe o link.
2. No celular, baixar o arquivo e tocar para instalar. O Android pede para
   permitir “instalar apps desconhecidos” para o navegador/Drive — é o
   fluxo normal fora da Play Store.
3. Este APK é **de teste, assinado com chave debug**: serve para instalar e
   provar. Para distribuição séria, gerar uma chave de assinatura própria,
   guardar fora do repositório (perder a chave = não conseguir atualizar o
   app instalado) e gerar `assembleRelease` assinado. Nunca commitar chave
   nem senha.

## Atualização automática (sem Play Store)

- **Conteúdo e dados**: já vêm do Supabase — atualizam sozinhos, sem nova
  versão do app.
- **Interface (bundle web)**: OTA auto-hospedado, sem serviço pago. Ao abrir
  (e ao voltar ao primeiro plano), o app lê
  `https://decodeanalyticsacademy.linkpc.net/app-version.json`. Se
  `web.version` for maior que a do bundle atual e houver `web.bundleUrl`
  (zip do `dist/`), ele baixa e aplica na próxima abertura. Se o bundle
  novo não confirmar que abriu (`notifyAppReady` em
  `src/lib/native-app.ts`), o plugin volta sozinho para o anterior
  (rollback). Para publicar uma atualização de interface:
  1. `npm run build` e zipar o conteúdo de `dist/`;
  2. subir o zip num link público estável (ex.: GitHub Releases ou Drive
     com link direto);
  3. atualizar `public/app-version.json` (`web.version` maior +
     `web.bundleUrl`) e publicar o site — o manifesto novo passa a valer.
- **Parte nativa** (permissão/plugin novo): não existe atualização
  silenciosa de APK fora da Play Store — o Android exige confirmação do
  usuário. O app avisa dentro dele quando `native.version` do manifesto é
  maior que a instalada, com botão “Baixar” para `native.apkUrl` (link
  oficial do APK novo). A pessoa baixa e confirma a instalação por cima,
  sem perder login/dados.

## Login

- E-mail/senha e RA: funcionam direto no app (mesmo Supabase).
- Google: o Google bloqueia OAuth dentro de WebView, então o app abre o
  navegador do sistema e volta por deep link
  `com.decodeanalytics.academy://login-callback` (intent-filter no
  AndroidManifest + troca do código PKCE em `src/lib/native-app.ts`).
  **Passo único no painel do Supabase**: em Authentication → URL
  Configuration → Redirect URLs, adicionar
  `com.decodeanalytics.academy://login-callback`. Sem isso, o retorno do
  Google não completa (e-mail/senha e RA seguem funcionando).
- Recuperação de senha por e-mail continua abrindo o site oficial.

## Limitações honestas

- APK debug: qualquer pessoa com o arquivo instala; não é assinatura de
  loja. Atualização nativa é manual assistida (aviso + botão), nunca
  silenciosa.
- O bundle OTA troca só a interface; plugin/permissão nova exige APK novo.
- Offline: o que já foi aberto no aparelho segue as regras do app
  (apostilas abertas disponíveis); login, Ella e simulado precisam de
  internet, igual ao site.
