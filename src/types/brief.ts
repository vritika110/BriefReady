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

export type ReplyChannel = 'whatsapp' | 'email' | 'chat';

export interface QuoteSpan {
  text: string;
  start: number;
  end: number;
  /** 0 = original pasted request, 1+ = follow-up client reply round */
  sourceRound?: number;
}

export interface ReviewItem {
  id: string;
  category: RequirementCategory;
  status: ItemStatus;
  title: string;
  detail: string;
  /** Exact verbatim quote verified against the original request or follow-up reply */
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
  /** Round number where this item was confirmed or resolved (0 = initial, 1+ = reply) */
  resolvedInRound?: number;
  /** Source engine tag */
  source?: 'deterministic' | 'llm-verified' | 'reply-verified' | 'manual';
}

export interface BriefField {
  id: string;
  slotKey: string;
  label: string;
  value: string;
  status: ItemStatus;
  quote?: QuoteSpan;
  userEdited?: boolean;
  resolvedInRound?: number;
}

export interface OriginalFieldBaseline {
  slotKey: string;
  label: string;
  value: string;
  status: ItemStatus;
  quoteText?: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  status: 'confirmed' | 'tbc';
  checked: boolean;
  quote?: QuoteSpan;
  notes?: string;
  userAdded?: boolean;
  resolvedInRound?: number;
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
  answeredInRound?: number;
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

export interface ChangeLogEntry {
  id: string;
  timestamp: string;
  round: number;
  kind:
    | 'slot_promoted'
    | 'unclear_resolved'
    | 'manual_edit'
    | 'llm_rejected'
    | 'pii_redacted'
    | 'scope_locked'
    | 'reply_applied'
    | 'duplicate_skipped';
  label: string;
  before?: string;
  after?: string;
  quote?: string;
  note?: string;
}

export interface ReplyMatchedSlot {
  slotKey: string;
  label: string;
  previousStatus: ItemStatus;
  previousValue: string;
  newValue: string;
  quote: QuoteSpan;
}

export interface ReplyRound {
  roundNumber: number;
  receivedAt: string;
  channel: ReplyChannel;
  replyText: string;
  fingerprint: string;
  beforeScore: number;
  afterScore: number;
  scoreDelta: number;
  matchedSlots: ReplyMatchedSlot[];
  resolvedUnclearQuotes: string[];
  newDeliverables: string[];
  rejectedClaimsCount: number;
  answeredQuestionsCount: number;
}

export interface HybridEngineMeta {
  mode: 'offline-deterministic' | 'hybrid-llm' | 'hybrid-fallback';
  backendUrl?: string;
  provider?: string;
  model?: string;
  promptInjectionDetected?: boolean;
  injectionWarnings?: string[];
  llmClaimCount?: number;
  llmRejectedCount?: number;
  piiMaskedCount?: number;
  latencyMs?: number;
  note?: string;
}

export interface FieldDiffRow {
  slotKey: string;
  label: string;
  originalValue: string;
  originalStatus: ItemStatus;
  currentValue: string;
  currentStatus: ItemStatus;
  changeType: 'unchanged' | 'promoted' | 'edited' | 'reopened';
  quoteText?: string;
  sourceRound?: number;
}

export interface ScopeSnapshot {
  schemaVersion: '1.0';
  snapshotId: string;
  lockedAt: string;
  contentHash: string;
  signedByBuilder: string;
  signedByClient: string;
  signOffNote: string;
  domain: ProjectDomain;
  projectTitle: string;
  rawRequest: string;
  baselineScore: number;
  finalScore: number;
  riskLabel: ClarityBreakdown['riskLabel'];
  clarity: ClarityBreakdown;
  briefFields: BriefField[];
  checklist: ChecklistItem[];
  diffs: FieldDiffRow[];
  rounds: Array<{
    roundNumber: number;
    receivedAt: string;
    channel: ReplyChannel;
    replyText: string;
    beforeScore: number;
    afterScore: number;
    scoreDelta: number;
    matchedCount: number;
  }>;
  changeLogCount: number;
  piiRedactedInSnapshot: boolean;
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
  /** Round 3 additions (optional for backward compatibility with R2 localStorage) */
  baselineFields?: OriginalFieldBaseline[];
  baselineScore?: number;
  rounds?: ReplyRound[];
  changeLog?: ChangeLogEntry[];
  engineMeta?: HybridEngineMeta;
  lockedSnapshot?: ScopeSnapshot | null;
}

export interface PiiEntity {
  token: string;
  category: 'email' | 'phone' | 'url' | 'name' | 'custom';
  original: string;
  count: number;
}

export interface PiiRedactionResult {
  originalText: string;
  redactedText: string;
  entities: PiiEntity[];
  tokenMap: Record<string, string>;
  totalReplacements: number;
  countsByCategory: Record<PiiEntity['category'], number>;
}

export interface SampleRequest {
  id: string;
  label: string;
  channel: string;
  domain: ProjectDomain;
  text: string;
  sampleFollowUp?: string;
}

export interface DomainOption {
  id: ProjectDomain;
  label: string;
  shortDesc: string;
}

export type ActiveTab = 'review' | 'brief' | 'questions' | 'rebrief' | 'signoff' | 'benchmark';
export type MessageFormat = 'whatsapp' | 'email';
