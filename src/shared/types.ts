export type CadenceMode = "5day" | "1day" | "sandbox";
export type SessionStatus = "active" | "completed" | "unsubscribed";
export type ActionType = "approve" | "adapt" | "snooze" | "dismiss";
export type ConfidenceLevel = "high" | "moderate" | "exploratory";
/** "agreed": a step was chosen but cannot have had an effect yet. */
export type SignalSeverity = "attention" | "watch" | "agreed" | "positive";

export type DataSourceId =
  | "email"
  | "calendar"
  | "chat"
  | "hris"
  | "engagement_survey"
  | "learning"
  | "social"
  | "delivery"
  | "ona"
  | "goals";

export type DomainId =
  | "psychological_safety"
  | "collaborative_overload"
  | "role_clarity_goals"
  | "coaching_empowerment"
  | "justice_progression"
  | "onboarding_integration"
  | "feedback_recognition"
  | "capability_transfer";

export interface SkillRating {
  skill: string;
  current: number; // 1–5
  target: number; // 1–5
}

export interface EmployeeRecord {
  id: string;
  name: string;
  role: string;
  level: string;
  location: string;
  workMode: "Hybrid" | "Remote" | "Onsite";
  companyTenureYears: number;
  positionTenureMonths: number;
  salaryEur: number;
  bandMidpointEur: number;
  compaRatio: number;
  lastBonusPct: number;
  evalHistory: Array<{ year: number; rating: "Exceeds" | "Meets+" | "Meets" | "New Hire" }>;
  careerAmbition: string;
  lastPromotionMonthsAgo: number | null;
  skipLevelMeetingsLast9Months: number;
  skills: SkillRating[];
  onboardingDay?: number;
}

export interface EmailThreadRecord {
  id: string;
  date: string;
  from: string;
  to: string[];
  cc: string[];
  subject: string;
  snippet: string;
  responseLatencyHours: number;
  managerCcFlag: boolean;
  tags: string[];
}

export interface CalendarMetricsRecord {
  employeeId: string;
  employeeName: string;
  oneOnOnesScheduledLast4Weeks: number;
  oneOnOnesCompletedLast4Weeks: number;
  oneOnOnesCancelledByManager: number;
  managerAttendedRoutineMeetingsPct: number;
  managerCcOutboundEmailsPct: number;
  weeklyMeetingHours: number;
  backToBackHoursPerWeek: number;
  dailyFocusBlockHours: number;
}

export interface CalendarEventSample {
  id: string;
  date: string;
  title: string;
  participants: string[];
  type: "1:1" | "team_sync" | "project_working" | "stakeholder" | "skip_level" | "focus_block";
  status: "completed" | "cancelled_by_manager" | "rescheduled" | "upcoming";
  note: string;
}

export interface ChatActivityRecord {
  employeeId: string;
  employeeName: string;
  publicChannelMessages30d: number;
  voiceSharePct: number;
  unansweredQuestionsWaitHoursAvg: number;
  inboundHelpMentions30d: number;
  outboundHelpMentions30d: number;
}

export interface ChatExcerpt {
  id: string;
  channel: string;
  date: string;
  author: string;
  message: string;
  contextNote: string;
  privacyNote: string;
}

export interface SurveyDimensionYear {
  year: number;
  dimension: string;
  domainId: DomainId | "overall_engagement";
  teamMean: number;
  companyBenchmark: number;
  respondents: number;
  teamSize: number;
}

export interface SurveyOpenTheme {
  year: number;
  theme: string;
  mentions: number;
  sentiment: "constructive" | "concern" | "mixed";
  anonymizedSummary: string;
  suppressedNote: string;
}

export interface LearningResource {
  id: string;
  title: string;
  source: string;
  url: string;
  type: "External Open Resource" | "Internal Playbook" | "LMS Course";
  durationMinutes: number;
  domainId: DomainId;
  summary: string;
}

export interface LearningActivityRecord {
  employeeId: string;
  employeeName: string;
  courseTitle: string;
  completedDate: string;
  weeksSinceCompletion: number;
  appliedToLiveTicket: boolean;
  complianceOnly: boolean;
  skillMapped: string;
}

export interface SocialPostRecord {
  id: string;
  date: string;
  author: string;
  channel: string;
  category: "recognition" | "knowledge_share" | "org_update";
  mentionedEmployees: string[];
  workModeOfRecognized?: "Hybrid" | "Remote" | "Onsite";
  excerpt: string;
  reactions: number;
}

export interface DeliveryMetricRecord {
  employeeId: string;
  employeeName: string;
  activeWipItems: number;
  blockingReviewsOwned: number;
  shareOfTeamBlockingReviewsPct: number;
  highImpactShipmentsQuarter: number;
  publicRecognitionsQuarter: number;
  duplicateMetricWorkFlag: boolean;
  cycleTimeDaysAvg: number;
}

export interface CollaborationEdgeRecord {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  toExternalTeam?: string;
  weight: number; // weekly interaction intensity 1–10
  direction: "inbound_help" | "peer_collab" | "cross_team_bridge";
}

export interface TeamGoalRecord {
  id: string;
  objective: string;
  sponsor: string;
  owners: string[];
  status: "aligned" | "conflicting_definition" | "at_risk" | "on_track";
  clarityScore: number; // 1–5
  conflictNote?: string;
}

