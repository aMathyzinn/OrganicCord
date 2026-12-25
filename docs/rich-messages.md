# Components V2 e stickers

O recebimento pelo Gateway preserva a mensagem original. As respostas REST passam
pelo DTO `DiscordMessage` em Rust, que também preserva `components`, `flags`,
`application_id`, `sticker_items`, `stickers` e mensagens citadas.

## Exibição

- `MessageComponentsRenderer` percorre layouts, conteúdo e controles aninhados.
  Renderiza Action Row, Section, Text Display, Thumbnail, Media Gallery, File,
  Separator e Container; mantém os botões e menus existentes.
- A flag `IS_COMPONENTS_V2` impede a duplicação de anexos fora do layout. Mídias
  usam referências por nome ou ID, preservando os parâmetros das URLs assinadas.
- Conteúdo desconhecido ou mídia indisponível recebe uma indicação visível.
- `messageSummary` produz prévias para respostas, notificações, busca, fixadas e
  caixa de entrada. Containers marcados como spoiler não revelam seu texto nas
  prévias. A cópia do texto continua preservando o Markdown.
- Stickers PNG/APNG usam o CDN; GIF usa `media.discordapp.net`; Lottie usa o player
  canvas light, carregado sob demanda e sem execução de expressões. O JSON vem
  de um comando nativo com host fixo, limite de tamanho e timeout, sem credenciais
  enviadas ao CDN. Imagens incorporadas são aceitas; referências externas dentro
  de animações são recusadas.
- As imagens carregam perto da área visível. Players Lottie são destruídos fora
  dela. A preferência por movimento reduzido mostra um quadro estático.

## Catálogos e envio

`stickerStore` mantém os catálogos separados por conta e servidor. O seletor busca
um servidor ou os pacotes oficiais por vez, com pesquisa local, estados de
carregamento, vazio, erro e nova tentativa. `GUILD_STICKERS_UPDATE` substitui o
catálogo, inclusive quando vazio; uma resposta REST antiga não pode sobrescrever
um evento mais recente.

O editor permite selecionar um sticker, visualizar e remover a seleção e enviar
com texto, resposta ou anexo. O contrato aceita até três IDs distintos; a interface
seleciona um por mensagem. Texto, anexo e sticker são limpos após sucesso. Uma falha
preserva o rascunho; mudar de conversa desmonta o editor anterior.

O campo `sticker_ids` percorre editor → área de chat/DM → store → ponte Tauri →
Create Message, também no transporte binário de anexos. IDs inválidos, repetidos
ou acima do limite são rejeitados na camada nativa. A confirmação REST e o evento
do Gateway convergem pelo ID da mensagem.

Stickers do próprio servidor dispensam Nitro. Stickers externos consideram Nitro,
Nitro Basic, disponibilidade e a permissão `USE_EXTERNAL_STICKERS`. Quando os dados
de assinatura não estão disponíveis, a API decide a elegibilidade. Pacotes
oficiais não são tratados como stickers personalizados de outro servidor.

## Verificação

- `npm run type-check`, `npm run lint`, `npm test`, `npm run build`.
- `cargo check` e `cargo test --lib`, dentro de `src-tauri`.
- `npm run test:browser`: casos de layout V2, spoilers, anexos sem duplicação,
  formatos de sticker, envio sem texto, falha/reenvio, navegação e catálogo vazio.
  Os testes de navegador usam mensagens e respostas simuladas, sem enviar conteúdo
  para contas reais. Não substituem a validação de envio com o aplicativo conectado
  ao Discord nem comprovam a decodificação de todos os arquivos reais de stickers.

Referências oficiais:

- https://docs.discord.com/developers/components/reference
- https://docs.discord.com/developers/resources/sticker
- https://docs.discord.com/developers/resources/message#create-message
- https://docs.discord.com/developers/reference#image-formatting
- https://support.discord.com/hc/en-us/articles/115000435108-What-are-Nitro-Nitro-Basic
