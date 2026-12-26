'use client';

import { useLibraryChanged } from '@/components/useLibraryChanged';
import { Button } from '@/components/ui/button';
import { api } from '@/trpc/react';
import { RotateCw } from 'lucide-react';
import { toast } from 'sonner';

/** Asks TMDB for new seasons and episodes. */
const CheckForUpdates = ({ tmdbId }: { tmdbId: number }) => {
  const changed = useLibraryChanged();
  const reimport = api.import.series.useMutation({
    onSuccess: ({ message }) => {
      toast.success(message);
      changed();
    },
    onError: error => toast.error(error.message),
  });

  return (
    <Button
      size="sm"
      variant="ghost"
      className="-ml-3 w-fit"
      disabled={reimport.isPending}
      onClick={() => reimport.mutate({ tmdbId })}
    >
      <RotateCw className={reimport.isPending ? 'animate-spin' : undefined} />
      Check for new episodes
    </Button>
  );
};

export default CheckForUpdates;
