'use client';

import AddLog from '@/components/addLog';
import EditorWindow from '@/components/editor/window';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import LibraryGrid, { useLibraryInput } from '@/components/libraryGrid';
import StyleHeader from '@/components/styleHeader';
import { UserEntryCardObject } from '@/components/userEntryCard';
import { api } from '@/trpc/react';
import { useMemo, useState } from 'react';
import Continue from './continue';
import { FilterView } from './FilterView';
import Welcome from './welcome';

const Dashboard = () => {
  const { input, isSearching, hidesCategories } = useLibraryInput();
  const library = api.dashboard.getEntries.useInfiniteQuery(input, { getNextPageParam: page => page.nextCursor });
  const items = useMemo(() => library.data?.pages.flatMap(page => page.userEntries) ?? [], [library.data]);
  // The window keeps its entry while it closes.
  const [editing, setEditing] = useState<{ id: number; open: boolean } | null>(null);
  const [logging, setLogging] = useState(false);
  const isNew = library.isSuccess && items.length === 0 && !isSearching && !hidesCategories;

  return (
    <HeaderLayout>
      <Header titleComponent="Home">
        <FilterView
          onRandom={
            items.length > 0
              ? () => setEditing({ id: items[Math.floor(Math.random() * items.length)]!.id, open: true })
              : undefined
          }
        />
      </Header>
      <div className="mx-auto flex w-full max-w-328 flex-col gap-8 p-4 lg:p-6">
        {/* Somebody who searches is after something else. */}
        {!isSearching && !isNew && <Continue categories={input.filterCategories} />}
        <section className="flex flex-col gap-3">
          {!isNew && <StyleHeader>Your media</StyleHeader>}
          <LibraryGrid
            query={library}
            items={items}
            isSearching={isSearching}
            hidesCategories={hidesCategories}
            empty={<Welcome onLog={() => setLogging(true)} />}
            poster={item => (
              <UserEntryCardObject
                key={item.id}
                userEntry={item}
                aria-haspopup="dialog"
                onClick={() => setEditing({ id: item.id, open: true })}
                dimmed={item.status === 'planning' && input.filterStatus === 'all'}
              />
            )}
          />
        </section>
      </div>
      {/* Not in the welcome, which is gone after the first title, and its window with it. */}
      <AddLog controlled={[logging, setLogging]} />
      {editing && (
        <EditorWindow
          key={editing.id}
          id={{ userEntryId: editing.id }}
          open={editing.open}
          setOpen={open => setEditing({ ...editing, open })}
        />
      )}
    </HeaderLayout>
  );
};

export default Dashboard;
