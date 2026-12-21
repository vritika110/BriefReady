export type ProjectDomain =
  | 'website'
  | 'webapp'
  | 'mobile'
  | 'design'
  | 'general';

export type ItemStatus = 'confirmed' | 'unclear' | 'missing';

export type RequirementCategory =
  | 'deliverable'
  | 'feature'
  | 'constraint'
  | 'timeline'
  | 'budget'
  | 'responsibility'
  | 'audience'
  | 'content'
  | 'design'
  | 'technical'
  | 'done_criteria'
  | 'ambiguity';

export type QuestionPriority = 'P0' | 'P1' | 'P2';

export interface QuoteSpan {
  text: string;
  start: number;
  end: number;
}

export interface ReviewItem {
  id: string;
  category: RequirementCategory;
  status: ItemStatus;
  title: string;
  detail: string;
  /** Exact verbatim quote verified against the original pasted request */
  quote?: QuoteSpan;
  /** Explanation of why a phrase is vague or why a decision matters */
  reason?: string;
  /** Suggested clarification prompt linked to this item */
  clarificationHint?: string;
  /** True when the user manually edited or resolved this item */
  userEdited?: boolean;
  /** User-supplied confirmation note when manually promoted */
  userNote?: string;
  /** Indicates whether the grounding gate downgraded an unverified claim */
  groundingNote?: string;
  /** Maps back to a domain decision slot key when applicable */
  slotKey?: string;
}

export interface BriefField {
  id: string;
  slotKey: string;
  label: string;
  value: string;
  status: ItemStatus;
  quote?: QuoteSpan;
  userEdited?: boolean;
}

export interface ChecklistItem {
  id: string;
  label: string;
  status: 'confirmed' | 'tbc';
  checked: boolean;
  quote?: QuoteSpan;
  notes?: string;
  userAdded?: boolean;
}

export interface ClientQuestion {
  id: string;
  priority: QuestionPriority;
  topic: string;
  question: string;
  whyItMatters: string;
  include: boolean;
  linkedItemId?: string;
  sourceQuote?: string;
  userAdded?: boolean;
}

export interface ClarityBreakdown {
  score: number;
  riskLabel: 'High Risk' | 'Needs Clarification' | 'Mostly Clear';
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  rejectedUnverifiedCount: number;
  slotCoveragePct: number;
  explanation: string;
}

export interface BriefAnalysis {
  id: string;
  analyzedAt: string;
  domain: ProjectDomain;
  rawRequest: string;
  projectTitle: string;
  summaryLine: string;
  items: ReviewItem[];
  briefFields: BriefField[];
  checklist: ChecklistItem[];
  questions: ClientQuestion[];
  clarity: ClarityBreakdown;
  engineLabel: string;
}

export interface SampleRequest {
  id: string;
  label: string;
  channel: string;
  domain: ProjectDomain;
  text: string;
}

export interface DomainOption {
  id: ProjectDomain;
  label: string;
  shortDesc: string;
}

export type ActiveTab = 'review' | 'brief' | 'questions';
export type MessageFormat = 'whatsapp' | 'email';
