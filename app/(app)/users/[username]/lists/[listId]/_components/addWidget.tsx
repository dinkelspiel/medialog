'use client';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Clock, Plus, Vote } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { StateList, useListState } from '../state';
import CreateTimedChallenge from './challenges/createTimedChallenge';
import CreatePoll from './polls/createPoll';

const AddWidget = ({ list }: { list: StateList }) => {
  const { setCreateTimedChallengeOpen, setCreatePollOpen, setList } =
    useListState();
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setList(list);
  }, [list, setList]);

  return (
    <>
      <CreateTimedChallenge returnFocus={trigger} />
      <CreatePoll returnFocus={trigger} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} variant="outline" className="flex-1">
            <Plus />
            Add widget
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-(--radix-dropdown-menu-trigger-width)">
          <DropdownMenuItem
            onSelect={() => {
              setCreateTimedChallengeOpen(true);
            }}
          >
            <Clock /> Timed challenge
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setCreatePollOpen(true);
            }}
          >
            <Vote /> Poll
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
};

export default AddWidget;
