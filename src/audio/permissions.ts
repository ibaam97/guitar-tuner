import { Linking } from 'react-native';
import { AudioManager, type PermissionStatus } from 'react-native-audio-api';

export type MicPermission = 'granted' | 'denied' | 'undetermined';

function toMicPermission(status: PermissionStatus): MicPermission {
  switch (status) {
    case 'Granted':
      return 'granted';
    case 'Denied':
      return 'denied';
    default:
      return 'undetermined';
  }
}

export async function checkMicPermission(): Promise<MicPermission> {
  return toMicPermission(await AudioManager.checkRecordingPermissions());
}

/** Shows the OS prompt when possible. After a hard denial the OS returns 'denied' without prompting. */
export async function requestMicPermission(): Promise<MicPermission> {
  return toMicPermission(await AudioManager.requestRecordingPermissions());
}

export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}
