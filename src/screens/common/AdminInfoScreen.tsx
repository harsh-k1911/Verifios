import { Button, Muted, Screen, H1 } from '../../components/ui';
import { useAuth } from '../../lib/auth';

/** Admin tools (institution approval, verifier authorisation) are managed in the database for this version */
export default function AdminInfoScreen() {
  const { signOut } = useAuth();
  return (
    <Screen>
      <H1>Administrator</H1>
      <Muted style={{ marginBottom: 16 }}>
        Institution registration and verifier authorisation are managed from the database in this version.
      </Muted>
      <Button title="Log out" variant="outline" onPress={signOut} />
    </Screen>
  );
}
