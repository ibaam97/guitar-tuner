import type { AudioSource } from './AudioSource';
import { MicAudioSource } from './MicAudioSource';
import { SharedAudioSource } from './MultiplexAudioSource';
import { SyntheticAudioSource } from './SyntheticAudioSource';

export { SharedAudioSource } from './MultiplexAudioSource';

export const syntheticAudioSource = process.env.EXPO_PUBLIC_E2E === '1'
  ? new SyntheticAudioSource()
  : null;
const underlyingSource: AudioSource = syntheticAudioSource ?? new MicAudioSource();

export const sharedAudioSource = new SharedAudioSource(underlyingSource);
