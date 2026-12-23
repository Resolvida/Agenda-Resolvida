/**
 * Conteúdo da landing page.
 * Dados comerciais, rotas e textos ficam aqui para revisão sem tocar no JSX.
 */

export const navLinks = [
  { label: 'Demonstrações', href: '#demonstracoes' },
  { label: 'Recursos', href: '#recursos' },
  { label: 'Como funciona', href: '#como-funciona' },
  { label: 'Planos', href: '#planos' },
] as const;

export const guarantees = [
  { title: '5 dias grátis', description: 'Para testar no seu ritmo.' },
  { title: 'Página própria', description: 'Um link para compartilhar.' },
  { title: 'Sem instalação', description: 'Funciona no navegador.' },
  { title: 'Pix ou cartão', description: 'Pagamento no checkout.' },
] as const;

export type LandingSegment = {
  id: string;
  name: string;
  category: string;
  description: string;
  slug: string;
  image: string;
  imageAlt: string;
  meta: string;
  highlight: string;
  featured?: boolean;
  href?: string;
  external?: boolean;
};

export const segments: LandingSegment[] = [
  {
    id: 'barbearia',
    name: 'Barbearia Vintage Club',
    category: 'Barbearia & salão',
    description:
      'Cortes clássicos, barba na toalha quente e combos. O cliente escolhe o serviço, o barbeiro e o melhor horário.',
    slug: 'demo-barbearia',
    image: '/images/barber.jpg',
    imageAlt: 'Barbeiro finalizando o corte de um cliente',
    meta: '3 serviços · 2 profissionais',
    highlight: 'Agenda por profissional',
    featured: true,
  },
  {
    id: 'unhas',
    name: 'Studio Aurora Nails',
    category: 'Beleza & unhas',
    description:
      'Serviços com durações e preços diferentes, respeitando o tempo de cada procedimento.',
    slug: 'demo-nails',
    image: '/images/nails.jpg',
    imageAlt: 'Profissional finalizando as unhas de uma cliente',
    meta: '4 serviços · 1 profissional',
    highlight: 'Duração por serviço',
  },
  {
    id: 'salao',
    name: 'Studio Lumière',
    category: 'Salão de beleza',
    description:
      'Corte, coloração e tratamentos com horários organizados para uma experiência leve e pontual.',
    slug: 'demo-salao',
    image: '/images/salon.jpg',
    imageAlt: 'Profissional cuidando do cabelo de uma cliente em salão de beleza',
    meta: '5 serviços · 3 profissionais',
    highlight: 'Agenda por atendimento',
  },
  {
    id: 'petshop',
    name: 'Pet Care & Banho',
    category: 'Pet shop',
    description:
      'Banho, tosa e cuidados para pets com agendamento rápido e rotina organizada para os tutores.',
    slug: 'demo-pet',
    image: '/images/petshop.jpg',
    imageAlt: 'Cachorro sendo cuidado em atendimento de pet shop',
    meta: '4 serviços · 2 profissionais',
    highlight: 'Agendamento para pets',
  },
  {
    id: 'academia',
    name: 'Iron Gym & Cross',
    category: 'Academia & turmas',
    description:
      'Aulas coletivas com vagas limitadas, instrutores diferentes e controle de lotação por horário.',
    slug: 'demo-academia',
    image: '/images/gym.jpg',
    imageAlt: 'Turma treinando com pesos em uma academia',
    meta: '3 aulas · 2 instrutores',
    highlight: 'Vagas por turma',
  },
];

export const features = [
  {
    icon: 'calendar',
    title: 'Agendamentos organizados',
    description:
      'Acompanhe o dia, os próximos horários e o status de cada atendimento em uma única visão.',
  },
  {
    icon: 'clock',
    title: 'Horários que se ajustam',
    description:
      'Defina funcionamento, intervalos e folgas. O sistema calcula a grade a partir da duração de cada serviço.',
  },
  {
    icon: 'services',
    title: 'Serviços e preços',
    description:
      'Cadastre serviços, duração, valor e vagas. Tudo o que o cliente vê na página pública vem daqui.',
  },
  {
    icon: 'team',
    title: 'Equipe e profissionais',
    description:
      'Organize a equipe, defina quem atende e permita que o cliente escolha o profissional favorito.',
  },
  {
    icon: 'palette',
    title: 'Sua página, sua identidade',
    description:
      'Nome, logotipo, cor de destaque e informações do negócio na experiência pública de agendamento.',
  },
  {
    icon: 'chart',
    title: 'Acompanhamento do negócio',
    description:
      'Faturamento previsto, atendimentos e os serviços que mais contribuem para o resultado do mês.',
  },
] as const;

