import { Briefcase, Dumbbell, Scissors, Sparkles } from 'lucide-react';
import type { SegmentType, SiteStyle } from '@/shared/types/domain';

export const SEGMENTS = [
  {
    id: 'salon' as SegmentType,
    title: 'Manicure & Estética',
    desc: 'Atendimento individual (1:1), unhas, cílios, sobrancelhas e tratamentos de beleza.',
    icon: Sparkles,
    badge: '1 cliente por horário',
    defaultService: 'Aplicação Fibra de Vidro',
    defaultPrice: 120,
    defaultDuration: 60,
    defaultCapacity: 1,
  },
  {
    id: 'barbershop' as SegmentType,
    title: 'Barbearia & Salão',
    desc: 'Cortes, barbas, combos com múltiplos barbeiros e escolha de profissional favorito.',
    icon: Scissors,
    badge: 'Múltiplos profissionais',
    defaultService: 'Corte Degradê & Barba',
    defaultPrice: 70,
    defaultDuration: 45,
    defaultCapacity: 1,
  },
  {
    id: 'gym' as SegmentType,
    title: 'Academia & Aulas Coletivas',
    desc: 'Spinning, Treino Funcional, Crossfit, Pilates com turmas e limite de vagas por horário.',
    icon: Dumbbell,
    badge: 'Turmas com N vagas',
    defaultService: 'Aula de Treino Funcional',
    defaultPrice: 35,
    defaultDuration: 50,
    defaultCapacity: 15,
  },
  {
    id: 'services' as SegmentType,
    title: 'Outros Serviços / Consultoria',
    desc: 'Tatuagem, clínicas, massoterapia, psicólogos e prestadores autônomos.',
    icon: Briefcase,
    badge: 'Personalizado',
    defaultService: 'Sessão de Atendimento',
    defaultPrice: 100,
    defaultDuration: 60,
    defaultCapacity: 1,
  },
];

export const WEEKDAYS = [
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
];

export const COLOR_PALETTES = [
  { name: 'Grafite', color: '#292723', mood: 'Sofisticado e atemporal', soft: '#f1efeb' },
  { name: 'Champanhe', color: '#a77b3f', mood: 'Elegante e acolhedor', soft: '#f7f1e7' },
  { name: 'Terracota', color: '#b85c45', mood: 'Autoral e caloroso', soft: '#f8eeeb' },
  { name: 'Oliva', color: '#62734d', mood: 'Natural e equilibrado', soft: '#f0f2ec' },
  { name: 'Azul petróleo', color: '#286675', mood: 'Seguro e contemporâneo', soft: '#edf3f4' },
  { name: 'Vinho', color: '#773f56', mood: 'Marcante e elegante', soft: '#f5eef1' },
];

export const SITE_STYLES: { id: SiteStyle; title: string; description: string; radius: string }[] = [
  { id: 'clean', title: 'Minimalista', description: 'Leve, organizado e direto ao ponto.', radius: '0.5rem' },
  { id: 'warm', title: 'Acolhedor', description: 'Formas suaves e um clima mais próximo.', radius: '1.25rem' },
  { id: 'bold', title: 'Marcante', description: 'Mais contraste para destacar sua marca.', radius: '0.75rem' },
];


export const SEGMENT_COLORS: Record<SegmentType, string> = {
  salon: '#b85c45',
  barbershop: '#292723',
  gym: '#286675',
  clinic: '#62734d',
  services: '#773f56',
};
