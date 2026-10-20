import { AudioManager } from 'react-native-audio-api';

let configured = false;

/**
 * iOS: `playAndRecord` lets the reference tone play while the mic is open;
 * `measurement` mode disables AGC and voice processing, which would otherwise
 * colour the signal and fight the RMS gate.
 */
export function configureAudioSession(): void {
  if (configured) return;
  AudioManager.setAudioSessionOptions({
    iosCategory: 'playAndRecord',
    iosMode: 'measurement',
    iosOptions: ['defaultToSpeaker', 'allowBluetoothA2DP'],
  });
  configured = true;
}
