import { Category } from '@/prisma/generated/browser';
import { Book, Film, LucideProps, Tv } from 'lucide-react';

export const categoryNames: Record<Category, string> = {
  Movie: 'Movie',
  Series: 'TV',
  Book: 'Book',
};

const icons = { Movie: Film, Series: Tv, Book };

export const CategoryIcon = ({
  category,
  ...props
}: LucideProps & { category: Category }) => {
  const Icon = icons[category];
  return <Icon {...props} />;
};