export interface MetricTrend {
  id: string;
  label: string;
  unit: string;
  decimals: number;
  betterWhen: "lower" | "higher";
  /** Weekly values; week 1 is the first week of the simulated quarter, weeks <= 0 are the weeks before it. */
  points: Array<{ week: number; value: number }>;
  reference?: { label: string; value: number };
  /** Quarter week in which the manager's decision started to take effect, if any. */
  decisionWeek?: number;
  /** What the same metric would have done without the step, from the week it started. Only a simulator knows this. */
  withoutStep?: Array<{ week: number; value: number }>;
}

export interface WorldState {
  companyName: string;
  teamName: string;
  managerName: string;
  simulatedDateLabel: string;
  /** Checkpoint (brief) number 1–5. */
  day: number;
  /** Quarter week the checkpoint stands for (1–12). */
  week: number;
  /** ISO date of the checkpoint (Monday of that week). */
  asOfDate: string;
  employees: EmployeeRecord[];
  emailThreads: EmailThreadRecord[];
  calendarMetrics: CalendarMetricsRecord[];
  calendarEvents: CalendarEventSample[];
  chatActivity: ChatActivityRecord[];
  chatExcerpts: ChatExcerpt[];
  engagementSurvey: SurveyDimensionYear[];
  surveyThemes: SurveyOpenTheme[];
  learningCatalog: LearningResource[];
  learningActivity: LearningActivityRecord[];
  socialPosts: SocialPostRecord[];
  deliveryMetrics: DeliveryMetricRecord[];
  collaborationEdges: CollaborationEdgeRecord[];
  teamGoals: TeamGoalRecord[];
  metricTrends: MetricTrend[];
}

export interface SignalEvidenceItem {
  source: DataSourceId;
  sourceLabel: string;
  metric: string;
  value: string;
  comparator: string;
  recordRef: string;
}

export interface SignalResearchBasis {
  citation: string;
  finding: string;
  /** What the study does not tell you about this case. */
  limit: string;
}

/**
 * Why a number is worth a manager's attention. A signal has to answer all four before it is raised;
 * a weak answer is stated as such and lowers the confidence.
 */
export interface SignalReasons {
  /** Several sources pointing the same way. */
  sources: string;
  /** A fair comparison. */
  comparison: string;
  /** A pattern that holds, not a one-off. */
  duration: string;
  /** Why this week. */
  timing: string;
}

export interface SignalActionOption {
  id: string;
  type: ActionType;
  label: string;
  description: string;
  draftTitle?: string;
  draftBody?: string;
}

export interface ProactiveSignal {
  id: string;
  day: number;
  domainId: DomainId;
  domainLabel: string;
  severity: SignalSeverity;
  /** Replaces the default label of the severity, e.g. "False alarm". */
  statusLabel?: string;
  confidence: ConfidenceLevel;
  confidenceRationale: string;
  title: string;
  /** Email-safe title/summary for sensitive signals (e.g. pay): full detail stays in the dashboard. */
  emailTitle?: string;
  emailSummary?: string;
  summary: string;
  reasons?: SignalReasons;
  whyItMatters: string;
  evidence: SignalEvidenceItem[];
  alternativeExplanations: string[];
  privacyGuardrail: string;
  research: SignalResearchBasis;
  learningResourceId: string;
  actions: SignalActionOption[];
  adaptiveNote?: string;
  /** Id of a MetricTrend in world.metricTrends that shows how this signal developed. */
  trendId?: string;
}

/** What happened to an earlier signal since it was raised. */
export interface FollowUpItem {
  signalId: string;
  raisedDay: number;
  raisedWeek: number;
  topic: string;
  line: string;
  decision: string;
  tone: "better" | "worse" | "steady";
  /** Replaces the default label of the tone, e.g. "Too early to tell". */
  label?: string;
}

/** Something the agent noticed and deliberately did not raise. */
export interface HeldBackItem {
  noticed: string;
  reason: string;
}

/** One line of the quarter review: before/after next to what would have happened anyway. */
export interface ReviewRow {
  signalId: string;
  trendId: string;
  topic: string;
  acted: boolean;
  text: string;
}

export interface RecordedAction {
  signalId: string;
  day: number;
  actionType: ActionType;
  actionId: string;
  actionLabel: string;
  customNote?: string | null;
  createdAt: string;
}

export interface EmailLogItem {
  id: string;
  day: number;
  subject: string;
  preheader: string;
  htmlBody: string;
  textBody: string;
  recipientEmail: string | null;
  provider: "cloudflare" | "resend" | "simulated";
  deliveryStatus: "sent" | "simulated" | "failed";
  errorMessage: string | null;
  sentAt: string;
}

export interface SessionSnapshot {
  session: {
    token: string;
    managerName: string;
    emailMasked: string | null;
    cadence: CadenceMode;
    currentDay: number;
    status: SessionStatus;
    realEmailEnabled: boolean;
    createdAt: string;
    nextSendAt: string | null;
    lastSentAt: string | null;
  };
  world: WorldState;
  signals: ProactiveSignal[];
  actions: RecordedAction[];
  followUps: FollowUpItem[];
  heldBack: HeldBackItem[];
  review: ReviewRow[];
  emails: EmailLogItem[];
  systemCapabilities: {
    realEmailConfigured: boolean;
    emailProviderName: string;
  };
}
