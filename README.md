<div align="center">
  <img src="./1000736342.jpg" alt="JB Combos & Lanches" width="220" />
  <h1>🍔 JB Combos & Lanches — Gestão de Estoque e Finanças</h1>
  <p>
    Sistema local completo, minimalista e de <strong>custo R$ 0,00</strong> (100% offline) para controle de mercadorias, ficha técnica, vendas por plataforma, gastos da loja e lucro líquido.
  </p>

  ![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
  ![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
  ![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
  ![SQLite](https://img.shields.io/badge/SQLite-Nativo%20(node%3Asqlite)-003B57?style=flat-square&logo=sqlite&logoColor=white)
</div>

---

## 🎯 Sobre o Projeto

Criado para substituir planilhas manuais por um sistema prático, visual e sem mensalidades para a lanchonete **JB Combos & Lanches**, permitindo acompanhar em tempo real quanto entra nas vendas, quanto custam os ingredientes, quais são os gastos da loja (aluguel, luz, diárias, mensalidades) e qual é o **lucro líquido real**.

---

## ✨ Principais Funcionalidades

- **📊 Resumo & Lucro (Painel Minimalista)**
  - 4 indicadores diretos: **Entrou (Vendas)**, **Custo dos Ingredientes**, **Gastos da Loja** e **Seu Lucro Líquido** (com margem em `%`).
  - Gráficos simples de para onde foi o dinheiro e formas de pagamento.
  - Alertas automáticos de estoque baixo.

- **🛒 PDV (Frente de Caixa) por Plataforma**
  - Seletor de canal de venda: **Presencial / WhatsApp**, **99Food** e **iFood** (carregando automaticamente o preço correto de cada plataforma).
  - Desconto em `R$` ou `%`, autocomplete de clientes para fidelidade e **baixa automática de materiais** pela ficha técnica.
  - Estorno de venda com devolução automática dos materiais ao estoque.

- **🍟 Cardápio por Plataforma & Ficha Técnica**
  - Cadastro de **Combos**, **Hambúrgueres**, **Petiscos** e **Bebidas** com preços independentes por plataforma (`Presencial / WhatsApp`, `99Food` e `iFood`), compartilhando uma única ficha técnica de ingredientes.
  - Cálculo automático de custo unitário e margem de lucro por canal.

- **📦 Materiais & Controle de Estoque**
  - Controle de insumos, embalagens, molhos e bebidas com alerta visual de estoque mínimo.
  - Entradas e saídas manuais (com opção de já lançar a compra nos gastos da loja).

- **💸 Gastos da Loja**
  - Controle de aluguel, energia (luz), diárias/mão de obra, mensalidades, gás/água e compras de materiais, com status **Pago / Pendente**.

- **📈 Relatórios & Planilhas**
  - Ranking de **Combos Mais Vendidos**, **Clientes Mais Fiéis** (pedidos, total gasto, ticket médio e item favorito) e vendas por canal.
  - Exportação para **Excel / CSV** (`Vendas`, `Gastos` e `Estoque`).

- **🛡️ Backup Inteligente**
  - Backup automático diário em `data/backups/` (mantendo os últimos 10 dias automaticamente).
  - Criação de ponto manual, download em `.json` e restauração com 1 clique (criando um backup `pre-restore` antes de substituir qualquer dado).

---

## 🗂️ Estrutura do Projeto

```text
jb_lanches/
├── Iniciar JB Lanches.bat       # Inicializador 1-clique para Windows
├── package.json                 # Dependências e scripts do servidor/projeto
├── package-lock.json            # Lockfile do servidor
├── server/
│   ├── index.js                 # Servidor Express + inicialização do backup automático
│   ├── db.js                    # Schema SQLite (node:sqlite) e carga inicial do cardápio
│   ├── routes/                  # Rotas modularizadas (materials, products, sales, expenses, reports, backup)
│   ├── services/backup.js       # Serviço de backup automático e restauração segura
│   └── utils/formatters.js      # Utilitários de data e exportação CSV
├── client/
│   ├── package.json             # Dependências do frontend React + Vite
│   ├── package-lock.json        # Lockfile do frontend
│   ├── public/logo.jpg          # Logotipo oficial JB Combos & Lanches
│   └── src/
│       ├── App.jsx              # Layout com barra lateral retrátil e navegação
│       ├── index.css            # Identidade visual JB Lanches
│       └── components/          # Abas e modais (Dashboard, PDV, Relatórios, Produtos, Estoque, Gastos, Backup)
└── imagens/                     # Imagens originais do cardápio de referência
```

---

## 🚀 Como Instalar e Rodar

### Pré-requisitos
- **[Node.js 22+](https://nodejs.org/)** (necessário para o módulo nativo `node:sqlite`).

### Passo a passo (após clonar o repositório)

1. **Instalar as dependências** (raiz + frontend):
   ```bash
   npm run install:all
   ```

2. **Compilar a interface (build de produção)**:
   ```bash
   npm run build
   ```

3. **Iniciar o sistema**:
   - No Windows, basta dar um duplo clique em **`Iniciar JB Lanches.bat`** (ele inicia o servidor e abre o navegador em `http://localhost:3001`).
   - Ou via terminal:
     ```bash
     npm start
     ```

### Modo Desenvolvimento (opcional)
Para rodar servidor e Vite com hot-reload em dois terminais:
```bash
npm run dev:server
npm run dev:client
```

---

## 💾 Banco de Dados e Backups
- Os dados ficam salvos localmente em `data/jb_lanches.db` (ignorado pelo Git para proteger os dados reais da loja).
- Backups automáticos diários são salvos em `data/backups/`.
