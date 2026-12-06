import { RoleTabs } from '@/components/RoleTabs';

export default function AsprakLayout() {
  return (
    <RoleTabs
      tabs={[
        {
          name: 'sesi',
          title: 'Sesi',
          icon: 'play-circle-outline',
          activeIcon: 'play-circle',
        },
        {
          name: 'jadwal',
          title: 'Jadwal',
          icon: 'calendar-blank-outline',
          activeIcon: 'calendar-blank',
        },
        {
          name: 'izin',
          title: 'Izin',
          icon: 'clipboard-text-outline',
          activeIcon: 'clipboard-text',
        },
        { name: 'peta', title: 'Peta', icon: 'map-outline', activeIcon: 'map' },
        {
          name: 'profil',
          title: 'Profil',
          icon: 'account-outline',
          activeIcon: 'account',
        },
      ]}
    />
  );
}
