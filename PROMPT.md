# Prompt para reconstruir o ClickDate

Crie um aplicativo web completo, funcional e exportável para o Replit chamado **ClickDate — Controle de Data Crítica**. Entregue o código-fonte organizado, instruções para executar e publicar e testes das regras principais. Não entregue somente um protótipo visual: botões, formulários, persistência e exportações devem funcionar.

## Objetivo e usuários

O ClickDate ajuda promotores de vendas, repositores, supervisores e supermercados a registrar produtos com vencimento próximo, priorizar a venda e compartilhar relatórios. A interface deve ser em português do Brasil, responsiva, acessível, rápida e utilizável com uma mão em celulares.

## Identidade visual

- Nome e subtítulo: **ClickDate — Controle de Data Crítica**.
- Identidade profissional com roxo e dourado; logotipo de calendário com marca de confirmação.
- Exibir a identidade na abertura, cabeçalho e relatórios; criar ícone instalável.
- Botões grandes, bom contraste, rótulos visíveis e estados de foco.

## Listas e produtos

- Uma lista contém loja, mês, promotor, empresa, data-base e margem editável que inicia em 30%.
- Um produto contém descrição, EAN, quantidade, preço unitário, vencimento e rebaixa (sim/não).
- Calcular dias restantes a partir da data-base e valor total como quantidade × preço unitário. Identificar produtos já vencidos separadamente.
- Permitir criar, abrir, editar, duplicar e excluir listas com confirmação. Salvar automaticamente e oferecer “Salvar lista atual”. Ao reabrir o app, recuperar as listas.
- Pesquisar listas por loja, empresa, promotor e data.
- Adicionar produtos individualmente ou colar lotes separados por tabulação, ponto e vírgula ou vírgula. Exibir prévia validável/corrigível antes de incluir os itens sem apagar os existentes.
- Validar campos, datas, quantidades, preços e EAN; mostrar erros úteis sem descartar silenciosamente linhas inválidas.

## Leitor e catálogo EAN

- Permitir digitação manual do EAN e leitura pela câmera traseira quando o navegador oferecer suporte.
- O catálogo pesquisável e editável deve memorizar descrição e preço por EAN. Ao reconhecer um EAN conhecido, preencher esses dois campos.
- Não reutilizar automaticamente quantidade ou vencimento de listas anteriores.
- Dar confirmação visual e apito após leitura reconhecida. Oferecer alternativa manual se câmera ou API de leitura não estiver disponível.

## Vencimentos, indicadores e relatórios

- Ordenar produtos por vencimento e marcar domingo quando a data cair em domingo.
- Faixas visuais: vermelho para vencido e 0–7 dias; laranja para 8–15; amarelo para 16–30; verde acima de 30 dias. Mostrar as mesmas cores na tabela e nos relatórios.
- Exibir o alerta “Produtos com vencimento próximo. Priorizar a venda”.
- Indicadores: produtos, unidades, valores, distribuição por faixa, exposição estimada a perdas e rebaixas realizadas/pendentes.
- Não inventar regra de margem nem preço sugerido: a margem pode ser registrada, mas nenhum preço promocional deve ser calculado até a regra ser definida.
- Exportar relatório para PDF (via impressão do navegador) e imagem PNG; incluir logo, dados da loja/lista, produtos, cores e totais. Permitir compartilhar quando o navegador suportar e oferecer download como alternativa.

## Dados, instalação e escopo comercial

- Nesta primeira versão, persistir localmente no dispositivo, com recuperação após fechar/reabrir; explicar claramente que não há sincronização entre dispositivos.
- Preparar instalação PWA no Android com manifest, ícones e comportamento offline básico.
- Não implementar login, recuperação de senha, sincronização em nuvem, planos pagos, painel empresarial nem cobrança. Deixar explícito que Mercado Pago não está ativo e não cobrar automaticamente.
- Não afirmar que APK ou integração de câmera funcionam em todos os navegadores; fornecer alternativas e mensagens claras.

## Critérios de entrega

- Código fonte exportável para o Replit, sem segredos, com instruções claras de execução.
- Persistência e operações de listas/produtos funcionando; prévia de lote com validação; catálogo EAN separado dos dados de quantidade/vencimento.
- Cobrir com testes as regras de faixas de vencimento, cálculos, ordenação e validação/importação em lote.
- Validar exportação/impressão, responsividade, instalação PWA e recuperação dos dados.
- Documentar limitações conhecidas e o que ainda precisa ser decidido antes de adicionar sincronização ou regra de preço promocional.
