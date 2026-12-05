/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SunoProvider, useSuno } from './context/SunoContext';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ActiveCallScreen } from './screens/ActiveCallScreen';
import { CallHistoryScreen } from './screens/CallHistoryScreen';
import { CallOutcomeScreen } from './screens/CallOutcomeScreen';
import { DelegateCallScreen } from './screens/DelegateCallScreen';
import { DialerScreen } from './screens/DialerScreen';
import { HomeScreen } from './screens/HomeScreen';
import { HumanApprovalScreen } from './screens/HumanApprovalScreen';
import { IncomingCallScreen } from './screens/IncomingCallScreen';
import { InstallSunoScreen } from './screens/InstallSunoScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PersonalMemoryScreen } from './screens/PersonalMemoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useSuno();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 w-full bg-warning-container dark:bg-dark-tertiary-container border-b border-warning/30 dark:border-dark-tertiary/40 text-on-warning-container dark:text-dark-on-tertiary-container px-4 py-2 text-center font-label text-label-sm flex items-center justify-center gap-2"
    >
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        wifi_off
      </span>
      <span>{t.offlineBanner}</span>
    </div>
  );
}

function SunoRouter() {
  const { screen } = useSuno();

  switch (screen) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'install':
      return <InstallSunoScreen />;
    case 'home':
      return <HomeScreen />;
    case 'dialer':
      return <DialerScreen />;
    case 'delegate':
      return <DelegateCallScreen />;
    case 'incoming':
      return <IncomingCallScreen />;
    case 'active-call':
      return <ActiveCallScreen />;
    case 'human-approval':
      return <HumanApprovalScreen />;
    case 'call-outcome':
      return <CallOutcomeScreen />;
    case 'call-history':
      return <CallHistoryScreen />;
    case 'memory':
      return <PersonalMemoryScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <HomeScreen />;
  }
}

export default function App() {
  return (
    <SunoProvider>
      <OfflineIndicator />
      <SunoRouter />
    </SunoProvider>
  );
}
