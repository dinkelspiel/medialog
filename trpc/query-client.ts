import { QueryClient } from '@tanstack/react-query';
import SuperJSON from 'superjson';

/** One for each request on the server, one for the whole visit in the browser. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // What a page came with isn't fetched again at once. Whoever changes something says so (see useLibraryChanged).
        staleTime: 60 * 1000,
        gcTime: 10 * 60 * 1000,
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
      },
      hydrate: { deserializeData: SuperJSON.deserialize },
    },
  });
