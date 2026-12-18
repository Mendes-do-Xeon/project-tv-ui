# Project TV UI

Central de mídia estilo **Google TV** para Windows com controle remoto Android (APK) via Wi-Fi / USB e descoberta automática na rede.

## O que está incluído
- **`ProjectTVUI.exe`**: aplicativo nativo Windows (WebView2 com DRM PlayReady oficial, tela cheia sem bordas, ícone único agrupado na barra de tarefas e zero janela de CMD).
- **Interface Google TV**: Hero cinematográfico em HD, abas `Início`, `Filmes`, `Séries`, `Apps`, ícones circulares oficiais (Netflix, YouTube Modo TV 4K, Disney+, Prime Video, Max, Spotify), busca por voz, gaveta lateral de Configurações (`⚙`), papel de parede (foto ou vídeo), botão `+` para adicionar apps (Stremio, Crunchyroll, Globoplay, Twitch, etc.) e Versículo Bíblico Diário.
- **`ProjectTV-Remote-v2.0.apk`**: controle remoto Android com descoberta automática via UDP (porta `3741`), D-Pad, Voltar, Home, Exit, Play/Pause, `-10s/+10s`, volume real do Windows (inclusive pelos botões físicos do celular), touchpad, teclado remoto e busca por voz nativa do Android (`🎙`).

## Como usar em outro PC (Windows)
1. Baixe **`Project-TV-UI-Windows-v2.0.zip`** na aba **Releases** e extraia em qualquer pasta.
2. Certifique-se de ter o **Node.js** instalado no PC.
3. Abra **`ProjectTVUI.exe`** (você pode fixá-lo na barra de tarefas ou criar um atalho na Área de Trabalho; `F11` alterna tela cheia/janela).
4. Se o Windows Firewall bloquear o celular na rede Wi-Fi, execute **`permitir-rede-local.bat`** como administrador.
5. Instale **`ProjectTV-Remote-v2.0.apk`** no celular Android (ou escaneie o QR Code em `⚙ Configurações`) na mesma rede Wi-Fi.
