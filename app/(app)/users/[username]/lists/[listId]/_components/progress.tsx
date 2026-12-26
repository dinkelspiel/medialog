import { Progress } from '@/components/ui/progress';

/** How much of a list is done: a bar and the count at its right. */
const CompletionProgress = ({
  done,
  total,
}: {
  done: number;
  total: number;
}) => (
  <div className="flex items-center gap-3">
    <Progress
      value={total > 0 ? Math.min(100, (done / total) * 100) : 0}
      aria-label={`${done} of ${total} completed`}
      className="flex-1"
    />
    <span className="shrink-0 text-small tabular-nums text-fg-secondary">
      {done} of {total}
    </span>
  </div>
);

export default CompletionProgress;
