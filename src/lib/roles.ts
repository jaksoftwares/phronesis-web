/** Names for role keys from the API, as the Staff Console and permission matrix show them. */
const ROLE_NAMES: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  finance_admin: 'Finance Admin',
  academic_reviewer: 'Academic Reviewer',
  content_manager: 'Content Manager',
  support_agent: 'Support Agent',
  safeguarding_lead: 'Safeguarding Lead',
  teacher: 'Teacher',
  learner: 'Learner',
  guardian: 'Guardian',
};

/** Staff roles in the order the console lists them. */
export const STAFF_ROLES = [
  'super_admin',
  'admin',
  'finance_admin',
  'academic_reviewer',
  'content_manager',
  'support_agent',
  'safeguarding_lead',
] as const;

export function roleName(key: string): string {
  return ROLE_NAMES[key] ?? key;
}
