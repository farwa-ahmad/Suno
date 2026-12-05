import type { CapacitorConfig } from '@capacitor/cli';

// The Android app opens the live Suno site, so every web deploy reaches the app at once.
// Native code adds what a website can't do (call-style vibration, flashlight; later
// full-screen incoming calls through Firebase Cloud Messaging).
const LIVE_URL = 'https://suno-613851186351.us-central1.run.app';

const config: CapacitorConfig = {
  appId: 'pk.suno.app',
  appName: 'Suno',
  webDir: 'dist',
  server: {
    url: LIVE_URL,
    allowNavigation: [new URL(LIVE_URL).host],
  },
  android: {
    backgroundColor: '#132175',
  },
};

export default config;
