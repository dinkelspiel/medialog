import { cn } from '@/lib/utils';
import { Star } from 'lucide-react';

/** Whole and half stars for a rating of 1 to 100. The lowest still shows half a star: none would look like no rating. */
const starsOf = (rating: number) => {
  const stars = rating / 20;
  const whole = Math.floor(stars);
  const fraction = stars - whole;
  if (fraction > 0.7) return whole + 1;
  return whole + (fraction >= 0.3 || whole === 0 ? 0.5 : 0);
};

/** Five places, always: coral up to the rating, faint after it. Without a rating it shows nothing. */
const SmallRating = ({
  rating,
  className,
}: {
  rating: number | null | undefined;
  className?: string;
}) => {
  if (rating === null || rating === undefined) return null;
  const stars = rating > 0 ? starsOf(rating) : 0;

  return (
    <span
      role="img"
      aria-label={`${(rating / 20).toFixed(1)} out of 5`}
      className={cn('inline-flex shrink-0 [&_svg]:size-3.5', className)}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className="relative">
          <Star strokeWidth={0} className="fill-overlay-heavy" />
          {stars > i && (
            <span className={cn('absolute inset-y-0 left-0 overflow-hidden', stars - i >= 1 ? 'w-full' : 'w-1/2')}>
              <Star strokeWidth={0} className="fill-accent" />
            </span>
          )}
        </span>
      ))}
    </span>
  );
};

export default SmallRating;
