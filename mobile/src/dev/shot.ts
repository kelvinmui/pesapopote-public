import {Platform, Settings} from 'react-native';

/**
 * Debug-only screenshot hook. Launch the iOS simulator build with
 *   xcrun simctl launch <udid> com.pesapopote.app -ppShot <URL-encoded JSON of {token, route, params}>
 * to sign in with a dev token and open straight on a screen. Never active in release builds.
 */
export type DevShot = {token?: string; route?: string; params?: object};

function read(): DevShot | null {
  if (!__DEV__ || Platform.OS !== 'ios') {
    return null;
  }
  try {
    const raw: unknown = Settings.get('ppShot');
    return typeof raw === 'string' ? (JSON.parse(decodeURIComponent(raw)) as DevShot) : null;
  } catch {
    return null;
  }
}

export const devShot = read();
