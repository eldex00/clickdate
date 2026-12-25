# ClickDate — Controle de Data Crítica

ClickDate — aplicativo de controle de datas críticas.

Aplicativo web/PWA para registrar listas de produtos e acompanhar vencimentos. A versão atual funciona sem conta e guarda listas e catálogo EAN no armazenamento local do navegador.

## Executar no Replit

1. Importe ou faça upload desta pasta no Replit.
2. Execute `npm start` (ou clique em **Run**; o arquivo `.replit` já configura o comando).
3. Abra a URL fornecida pelo Replit. Para instalar no Android, use o menu do navegador ou o botão **Instalar** quando aparecer.

Não há dependências npm externas. Para rodar os testes: `npm test`.

## Publicar no GitHub Pages

O workflow em `.github/workflows/pages.yml` publica automaticamente o conteúdo estático quando há push na branch `main`. Ative **Settings → Pages → Build and deployment → Source: GitHub Actions** no repositório. Depois que o workflow terminar, o site estará em `https://eldex00.github.io/clickdate/`.

## Recursos disponíveis

- Criar, editar, pesquisar, duplicar e excluir listas, com salvamento automático/local.
- Cadastro individual e importação em lote com prévia editável e validação. Formato esperado: descrição, EAN, quantidade, preço, vencimento e rebaixa, separados por tabulação, `;` ou `,`.
- Catálogo local por EAN, câmera quando `BarcodeDetector` estiver disponível, entrada manual e confirmação sonora.
- Faixas de vencimento, ordenação, domingos, indicadores e rebaixas.
- Relatório para impressão/PDF e imagem PNG com cores de vencimento.
- Manifest PWA e cache básico dos arquivos do aplicativo.
- Instalação no Android pelo Chrome: abra a URL publicada e escolha **Instalar app** no menu do navegador (ou use o botão **Instalar** quando aparecer).

## Limitações e decisões pendentes

- Os dados ficam somente no navegador/dispositivo atual; limpar dados do navegador pode apagá-los. Não existe conta, sincronização ou recuperação em nuvem.
- Leitura de código depende do suporte do navegador e de permissão de câmera em contexto seguro (HTTPS); digitação manual continua disponível.
- A margem é informativa. O aplicativo não calcula preço sugerido, pois a regra comercial ainda precisa ser definida.
- Mercado Pago, planos, administração de equipes e APK não estão implementados nem ativos.
- Compartilhamento nativo depende do navegador; quando indisponível, a imagem pode ser baixada. PDF usa a opção de impressão/salvar em PDF do navegador.

Consulte [PROMPT.md](./PROMPT.md) para a especificação de reconstrução do produto.
