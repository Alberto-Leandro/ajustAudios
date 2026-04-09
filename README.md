Funções:

- Ajuste do volume em LUFS
- Conversão de wav para mp3 na saída
- Preenchimento de áudios curtos com silêncio até 0.4s
- Uso offline via Python + janela dedicada pywebview com backend Flask local

Execução:

1. Instale dependências Python no diretório principal:
   `pip install -r requirements.txt`
2. Inicie o app localmente:
   `python app.py`
3. Gere o executável Windows com PyInstaller:
   `pyinstaller --noconfirm AjusteAudios.spec`

Observação:

- O executável gerado estará em `dist/AjusteAudios/AjusteAudios.exe` ou `dist/AjusteAudios.exe`, dependendo da configuração local do PyInstaller.
- Os testes frontend continuam disponíveis via Jest (`npm test`).
- Ao iniciar `app.py`, a aplicação abre em janela dedicada do próprio app; o backend Flask continua local e não depende mais do navegador padrão.

Uso:

- Copie arquivos de áudio para `entrada/` ou utilize os botões `Entrada` e `Saída`.
- O app salva os arquivos convertidos na pasta escolhida pelo usuário.
- Valores de volume acima de 0 são permitidos e causarão distorção no áudio.
