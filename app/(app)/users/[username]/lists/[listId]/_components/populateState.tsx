'use client';

import { useEffect } from 'react';
import { StateList, useListState } from '../state';

const PopulateState = ({ list }: { list: StateList }) => {
  const { setList } = useListState();

  useEffect(() => {
    setList(list);
  }, [list, setList]);

  return '';
};

export default PopulateState;
