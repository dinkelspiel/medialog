'use client';

import { Button } from '@/components/ui/button';
import { Link2, Share } from 'lucide-react';
import { toast } from 'sonner';

/** Sends the page on: the phone's own sheet where there is one, the clipboard elsewhere. */
const ShareButton = ({ path, title }: { path: string; title: string }) => {
  const share = async () => {
    const url = new URL(path, window.location.origin).href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('Address copied');
    } catch (error) {
      // Closing the share sheet without sending is no failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      toast.error('It couldn’t be copied. Take the address from the address bar.');
    }
  };

  return (
    <Button variant="outline" onClick={share}>
      <Link2 className="pointer-coarse:hidden" />
      <Share className="hidden pointer-coarse:block" />
      <span className="pointer-coarse:hidden">Copy address</span>
      <span className="hidden pointer-coarse:inline">Share</span>
    </Button>
  );
};

export default ShareButton;
