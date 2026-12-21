import type { DomainOption, ProjectDomain, QuestionPriority, RequirementCategory } from '../types/brief.ts';

export const DOMAIN_OPTIONS: DomainOption[] = [
  { id: 'website', label: 'Website', shortDesc: 'Marketing, portfolio, landing, or business site' },
  { id: 'webapp', label: 'Web App', shortDesc: 'Dashboard, SaaS, portal, or interactive tool' },
  { id: 'mobile', label: 'Mobile App', shortDesc: 'iOS, Android, or cross-platform app' },
  { id: 'design', label: 'UI/UX & Brand', shortDesc: 'Figma designs, redesign, or visual identity' },
  { id: 'general', label: 'General Project', shortDesc: 'Mixed or custom freelance deliverable' },
];

export interface DecisionSlot {
  slotKey: string;
  label: string;
  category: RequirementCategory;
  priority: QuestionPriority;
  whyItMatters: string;
  question: string;
  /** Whether this slot is considered a core blocker for Clarity Score */
  weight: number;
  domains: ProjectDomain[];
}

export const DECISION_SLOTS: DecisionSlot[] = [
  {
    slotKey: 'pages_or_screens',
    label: 'Pages / Screens / Scope Count',
    category: 'deliverable',
    priority: 'P0',
    whyItMatters: 'Without an explicit list of pages, screens, or deliverables, effort and pricing cannot be bounded.',
    question: 'How many exact pages/screens (and which specific ones) should be included in version 1?',
    weight: 16,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'core_features',
    label: 'Core Features & User Actions',
    category: 'feature',
    priority: 'P0',
    whyItMatters: 'Determines whether the project is static/informational or needs backend logic, forms, auth, or payments.',
    question: 'What exact actions must a user be able to perform (e.g., contact form, booking, login, payments, search)?',
    weight: 16,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'content_ownership',
    label: 'Content & Asset Ownership',
    category: 'content',
    priority: 'P0',
    whyItMatters: 'Missing copy, logos, and images are the #1 cause of launch delays and extra unquoted work.',
    question: 'Who will provide the final text copy, logo, photos, and brand assets — and when will they be ready?',
    weight: 12,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'timeline',
    label: 'Deadline / Target Launch Date',
    category: 'timeline',
    priority: 'P0',
    whyItMatters: 'Concrete dates define sprint pacing, milestones, and whether scope must be phased.',
    question: 'What is the exact target launch date (calendar date) and are there any hard event deadlines?',
    weight: 14,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'definition_of_done',
    label: 'Definition of Done & Approval',
    category: 'done_criteria',
    priority: 'P0',
    whyItMatters: 'Clear acceptance criteria and sign-off owner prevent endless revision loops.',
    question: 'What defines “done” for final sign-off, how many revision rounds do you expect, and who gives final approval?',
    weight: 10,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'budget',
    label: 'Budget Range / Pricing Model',
    category: 'budget',
    priority: 'P1',
    whyItMatters: 'Shapes build vs. template decisions, third-party tools, and phase prioritization.',
    question: 'What approximate budget range (and fixed-scope vs. milestone preference) are you working with?',
    weight: 8,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'target_audience',
    label: 'Target Audience & Goal',
    category: 'audience',
    priority: 'P1',
    whyItMatters: 'Informs copy tone, UX hierarchy, conversion goal, and device prioritization.',
    question: 'Who is the primary audience, and what is the #1 business goal (e.g., leads, bookings, sales, portfolio)?',
    weight: 6,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'platforms_or_tech',
    label: 'Hosting, Domain & Tech Constraints',
    category: 'technical',
    priority: 'P1',
    whyItMatters: 'Existing tech stacks, domains, hosting, or app-store accounts affect setup effort and ownership.',
    question: 'Do you already have a domain, hosting, preferred platform/stack, or app-store account — or should we recommend one?',
    weight: 6,
    domains: ['website', 'webapp', 'mobile', 'general'],
  },
  {
    slotKey: 'design_references',
    label: 'Brand Guide & Visual References',
    category: 'design',
    priority: 'P2',
    whyItMatters: 'Sharing references early cuts design guesswork and reduces rework.',
    question: 'Do you have brand guidelines (colors, fonts, logo) or 2–3 reference sites/apps you like?',
    weight: 5,
    domains: ['website', 'webapp', 'mobile', 'design'],
  },
  {
    slotKey: 'maintenance_handoff',
    label: 'Post-Launch Maintenance & Handoff',
    category: 'responsibility',
    priority: 'P2',
    whyItMatters: 'Clarifies who handles updates, backups, bugs, and future edits after delivery.',
    question: 'After launch, will your team manage updates internally, or do you want a handoff guide / ongoing maintenance plan?',
    weight: 4,
    domains: ['website', 'webapp', 'mobile', 'design', 'general'],
  },
  {
    slotKey: 'app_platforms',
    label: 'Target Mobile OS (iOS / Android)',
    category: 'technical',
    priority: 'P0',
    whyItMatters: 'Building for iOS only, Android only, or both changes QA and store-submission scope.',
    question: 'Should version 1 launch on Android, iOS, or both — and do you already have developer store accounts?',
    weight: 8,
    domains: ['mobile'],
  },
  {
    slotKey: 'design_deliverable_format',
    label: 'Design Source File Format',
    category: 'deliverable',
    priority: 'P0',
    whyItMatters: 'Clarifies whether handoff is Figma prototypes, static exports, or coded HTML/CSS.',
    question: 'What final files do you need delivered (e.g., editable Figma file, clickable prototype, exported PNG/SVG, or code)?',
    weight: 8,
    domains: ['design'],
  },
];

export function getSlotsForDomain(domain: ProjectDomain): DecisionSlot[] {
  return DECISION_SLOTS.filter((slot) => slot.domains.includes(domain));
}
