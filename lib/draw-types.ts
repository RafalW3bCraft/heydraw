export type DrawStatus = 'open' | 'completed';

export type Draw = {
  id: string;
  product: string;
  subtitle: string;
  category: 'Tech' | 'Home' | 'Lifestyle';
  value: number;
  image: string;
  capacity: number;
  entries: number;
  status: DrawStatus;
  winner: string | null;
};
