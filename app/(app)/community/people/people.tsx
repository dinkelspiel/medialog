'use client';

import EmptyState from '@/components/emptyState';
import Error from '@/components/error';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import PersonRow from '@/components/social/personRow';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/trpc/react';
import { keepPreviousData } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { useDebounceValue } from 'usehooks-ts';

const People = () => {
  const [query, setQuery] = useState('');
  const [debounced] = useDebounceValue(query, 200);
  const people = api.social.people.useQuery({ query: debounced }, { placeholderData: keepPreviousData });

  return (
    <HeaderLayout>
      <Header titleComponent="Find people" />
      <div className="mx-auto flex w-full max-w-170 flex-col gap-4 p-4 lg:p-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" />
          <Input
            type="search"
            aria-label="Search by username"
            placeholder="Search by username"
            className="pl-8.5"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>
        {people.isError && <Error title="People couldn’t be loaded">{people.error.message}</Error>}
        <ul>
          {people.isPending && [1, 2, 3, 4, 5].map(i => (
            <li key={i} className="flex h-14 items-center gap-3">
              <Skeleton className="size-9 rounded-full" />
              <Skeleton className="h-3.5 w-32" />
            </li>
          ))}
          {people.data?.map(person => (
            <PersonRow
              key={person.id}
              person={person}
              detail={[person.titles > 0 && `${person.titles} ${person.titles === 1 ? 'title' : 'titles'}`, person.followsYou && 'follows you'].filter(Boolean).join(' · ')}
            />
          ))}
        </ul>
        {people.data?.length === 0 && (
          <EmptyState ghost="rows" title={debounced ? 'Nobody matches' : 'You are the first'}>
            {debounced ? 'Try a part of their username.' : 'Tell your friends.'}
          </EmptyState>
        )}
      </div>
    </HeaderLayout>
  );
};

export default People;
