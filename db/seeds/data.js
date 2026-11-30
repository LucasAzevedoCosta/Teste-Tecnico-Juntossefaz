// Dados de exemplo do seed. E-books, autores e textos são fictícios.
// Os ids são fixos para o seed poder rodar várias vezes sem duplicar produtos.

const PERMISSIONS = [
  ['products:write', 'Criar, editar e desativar e-books'],
  ['orders:read', 'Ver pedidos e pagamentos de qualquer cliente'],
  ['customers:read', 'Ver dados de clientes'],
  ['orders:refund', 'Reembolsar pedido'],
  ['affiliates:manage', 'Aprovar, suspender e mudar taxa de afiliado'],
  ['commissions:pay', 'Marcar comissão como paga'],
  ['employees:manage', 'Cadastrar funcionários e dar papéis'],
];

// Matriz da modelagem (docs/arquitetura/modelagem-banco.md)
const ROLES = {
  admin: {
    description: 'Acesso total ao painel interno',
    permissions: PERMISSIONS.map(([code]) => code),
  },
  suporte: {
    description: 'Atendimento ao cliente',
    permissions: ['orders:read', 'customers:read'],
  },
  financeiro: {
    description: 'Reembolsos e comissões',
    permissions: ['orders:read', 'orders:refund', 'affiliates:manage', 'commissions:pay'],
  },
  catalogo: { description: 'Cadastro de e-books', permissions: ['products:write'] },
};

// Perfis: customer, affiliate e employee podem coexistir na mesma pessoa.
const USERS = [
  { email: 'cliente@estante.dev', name: 'Cliente Teste', customer: true },
  {
    email: 'afiliado@estante.dev',
    name: 'Afiliada Teste',
    customer: true,
    affiliate: { code: 'parceiro-teste', commissionBps: 1000 },
  },
  {
    email: 'admin@estante.dev',
    name: 'Admin Teste',
    employee: { jobTitle: 'Administrador', role: 'admin' },
  },
  {
    email: 'suporte@estante.dev',
    name: 'Suporte Teste',
    employee: { jobTitle: 'Atendimento', role: 'suporte' },
  },
];

const id = (n) => `5e1b0000-0000-4000-8000-${String(n).padStart(12, '0')}`;

// [n, slug, título, autor, formato, categoria, preço em centavos, cor da capa, descrição, ativo]
const PRODUCTS = [
  [
    1,
    'pix-sem-misterio',
    'Pix sem Mistério',
    'Marina Duarte',
    'guia',
    'Finanças',
    790,
    '#0f766e',
    'Como o Pix funciona por dentro, chaves, QR Code, limites e cuidados contra golpes.',
  ],
  [
    2,
    'financas-em-30-dias',
    'Organize suas Finanças em 30 Dias',
    'Rafael Antunes',
    'ebook',
    'Finanças',
    1290,
    '#1d4ed8',
    'Um plano de 30 dias para montar orçamento, cortar gastos e começar uma reserva.',
  ],
  [
    3,
    'receitas-rapidas',
    'Receitas Rápidas para a Semana',
    'Helena Prado',
    'ebook',
    'Culinária',
    990,
    '#c2410c',
    'Cardápio semanal com receitas de até 30 minutos e lista de compras pronta.',
  ],
  [
    4,
    'primeiros-passos-javascript',
    'Primeiros Passos com JavaScript',
    'Caio Ribeiro',
    'apostila',
    'Tecnologia',
    1400,
    '#a16207',
    'Variáveis, funções, arrays e objetos com exercícios resolvidos passo a passo.',
  ],
  [
    5,
    'planilhas-sem-medo',
    'Planilhas sem Medo',
    'Beatriz Lemos',
    'apostila',
    'Produtividade',
    1190,
    '#15803d',
    'Fórmulas, tabelas dinâmicas e gráficos para o dia a dia do trabalho.',
  ],
  [
    6,
    'freelancer-iniciante',
    'Guia do Freelancer Iniciante',
    'Diego Fontes',
    'guia',
    'Carreira',
    890,
    '#7c3aed',
    'Como precificar, montar portfólio, emitir nota e conseguir os primeiros clientes.',
  ],
  [
    7,
    'contos-de-bolso',
    'Contos de Bolso',
    'Lívia Amaral',
    'ebook',
    'Literatura',
    350,
    '#be123c',
    'Doze contos curtos para ler no ônibus, na fila ou antes de dormir.',
  ],
  [
    8,
    'hortas-em-apartamento',
    'Hortas em Apartamento',
    'Otávio Nunes',
    'guia',
    'Casa',
    690,
    '#4d7c0f',
    'Temperos e hortaliças em vasos: luz, rega, adubo e o que plantar em cada estação.',
  ],
  [
    9,
    'ingles-para-viagens',
    'Inglês para Viagens',
    'Sofia Barreto',
    'apostila',
    'Idiomas',
    1090,
    '#0369a1',
    'Frases e diálogos para aeroporto, hotel, restaurante e emergências.',
  ],
  [
    10,
    'mente-tranquila',
    'Mente Tranquila: 21 Exercícios',
    'Paulo Siqueira',
    'ebook',
    'Bem-estar',
    590,
    '#0e7490',
    'Exercícios simples de respiração e atenção plena para três semanas.',
  ],
  [
    11,
    'fotografia-com-celular',
    'Fotografia com o Celular',
    'Clara Menezes',
    'guia',
    'Criatividade',
    990,
    '#9333ea',
    'Luz, enquadramento e edição para fotos melhores sem equipamento caro.',
  ],
  [
    12,
    'manual-do-fax',
    'Manual do Fax (edição antiga)',
    'Autor Desconhecido',
    'ebook',
    'Tecnologia',
    450,
    '#6b7280',
    'Produto desativado, mantido para testar que ele some do catálogo.',
    false,
  ],
].map(([n, slug, title, author, format, category, priceCents, color, description, active]) => ({
  id: id(n),
  slug,
  title,
  author,
  format,
  category,
  priceCents,
  color,
  description,
  active: active !== false,
  fileKey: `${slug}.pdf`,
  coverUrl: `/img/capas/${slug}.svg`,
}));

module.exports = { PERMISSIONS, ROLES, USERS, PRODUCTS };