export const steps = [
  {
    number: '01',
    title: 'Configure seu negócio',
    description:
      'Informe nome, endereço, horários de funcionamento, serviços e equipe. Leva poucos minutos.',
  },
  {
    number: '02',
    title: 'Compartilhe sua página',
    description:
      'Coloque o link na bio do Instagram, no WhatsApp e no Google. O cliente escolhe sozinho o melhor horário.',
  },
  {
    number: '03',
    title: 'Organize seus horários',
    description:
      'Acompanhe a agenda do dia, confirme atendimentos e mantenha a equipe inteira no mesmo lugar.',
  },
] as const;

export type PersonalizationExample = {
  id: string;
  name: string;
  segment: string;
  slug: string;
  initials: string;
  accent: string;
  bio: string;
  address: string;
  services: { name: string; duration: number; price: number }[];
};

export const personalizationExamples: PersonalizationExample[] = [
  {
    id: 'barbearia',
    name: 'Barbearia Vintage Club',
    segment: 'Barbearia',
    slug: 'demo-barbearia',
    initials: 'BV',
    accent: '#f59e0b',
    bio: 'Cortes clássicos, barba na toalha quente e chope gelado.',
    address: 'Rua Augusta, 1420 · Jardins',
    services: [
      { name: 'Corte Degradê & Tesoura', duration: 40, price: 55 },
      { name: 'Combo Corte + Barba', duration: 60, price: 85 },
    ],
  },
  {
    id: 'unhas',
    name: 'Studio Aurora Nails',
    segment: 'Beleza & unhas',
    slug: 'demo-nails',
    initials: 'LR',
    accent: '#ec4899',
    bio: 'Unhas postiças realistas, fibra de vidro e design de sobrancelhas.',
    address: 'Av. Principal, 120 · Centro',
    services: [
      { name: 'Unha Postiça Realista', duration: 60, price: 90 },
      { name: 'Fibra de Vidro (Aplicação)', duration: 120, price: 150 },
    ],
  },
  {
    id: 'academia',
    name: 'Iron Gym & Cross',
    segment: 'Academia',
    slug: 'demo-academia',
    initials: 'IG',
    accent: '#3b82f6',
    bio: 'Treinamento funcional, spinning e musculação de alta intensidade.',
    address: 'Av. das Américas, 5000 · Barra da Tijuca',
    services: [
      { name: 'Aula de Spinning Cardio', duration: 50, price: 35 },
      { name: 'Cross Training / WOD', duration: 60, price: 40 },
    ],
  },
];

export const planExtras: Record<string, string[]> = {
  basic: [
    'Agendamentos ilimitados',
    'Página pública de agendamento',
    '1 profissional',
    'Serviços, preços e duração',
    'Painel de faturamento',
  ],
  pro: [
    'Tudo do plano Básico',
    'Até 5 profissionais',
    'Cliente escolhe o atendente',
    'Comissão por atendente',
    'Horários por profissional',
  ],
  enterprise: [
    'Tudo do plano Profissional',
    'Aulas com limite de vagas',
    'Profissionais ilimitados',
    'Agenda por turma',
    'Relatórios de faturamento',
  ],
};

export const faqs = [
  {
    question: 'Preciso instalar algum aplicativo?',
    answer:
      'Não. Funciona no navegador do celular e do computador. Você compartilha o link e o cliente agenda por ele, sem baixar nada.',
  },
  {
    question: 'E se eu já uso caderno ou planilha?',
    answer:
      'A migração é manual e simples: cadastre seus serviços, horários e equipe. Em poucos minutos a agenda está no ar e você pode manter o caderno apenas como conferência.',
  },
  {
    question: 'Como funciona a cobrança?',
    answer:
      'A assinatura é mensal. O valor do plano escolhido e a forma de pagamento aparecem no checkout antes da confirmação.',
  },
  {
    question: 'Como funcionam os 5 dias grátis?',
    answer:
      'Você começa com 5 dias de teste. As condições da assinatura e a forma de pagamento são exibidas no checkout antes de qualquer confirmação.',
  },
  {
    question: 'Posso usar com mais de um profissional?',
    answer:
      'Sim. O plano Profissional inclui até 5 profissionais. O plano Academia inclui equipe ilimitada e aulas com vagas.',
  },
  {
    question: 'Meus clientes precisam criar conta?',
    answer:
      'Não. Eles informam o nome e o WhatsApp, escolhem o serviço e o horário. Nada de senha ou cadastro longo.',
  },
  {
    question: 'Serve para academia com aulas coletivas?',
    answer:
      'Sim. Você define o número de vagas por horário e acompanha a lotação de cada turma.',
  },
  {
    question: 'O cliente consegue cancelar ou remarcar sozinho?',
    answer:
      'Sim. Pelo link público, o cliente consulta os agendamentos do telefone informado e pode remarcar ou cancelar conforme a disponibilidade da agenda.',
  },
] as const;

export const demoNote = 'Dados de demonstração. Nenhum agendamento real é criado.';
