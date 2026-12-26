import { Badge } from '@/components/ui/badge';

/** The place of a poster in an ordered list, in its corner. */
const PosterNumber = ({ number }: { number: number }) => (
  <Badge variant="poster" className="min-w-5 justify-center tabular-nums">
    {number}
  </Badge>
);

export default PosterNumber;
