# Mapa de cobertura e filtros da galeria

## Conteúdo e escopo

A página inicial oferece um mapa de cobertura e filtros na galeria de operações. O restante do layout, incluindo a abertura do site, permanece como aprovado.

A seção mostra sempre o mapa do Nordeste, uma imagem pronta entregue pelo cliente (`assets/img/mapa-nordeste-caucaia-estados.png`). Desde 27/12/2026 não há abas nem mapa desenhado em SVG: os nove estados aparecem como selos, e o bloco "Demais regiões · Sob consulta" leva ao WhatsApp do comercial.

A base geográfica do mapa é do IBGE, com crédito abaixo da legenda.

## Galeria

As categorias são definidas em `data-gallery-categories` em cada figura de `index.html`:

| Foto | Categorias |
| --- | --- |
| Transporte de bobinas | Transporte |
| Carregamento de container | Terminal |
| Armazenagem de granéis | Armazenagem |
| Amplo armazém fechado | Armazenagem e Terminal |
| Espaço para Depot de containers | Armazenagem e Terminal |
| Carregamentos portuários | Transporte |

A mesma foto pode aparecer em categorias diferentes; os totais de categorias não devem ser somados. São seis fotos únicas. Contagens, visibilidade e tamanho das imagens são atualizados pelo script. Quando o filtro exibe duas fotos em computador, a grade usa duas colunas e solicita imagens adequadas à largura maior.

`js/interactions.js` recria miniaturas, contador e navegação da foto ampliada a partir da seleção atual. Fechar a ampliação devolve o foco à foto de origem. A navegação anterior/próxima não inclui fotos ocultas pelo filtro.

## Implementação e manutenção

- `css/explore.css` e `js/explore.js` são exclusivos da página inicial.
- `js/main.js` não reaplica a animação de entrada em cartões já controlados pelos filtros.
- As transições usam recursos nativos do navegador e respeitam `prefers-reduced-motion`. O contorno do mapa aparece uma vez; não há movimento contínuo.
- Sem JavaScript, o mapa e as informações permanecem visíveis e a galeria mostra as seis fotos com seus links originais. Os controles dependentes do script ficam ocultos.
- Após editar o mapa ou os elementos compartilhados, executar:

```sh
node scripts/build-service-pages.js
```

Os arquivos HTML gerados são versionados; a publicação não exige etapa de build. Atualizar as versões das URLs de CSS/JS quando alterar os arquivos.

## Validação realizada

Navegador Edge/Chromium nas larguras 320, 390, 768, 1024, 1440 e 1920 pixels; inspeção visual de computador, tablet e celular; navegação por teclado no mapa e nos filtros; preservação do formulário; categorias com 6/2/3/3 fotos; navegação e miniaturas da ampliação por categoria; alternância rápida dos filtros; preferência por movimento reduzido; fallback sem JavaScript; ausência de carregamento antecipado do módulo 3D. A abertura da página foi comparada com a versão anterior e não mudou.
