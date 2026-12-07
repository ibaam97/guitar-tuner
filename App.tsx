import { TunerScreen } from './src/components/TunerScreen';
import { PermissionGate } from './src/components/PermissionGate';
import { RootProviders } from './src/components/RootProviders';

export default function App() {
  return (
    <RootProviders>
      <PermissionGate>
        <TunerScreen />
      </PermissionGate>
    </RootProviders>
  );
}
