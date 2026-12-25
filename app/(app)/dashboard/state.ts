import type { UserEntryStatus } from '@/prisma/generated/enums';
import { create } from 'zustand';

export type FilterStyle = 'updated' | 'rating-desc' | 'rating-asc' | 'az' | 'completed';

export const NO_FILTERS = {
  filterStatus: 'all' as UserEntryStatus | 'all',
  filterTitle: '',
  filterStyle: 'rating-desc' as FilterStyle,
  filterRatingRange: [0, 100] as [number, number],
};

type LibraryFilters = typeof NO_FILTERS & {
  setFilterStatus: (status: UserEntryStatus | 'all') => void;
  setFilterTitle: (title: string) => void;
  setFilterStyle: (style: FilterStyle) => void;
  setFilterRatingRange: (value: [number, number]) => void;
};

/** What a library is searched, sorted and filtered by. It stays while you go from page to page. */
export const useDashboardStore = create<LibraryFilters>(set => ({
  ...NO_FILTERS,
  setFilterStatus: filterStatus => set({ filterStatus }),
  setFilterTitle: filterTitle => set({ filterTitle }),
  setFilterStyle: filterStyle => set({ filterStyle }),
  setFilterRatingRange: filterRatingRange => set({ filterRatingRange }),
}));
