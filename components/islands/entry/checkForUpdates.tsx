'use client';
import { Button } from '@/components/ui/button';
import { Entry } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import { RotateCw } from 'lucide-react';
import { toast } from 'sonner';

const CheckForUpdates = ({ entry }: { entry: Entry }) => {
  const collection = api.entry.getCollection.useQuery({ entryId: entry.id });
  const reimport = api.import.series.useMutation({
    onSuccess: () => toast.success('The series is up to date'),
    onError: error => toast.error(error.message),
  });
  const tmdbId = parseInt(collection.data?.foreignId ?? '');
  const isPending = collection.isPending || reimport.isPending;

  return (
    <Button
      size="sm"
      variant="ghost"
      className="-ml-3 w-fit"
      disabled={isPending || isNaN(tmdbId)}
      onClick={() => reimport.mutate({ tmdbId })}
    >
      <RotateCw className={isPending ? 'animate-spin' : undefined} />
      Check for updates
    </Button>
  );
};

export default CheckForUpdates;
