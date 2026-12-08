'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { CapacitorPasskey } from '@capgo/capacitor-passkey';

export default function PasskeyShim() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    CapacitorPasskey.autoShimWebAuthn().catch((err) => {
      console.error('Failed to initialize CapacitorPasskey shim:', err);
    });
  }, []);

  return null;
}