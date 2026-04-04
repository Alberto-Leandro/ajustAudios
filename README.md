Funções:

- Ajuste do volume em LUFS
- Conversão de wav para mp3 na saída
- Preenchimento de áudios curtos com silêncio até 0.4s
- Uso offline via Electron

Execução:

1. Instale dependências no diretório principal:
   `npm install`
2. Inicie o app localmente:
   `npm start`
3. Gere a versão unpacked para teste:
   `npm run build -- --dir`
4. Gere instaladores/portable:
   `npm run dist`

Observação:

- Não use `npm install build`; isso instala um pacote npm diferente e não gera o app.
- O executável gerado estará em `dist/win-unpacked/AjusteAudios.exe`.

Uso:

- Copie arquivos de áudio para `entrada/` ou utilize o botão "Pasta".
- O app salva os arquivos convertidos na pasta escolhida pelo usuário.
- Valores de volume acima de 0 são permitidos e causarão distorção no áudio.
