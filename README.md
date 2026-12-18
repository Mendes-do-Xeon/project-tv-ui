# Project TV UI

Central de mídia estilo **Google TV** para Windows com controle remoto pelo celular (PWA instantâneo + APK Android) e descoberta automática na rede.

## Instalação no Windows (estilo Steam — 1 arquivo `.exe`)
1. Baixe **`ProjectTVUI-Setup-v3.0.exe`** na aba **[Releases](https://github.com/Mendes-do-Xeon/project-tv-ui/releases/latest)**.
2. Dê dois cliques no instalador:
   - Se o **Windows SmartScreen** exibir *"O Windows protegeu o computador"* (comum em apps independentes sem certificado comercial pago), clique em **Mais informações → Executar assim mesmo**.
   - Permita a instalação (UAC), escolha a pasta de destino e clique em **Instalar**.
3. **Pronto!** O instalador já embute o **Node.js**, libera o **Firewall do Windows** automaticamente (portas `3740/TCP` e `3741/UDP`), cria os atalhos na Área de Trabalho e Menu Iniciar e já abre o **Project TV UI** com a nova tela de abertura cinematográfica.

## Controle Remoto no Celular (Samsung S24 Ultra / Android / iPhone)
### Opção 1 — Sem bloqueio de APK (Recomendado para S24 Ultra / One UI 8.5 / iPhone)
1. No **Project TV UI**, abra a engrenagem **⚙ Configurações** no canto superior direito.
2. Aponte a câmera do celular para o **QR Code** (mesma rede Wi-Fi).
3. No navegador do celular, toque em **"Adicionar à tela inicial"** / **"Instalar aplicativo"** — ele vira um app em tela cheia com ícone próprio, **sem nenhum bloqueio de APK ou Bloqueador Automático da Samsung**.

### Opção 2 — APK Android Nativo
- Baixe **`ProjectTV-Remote-v3.0.apk`** na aba Releases (em celulares Samsung com One UI 7/8+, pode ser necessário desativar temporariamente o *Bloqueador Automático* em *Configurações → Segurança e privacidade* para instalar APKs fora da Play Store).
