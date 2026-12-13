# RSB Health

App pessoal de saúde, dieta e rotina. PWA offline-first: **todos os dados ficam no aparelho** (IndexedDB). O código é público; nenhum dado pessoal entra neste repositório.

Endereço: https://rsb-prt.github.io/RSBHealth/ (no iPhone: Safari › Compartilhar › Adicionar à Tela de Início).

## O que tem (MVP, fase 1)

- **Perfis** separados por pessoa, com senha. Todo registro leva o perfil; o banco de alimentos é compartilhado.
- **Apple Health**: importa o `export.zip` nativo (ou `export.xml`) em streaming, num Web Worker, e agrega por dia: peso, % de gordura, massa magra, energia ativa e basal, passos, sono (total, profundo, REM), FC de repouso, VFC. Em somas, fica a fonte de maior total do dia, para não contar iPhone e Watch em dobro.
- **Apple Health ampliado** (fase 1.5): todos os tipos de Corpo (IMC, altura, massa magra, cintura, temperatura corporal e do pulso), sono por estágio (deitado, acordado, leve, profundo, REM, tempo para dormir, respiração, distúrbios respiratórios), anéis de atividade, distâncias, andares, VO₂ máx., recuperação cardíaca e mobilidade. Tudo guardado como agregado diário.
- **Treinos**: os treinos do Watch (com estatísticas, metadados e eventos) numa página própria; cada treino pode receber os exercícios feitos (séries, repetições, carga), e sessões sem o Watch também podem ser registradas. Rotas GPS do ZIP são simplificadas (até ~1.000 pontos), guardadas numa tabela à parte e só lidas ao abrir o treino; o mapa usa Leaflet + OpenStreetMap, sem chave, carregado sob demanda.
- **Alimentos**: tabela TACO (597 alimentos) com lista de checkboxes, estados ativo, pausado (até uma data) e excluído (restaurável), e cadastro pelo rótulo.
- **Diário** por refeição, em gramas da balança; marca de "dia completo".
- **Meta calórica adaptativa**: estimativa inicial por Mifflin-St Jeor ou Katch-McArdle; depois, gasto real = ingestão média dos dias completos − variação do peso de tendência (EMA) × 7.700 kcal/kg, numa janela de 14 a 28 dias. Meta semanal com déficit pelo ritmo escolhido, limites de segurança e variação máxima de 150 kcal por semana. Macros: proteína por kg, carboidrato low carb, gordura no restante (mínimo por kg) e fibra.
- **Painel de pendências** e gráficos de tendência.
- **Exames laboratoriais**: importa o JSON gerado dos laudos, mostra a evolução de cada indicador com a faixa de referência e destaca valores fora da faixa.
- **Rotina**: semana-modelo editável (treinos superior/inferior 4x, medições, exportação do Health) e arquivo `.ics` para o Calendário.
- **Backup criptografado** (PBKDF2 + AES-GCM) para guardar ou passar para outro aparelho.

## Fase 2

- **Plano de treino**: equipamentos editáveis por perfil (casa e academia); catálogo com os 880 exercícios do free-exercise-db (duas fotos alternando como animação, filtros por músculo, tipo e equipamento); plano gerado pelo equipamento, dias por semana e minutos por sessão (superior/inferior 4x ou corpo inteiro), editável (trocar por alternativas do mesmo músculo, séries, repetições, descanso). Cada sessão do plano vira um registro em Treinos, com meta, sugestão de carga por progressão dupla e cronômetro de descanso. Os ~100 exercícios mais usados têm nome e instruções em português; os demais mantêm o texto original. Fotos ficam em cache após a primeira vez (ou pelo botão "Baixar fotos para usar offline").
- **Receitas, cardápio e compras** (aba Alimentos): receitas da casa (compartilhadas entre perfis) com ingredientes em gramas, peso pronto e nutrientes por porção; cada receita vira também um alimento para o diário. Cardápio semanal por perfil, gerado com os alimentos ativos e as receitas ativas dentro da meta calórica e dos macros (proteína alta, carboidrato baixo, jantar sem amido, gramas de 5 em 5), editável (gramas, trocar por outro alimento do mesmo papel, remover). O diário oferece registrar a refeição prevista. Lista de compras compartilhada: soma os cardápios dos perfis escolhidos, abre as receitas em ingredientes, mantém itens manuais e o que já foi comprado; dá para compartilhar como texto.
- **Google Drive e Agenda** (Mais › Google Drive e Agenda): sincronização entre aparelhos por um arquivo criptografado por perfil (AES-GCM, chave derivada da senha de sincronização e guardada não exportável no aparelho) na pasta oculta do app no Drive (`drive.appdata`); decide enviar, baixar ou juntar linha a linha; aparelho novo traz o perfil na tela de perfis. A rotina vira eventos semanais numa agenda própria "Health App" (`calendar.app.created`: o app só enxerga as agendas que criou). Login pelo Google Identity Services, sem servidor; o ID do cliente OAuth é público (`VITE_GOOGLE_CLIENT_ID` ou campo na tela).

