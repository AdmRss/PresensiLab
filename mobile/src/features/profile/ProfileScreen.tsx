import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { FormSection } from '@/components/FormSection';
import { Screen } from '@/components/Screen';
import { Chip } from '@/components/States';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePushPermission } from '@/features/push/usePushPermission';
import { useScope, type Role } from '@/features/scope/ScopeProvider';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

const roleLabel: Record<Role, string> = {
  aslab: 'Aslab',
  asprak: 'Asprak',
  praktikan: 'Praktikan',
};
const roleHome = {
  aslab: '/aslab/dashboard',
  asprak: '/asprak/sesi',
  praktikan: '/praktikan/beranda',
} as const;

// Shared Profil tab: identity, role switch (only roles granted by scope documents) and logout.
export function ProfileScreen() {
  const { profile, signOut } = useAuth();
  const { roles, activeRole, setActiveRole, managedCourseIds, activeCourseId, setActiveCourseId } =
    useScope();
  const notifications = usePushPermission();

  const switchRole = (role: Role) => {
    if (role === activeRole) return;
    setActiveRole(role);
    router.replace(roleHome[role]);
  };

  return (
    <Screen header={<AppBar title="Profil" />}>
      <View style={styles.card}>
        <Text style={[typography.headlineMd, styles.ink]}>{profile?.name}</Text>
        <Text style={[typography.monoSm, styles.secondary]}>NIM {profile?.nim}</Text>
        <Text style={[typography.bodyMd, styles.secondary]}>{profile?.email}</Text>
      </View>

      <FormSection title="Peran aktif">
        <View style={styles.chips}>
          {roles.map((role) => (
            <Chip
              key={role}
              label={roleLabel[role]}
              selected={role === activeRole}
              onPress={() => switchRole(role)}
            />
          ))}
        </View>
        {roles.length === 1 ? (
          <Text style={[typography.bodyMd, styles.secondary]}>
            Peran Asprak atau Aslab diberikan oleh Aslab/operator, bukan dipilih sendiri.
          </Text>
        ) : null}
      </FormSection>

      {activeRole === 'aslab' && managedCourseIds.length > 1 ? (
        <FormSection title="Mata kuliah">
          <View style={styles.chips}>
            {managedCourseIds.map((id) => (
              <Chip
                key={id}
                label={id}
                selected={id === activeCourseId}
                onPress={() => setActiveCourseId(id)}
              />
            ))}
          </View>
        </FormSection>
      ) : null}

      {notifications === 'denied' || notifications === 'blocked' ? (
        <FormSection title="Notifikasi">
          <Text style={[typography.bodyMd, styles.secondary]}>
            Notifikasi nonaktif. Status presensi, izin dan tagihan tetap terlihat di aplikasi.
          </Text>
          <Button
            variant="secondary"
            label="Buka Pengaturan"
            onPress={() => void Linking.openSettings()}
          />
        </FormSection>
      ) : null}

      <FormSection title="Akun">
        <Button variant="secondary" label="Keluar" onPress={signOut} />
      </FormSection>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});
