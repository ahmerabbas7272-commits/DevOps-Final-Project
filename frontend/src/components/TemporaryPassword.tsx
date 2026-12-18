import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Modal } from './Modal';
import { Button } from './ui';

export interface NewCredentials {
  name: string;
  email: string;
  password: string;
}

export const TemporaryPassword = ({ credentials, onClose }: { credentials: NewCredentials; onClose: () => void }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(credentials.password);
    setCopied(true);
  };
  return (
    <Modal title="Temporary password" size="sm" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="text-ink-2 leading-relaxed">
        Give this password to {credentials.name}. It is shown only once, and they can change it from their profile.
      </p>
      <div className="bg-sunken mt-4 rounded-xl p-4">
        <p className="text-ink-2 text-[13px]">{credentials.email}</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <code data-testid="temporary-password" className="text-lg font-semibold">
            {credentials.password}
          </code>
          <Button variant="secondary" small icon={copied ? Check : Copy} onClick={copy}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
