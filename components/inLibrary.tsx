import { Library } from 'lucide-react';
import { Badge } from './ui/badge';

/** In a poster's corner: you already have this one. */
const InLibrary = () => (
  <Badge variant="poster" className="px-1" title="In your library">
    <Library />
    <span className="sr-only">In your library</span>
  </Badge>
);

export default InLibrary;
