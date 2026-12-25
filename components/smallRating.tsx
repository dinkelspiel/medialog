import { cn } from '@/lib/utils';
import { Star, StarHalf } from 'lucide-react';

/** Whole and half stars for a rating of 0 to 100. */
const countStars = (rating: number) => {
  const stars = rating / 20;
  const whole = Math.floor(stars);
  const fraction = stars - whole;
  if (fraction > 0.7) return { whole: whole + 1, half: false };
  return { whole, half: fraction >= 0.3 };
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
  const { whole, half } = countStars(rating);

  return (
    <span
      role="img"
      aria-label={`${(rating / 20).toFixed(1)} out of 5`}
      className={cn('inline-flex shrink-0 [&_svg]:size-3.5', className)}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className="relative">
          <Star
            strokeWidth={0}
            className={i < whole ? 'fill-accent' : 'fill-overlay-heavy'}
          />
          {half && i === whole && (
            <StarHalf
              strokeWidth={0}
              className="absolute inset-0 fill-accent"
            />
          )}
        </span>
      ))}
    </span>
  );
};

export default SmallRating;
