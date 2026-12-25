import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

/** The card around a poll or a challenge. */
const Widget = ({
  icon: Icon,
  name,
  state,
  action,
  children,
}: {
  icon: LucideIcon;
  name: string;
  /** For example "3d left". */
  state: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <Card className="flex flex-col gap-3 sm:p-4">
    <div className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-fg-tertiary" />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <h2 className="max-w-full font-semibold break-words">{name}</h2>
        <Badge>{state}</Badge>
      </div>
      {action}
    </div>
    {children}
  </Card>
);

export default Widget;
