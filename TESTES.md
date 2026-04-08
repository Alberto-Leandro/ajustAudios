# Testes Unitários - AjusteAudios

Este projeto inclui uma suíte completa de testes unitários para validar as funcionalidades principais, especialmente após alterações no código.

Arquitetura atual:

- Host desktop: Python + Flask local
- UI: HTML/CSS/JS
- Testes automatizados de frontend: Jest

## Instalação de Dependências de Teste

Para instalar as dependências necessárias para rodar os testes:

```bash
npm install
```

Isto irá instalar Jest e outras dependências de desenvolvimento.

Para executar a aplicação desktop em Python durante testes manuais:

```bash
pip install -r requirements.txt
python app.py
```

## Executar Testes

### Executar todos os testes

```bash
npm test
```

### Executar testes em modo watch (reexecuta ao detectar mudanças)

```bash
npm run test:watch
```

### Executar testes específicos

```bash
# Testar validação de inputs
npm test -- utils.test.js

# Testar I/O de arquivo
npm test -- fileIO.test.js

# Testar conversão de áudio
npm test -- audioConversion.test.js

# Testar funcionalidades de UI
npm test -- ui.test.js
```

## Estrutura dos Testes

### `__tests__/utils.test.js`

Testa funções utilitárias de validação e processamento:

- ✅ Parsing de números inteiros
- ✅ Validação de range LUFS (-70 a 0)
- ✅ Validação de range Peak (-100 a 0)
- ✅ Cálculo de médias com arredondamento

### `__tests__/fileIO.test.js`

Testa operações de I/O de arquivo com limpeza automática:

- ✅ Criação de diretórios de teste
- ✅ Escrita e leitura de arquivos
- ✅ Deletadura de arquivos (com sucesso ou falha)
- ✅ Operações em lote
- **Cleanup automático**: Arquivo são deletados após cada teste e o diretório é removido ao final

### `__tests__/audioConversion.test.js`

Testa simulação de conversão de áudio com limpeza de arquivos:

- ✅ Exportação de arquivos convertidos
- ✅ Limpeza após sucesso do teste
- ✅ Limpeza em caso de falha
- ✅ Conversão em lote
- ✅ Nomeação correta de arquivos
- **Cleanup automático**: Todos os arquivos gerados durante testes são removidos

### `__tests__/ui.test.js`

Testa funcionalidades de UI e botões:

- ✅ Validação de entrada para "Aplicar em todos"
- ✅ Aplicação de valores a todos os itens
- ✅ Cálculo de média para "Somar em Todos"
- ✅ Validação de range de valores médios
- ✅ Renderização de lista
- ✅ Ordenação alfabética
- ✅ Limpeza de lista anterior

## Cobertura de Funcionalidades

Os testes cobrem:

1. **Inputs Válidos/Inválidos**
   - Números inteiros válidos
   - Números fora do range
   - Valores não numéricos
   - Strings vazias
   - Valores null/undefined

2. **Ranges Validados**
   - LUFS: -70 a 0 dB
   - Peak: -100 a 0 dBFS

3. **Operações em Lote**
   - Aplicar valores a vários itens
   - Calcular e aplicar média
   - Converter múltiplos arquivos

4. **Limpeza de Arquivos**
   - Remoção após sucesso
   - Remoção em caso de erro
   - Remoção em operações em lote
   - Cleanup do diretório de teste

## Importante: Limpeza de Arquivos de Teste

Os testes fazem cleanup automático:

- ✅ Cada arquivo criado durante testes é deletado após o teste terminar
- ✅ Diretórios de teste são removidos completamente
- ✅ Cleanup ocorre mesmo se o teste falhar
- ✅ Nenhum arquivo "fantasma" permanece após execução

Diretórios criados para testes:

- `test-saida/` - Limpeza no `afterAll`
- `test-conversion/` - Limpeza no `afterAll`

## Exemplo de Output

```
PASS  __tests__/utils.test.js
  parseNumberInput
    ✓ should parse valid integer strings (2ms)
    ✓ should return NaN for invalid inputs (1ms)
    ✓ should handle null and undefined (1ms)
    ✓ should trim whitespace (1ms)
  isValidLufs
    ✓ should accept valid LUFS values (1ms)
    ✓ should reject invalid LUFS values (1ms)
  isValidPeak
    ✓ should accept valid Peak values (1ms)
    ✓ should reject invalid Peak values (1ms)
  calculateAverage
    ✓ should calculate average of valid numbers (1ms)
    ✓ should handle arrays with mixed valid/invalid values (1ms)
    ✓ should return null for arrays with no valid values (1ms)
    ✓ should round the result (1ms)

Tests:       12 passed, 12 total
```

## Desenvolvimento

Ao fazer alterações no código:

1. Rode `npm test` para verificar se as funcionalidades continuam funcionando
2. Adicione novos testes se implementar novas funcionalidades
3. Os testes ajudam a identificar regressões rapidamente

## Troubleshooting

### "Cannot find module 'jest'"

```bash
npm install --save-dev jest
```

### "Test files not found"

Certifique-se de que os testes estão em `__tests__/*.test.js`

### Testes executam mas directories não são limpas

Jest pode não limpar se houver erro. Verifique manualmente em `test-saida/` e `test-conversion/`

## Notas Técnicas

- Testes usam `node` como testEnvironment
- Timeout padrão é 30s para testes (importante para I/O)
- Cleanup é feito com `afterEach` (por teste) e `afterAll` (por suite)
- Arquivos de teste são reais no filesystem (não mocked)
