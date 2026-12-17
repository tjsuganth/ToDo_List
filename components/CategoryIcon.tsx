import {
  BookOpen,
  Briefcase,
  Dumbbell,
  Pencil,
  Phone,
  Plane,
  ShoppingBasket,
  ShoppingCart,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId } from '@/lib/task-meta';

export const CATEGORY_ICONS: Record<CategoryId, LucideIcon> = {
  personal: Phone,
  work: Briefcase,
  fitness: Dumbbell,
  shopping: ShoppingCart,
  reading: BookOpen,
  errands: ShoppingBasket,
  writing: Pencil,
  travel: Plane,
};

interface CategoryIconProps {
  category: CategoryId;
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function CategoryIcon({ category, size = 22, strokeWidth = 1.5, className }: CategoryIconProps) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />;
}
