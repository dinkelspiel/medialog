import { CircleAlert } from 'lucide-react';
import { ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';

const Error = ({
  title,
  children,
}: {
  title: ReactNode;
  children?: ReactNode;
}) => (
  <Alert variant="destructive">
    <CircleAlert />
    <AlertTitle>{title}</AlertTitle>
    {children && <AlertDescription>{children}</AlertDescription>}
  </Alert>
);

export default Error;
