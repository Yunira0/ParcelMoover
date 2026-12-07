// One signed-in staff member; their roles decide which sections of the app they get.
export type StaffUser = {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  roles: string[];
  mustChangePassword?: boolean;
  locationName?: string | null;
};

export type Section = 'hub' | 'sales' | 'rider';

// Opened first when an account has more than one of these roles.
export const SECTION_ORDER: Section[] = ['hub', 'sales', 'rider'];

export const SECTION_LABELS: Record<Section, string> = { hub: 'Hub', sales: 'Sales', rider: 'Rider' };

export function sectionsFor(roles: string[]): Section[] {
  return SECTION_ORDER.filter((section) =>
    section === 'hub' ? roles.includes('admin') || roles.includes('super_admin') : roles.includes(section),
  );
}
