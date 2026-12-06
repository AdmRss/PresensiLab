import { RoleTabs } from '@/components/RoleTabs';

export default function PraktikanLayout() {
  return (
    <RoleTabs
      tabs={[
        {
          name: 'beranda',
          title: 'Beranda',
          icon: 'home-outline',
          activeIcon: 'home',
        },
        {
          name: 'jadwal',
          title: 'Jadwal',
          icon: 'calendar-blank-outline',
          activeIcon: 'calendar-blank',
        },
        { name: 'peta', title: 'Peta', icon: 'map-outline', activeIcon: 'map' },
        {
          name: 'riwayat',
          title: 'Riwayat',
          icon: 'history',
          activeIcon: 'history',
        },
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