## Nutrientes completos

- Cada alimento tem cerca de 40 nutrientes: energia, proteína, carboidrato, fibra, gorduras (saturada, mono, poli, trans), ômega-6, ômega-3 (ALA e EPA+DHA), colesterol, vitaminas A, C, D, E, K, B1, B2, B3, B5, B6, B7, folato, B12, colina e os minerais Ca, P, Mg, Na, K, Fe, Zn, Cu, Mn, Se, I, Cr, Mo e F. Toque no nome do alimento para ver a tabela.
- **Sem dado não é zero**: valor ausente aparece como "—" e os totais do dia e das receitas mostram a cobertura ("29% c/ dado") quando parte do que foi comido não tem dado do nutriente.
- O rótulo segue a tabela da RDC 429/2020 e tem uma seção opcional com vitaminas e minerais (serve para suplementos).
- Ao abrir a versão nova, o aparelho regrava a TACO, recalcula as receitas e completa os registros antigos do diário só com as chaves que faltavam.

## Nutrientes x DRI (Alimentos › Nutrientes)

- Média diária dos últimos 7, 14 ou 30 dias (só os dias marcados como completos; sem nenhum, os dias com registro) comparada com as DRIs da IOM/National Academies para o sexo e a idade do perfil (14 anos ou mais, não gestantes): RDA ou AI como alvo, UL só quando vale para a dieta toda, sódio pelo CDRR de 2.300 mg, saturada < 10% e trans < 1% da energia. EPA + DHA usa a referência de 250 mg da EFSA. Proteína pela RDA de 0,8 g/kg; carboidrato não é julgado (o plano é low carb).
- Status: em falta (< 70% do alvo), abaixo (70–100%), ok, em excesso (acima do UL ou limite) e sem dados (menos de 60% do que foi comido tem o nutriente). Sódio baixo não é julgado, porque o sal do preparo não entra nos registros.
- Para cada falta, sugestões em três grupos: da lista do perfil, receitas da casa e outros alimentos (com botão para pôr na lista). Ordena pelo que uma porção típica traz por caloria, exige pelo menos 15% da meta na porção e evita alimentos ricos no que já está em excesso; temperos, frituras, doces e carnes cruas ficam de fora. Para cada excesso, os alimentos que mais pesaram no período.

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:5173/RSBHealth/
npm test         # testes da lógica (src/lib/core) e do banco
npm run check    # tipos
npm run build
```

Estrutura:

- `src/lib/core/`: lógica pura em TypeScript, sem navegador e com testes (meta, macros, importador, .ics, criptografia, exames). Base para um futuro app iOS com Capacitor.
- `src/lib/db.ts` e `src/lib/repo.ts`: banco local (Dexie) e a única camada que acessa o IndexedDB.
- `src/routes/`: telas.

O GitHub Actions roda testes e publica no GitHub Pages a cada push na `main`.

## Fontes de dados

- free-exercise-db (https://github.com/yuhonas/free-exercise-db), Unlicense (domínio público). `node scripts/build-exercises.mjs` regera `src/data/exercises.json` a partir de um commit fixo; as traduções ficam em `src/data/exercisesPt.json`.

- `node scripts/build-nutrients.mjs` regera `src/data/taco.json`: TACO completa (composição e Tabela 2, ácidos graxos) e, no que a TACO não publica (vitaminas D, E, K, B5, folato, B12, colina, selênio, flúor, e vitaminas/minerais marcados como traço), o valor do alimento equivalente da **USDA National Nutrient Database for Standard Reference, Release 28** (domínio público), ajustado pela matéria seca. A equivalência TACO → USDA (485 de 597 alimentos; pratos regionais ficam de fora) é curada à mão em `scripts/taco-usda.json`. A TBCA (USP) não foi usada: não tem licença aberta nem download em lote. Nenhuma das fontes tem biotina, iodo, cromo e molibdênio.

- TACO — Tabela Brasileira de Composição de Alimentos, 4ª ed. revisada e ampliada. NEPA/UNICAMP, 2011. "É permitida a reprodução total ou parcial do material, desde que seja citada a fonte." Extraída via [taco-br-mcp](https://github.com/ianhudsonai/taco-br-mcp) (MIT).

Ferramenta pessoal de acompanhamento; não é dispositivo médico e não substitui acompanhamento profissional.
