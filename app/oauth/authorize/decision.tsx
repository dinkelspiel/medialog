'use client';

import SubmitButton from '@/components/submitButton';
import { Check } from 'lucide-react';
import { useFormStatus } from 'react-dom';

/** Allow and Deny. The one that was chosen shows that it is working, and neither can be pressed twice. */
const Decision = () => {
  const { pending, data } = useFormStatus();
  const chosen = pending ? data?.get('decision') : null;

  return (
    <div className="flex flex-col gap-2">
      <SubmitButton
        type="submit"
        name="decision"
        value="allow"
        size="lg"
        isPending={chosen === 'allow'}
        disabled={pending}
      >
        <Check /> Allow
      </SubmitButton>
      <SubmitButton
        type="submit"
        name="decision"
        value="deny"
        size="lg"
        variant="outline"
        isPending={chosen === 'deny'}
        disabled={pending}
      >
        Deny
      </SubmitButton>
    </div>
  );
};

export default Decision;
