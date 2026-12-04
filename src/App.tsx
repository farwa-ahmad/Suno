/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SunoProvider, useSuno } from './context/SunoContext';
import { ActiveCallScreen } from './screens/ActiveCallScreen';
import { CallHistoryScreen } from './screens/CallHistoryScreen';
import { CallOutcomeScreen } from './screens/CallOutcomeScreen';
import { DelegateCallScreen } from './screens/DelegateCallScreen';
import { DialerScreen } from './screens/DialerScreen';
import { HomeScreen } from './screens/HomeScreen';
import { HumanApprovalScreen } from './screens/HumanApprovalScreen';
import { IncomingCallScreen } from './screens/IncomingCallScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { PersonalMemoryScreen } from './screens/PersonalMemoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function SunoRouter() {
  const { screen } = useSuno();

  switch (screen) {
    case 'onboarding':
      return <OnboardingScreen />;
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
      <SunoRouter />
    </SunoProvider>
  );
}
