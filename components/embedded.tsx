'use client';

import { createContext, useContext } from 'react';

// True inside /embed/* pages, which another site shows in an iframe.
export const EmbeddedContext = createContext(false);
export const useEmbedded = () => useContext(EmbeddedContext);
