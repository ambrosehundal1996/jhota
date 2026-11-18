import React, { useState } from 'react';
import { ConfirmSheet, IconButton } from '../../components';

interface Props {
  label: string;
  title: string;
  body: string;
}

export function InfoHint({ label, title, body }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton icon="info" tone="plain" size={32} accessibilityLabel={label} onPress={() => setOpen(true)} />
      <ConfirmSheet
        visible={open}
        title={title}
        message={body}
        onDismiss={() => setOpen(false)}
        actions={[{ label: 'Close', onPress: () => setOpen(false), variant: 'secondary' }]}
      />
    </>
  );
}
