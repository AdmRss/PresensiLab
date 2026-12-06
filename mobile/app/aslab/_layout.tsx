import { RoleTabs } from '@/components/RoleTabs';

export default function AslabLayout() {
  return (
    <RoleTabs
      tabs={[
        {
          name: 'dashboard',
          title: 'Dashboard',
          icon: 'view-dashboard-outline',
          activeIcon: 'view-dashboard',
        },
        {
          name: 'lab',
          title: 'Lab',
          icon: 'flask-outline',
          activeIcon: 'flask',
        },
        {
          name: 'impor',
          title: 'Impor',
          icon: 'file-upload-outline',
          activeIcon: 'file-upload',
        },
        {
          name: 'keuangan',
          title: 'Keuangan',
          icon: 'receipt-text-outline',
          activeIcon: 'receipt-text',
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
