import { Injectable } from '@nestjs/common';
import { AppealService } from '../appeal/appeal.service';
import { GiftBatchService } from '../gift-batch/gift-batch.service';
import {
  GiftStagingListItem,
  GiftStagingService,
} from '../gift-staging/gift-staging.service';
import { OpportunityService } from '../opportunity/opportunity.service';
import { RecurringAgreementService } from '../recurring-agreement/recurring-agreement.service';
import { TaskService } from '../task/task.service';
import {
  AssistantPriorityCard,
  DailyPrioritiesResponse,
  AssistantSignalDetailResponse,
  AssistantSignalType,
  AssistantSignalsResponse,
} from './assistant.types';

type AppealRecord = {
  id: string;
  name?: string;
  startDate?: string | null;
  giftCount?: number | null;
  donorCount?: number | null;
  raisedAmountValue?: number | null;
  lastGiftAt?: string | null;
};

type GiftBatchRecord = {
  id: string;
  name?: string;
  status?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  totalCount?: number | null;
};

type OpportunityRecord = {
  id: string;
  name?: string;
  stage?: string;
  closeDate?: string;
  opportunityType?: string;
  companyName?: string;
};

type RecurringAgreementRecord = {
  id: string;
  status?: string;
  nextExpectedAt?: string;
  contactId?: string;
};

type TaskRecord = {
  id: string;
  title?: string;
  dueAt?: string | null;
  status?: string | null;
};

type SourceResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      source: string;
    };

const SUPPORTED_PROMPT = 'What are my priorities for today?';
const RECENT_WINDOW_DAYS = 3;
const HIGH_VALUE_GIFT_THRESHOLD_MICROS = 1_000_000_000;
const CLOSED_TASK_STATUSES = new Set(['done', 'completed', 'canceled', 'cancelled']);
const OPEN_BATCH_STATUSES = new Set(['open', 'review', 'reviewing', 'processing']);
const PROCESSED_STAGING_STATUSES = new Set(['processed']);
const CLOSED_OPPORTUNITY_STAGES = new Set(['closed_won', 'closed_lost', 'won', 'lost']);

@Injectable()
export class AssistantService {
  constructor(
    private readonly appealService: AppealService,
    private readonly giftBatchService: GiftBatchService,
    private readonly giftStagingService: GiftStagingService,
    private readonly opportunityService: OpportunityService,
    private readonly recurringAgreementService: RecurringAgreementService,
    private readonly taskService: TaskService,
  ) {}

  async getDailyPriorities(now = new Date()): Promise<DailyPrioritiesResponse> {
    const signalSnapshot = await this.getDailySignals(now);

    return {
      generatedAt: signalSnapshot.generatedAt,
      supportedPrompt: signalSnapshot.supportedPrompt,
      title: "Today's priorities",
      summary: this.buildSummary(signalSnapshot.signals),
      priorities: signalSnapshot.signals,
      incompleteSources: signalSnapshot.incompleteSources,
    };
  }

  async getDailySignals(now = new Date()): Promise<AssistantSignalsResponse> {
    const [
      appealsResult,
      opportunitiesResult,
      batchesResult,
      stagingResult,
      recurringResult,
      tasksResult,
    ] = await Promise.all([
      this.fetchAppeals(),
      this.fetchOpportunities(),
      this.fetchGiftBatches(),
      this.fetchGiftStaging(),
      this.fetchRecurringAgreements(),
      this.fetchTasks(),
    ]);

    const incompleteSources = [
      appealsResult,
      opportunitiesResult,
      batchesResult,
      stagingResult,
      recurringResult,
      tasksResult,
    ]
      .filter((result): result is Extract<SourceResult<unknown>, { ok: false }> => !result.ok)
      .map((result) => result.source);

    const signals = [
      appealsResult.ok ? this.buildAppealSignal(appealsResult.data, now) : null,
      opportunitiesResult.ok
        ? this.buildOpportunitySignal(opportunitiesResult.data, now)
        : null,
      batchesResult.ok ? this.buildGiftBatchSignal(batchesResult.data, now) : null,
      stagingResult.ok ? this.buildHighValueGiftSignal(stagingResult.data, now) : null,
      recurringResult.ok
        ? this.buildRecurringSignal(recurringResult.data, now)
        : null,
      tasksResult.ok ? this.buildTaskSignal(tasksResult.data, now) : null,
    ].filter((signal): signal is AssistantPriorityCard => Boolean(signal));

    return {
      generatedAt: now.toISOString(),
      supportedPrompt: SUPPORTED_PROMPT,
      signals,
      incompleteSources,
    };
  }

  async getSignalDetail(
    signal: AssistantSignalType,
    now = new Date(),
  ): Promise<AssistantSignalDetailResponse> {
    const signalSnapshot = await this.getDailySignals(now);

    return {
      generatedAt: signalSnapshot.generatedAt,
      supportedPrompt: signalSnapshot.supportedPrompt,
      signal:
        signalSnapshot.signals.find((entry) => entry.signal === signal) ?? null,
      incompleteSources: signalSnapshot.incompleteSources,
    };
  }

  private async fetchAppeals(): Promise<SourceResult<AppealRecord[]>> {
    try {
      const response = (await this.appealService.listAppeals({
        limit: 25,
        sort: 'startDate:desc',
      })) as {
        data?: {
          appeals?: unknown[];
        };
      };

      const appeals = Array.isArray(response?.data?.appeals)
        ? response.data.appeals
        : [];

      return {
        ok: true,
        data: appeals
          .map((entry) => this.toAppealRecord(entry))
          .filter((entry): entry is AppealRecord => Boolean(entry)),
      };
    } catch {
      return { ok: false, source: 'appeals' };
    }
  }

  private async fetchGiftBatches(): Promise<SourceResult<GiftBatchRecord[]>> {
    try {
      const response = (await this.giftBatchService.listGiftBatches({
        limit: 25,
        sort: 'createdAt:desc',
      })) as {
        data?: {
          giftBatches?: unknown[];
        };
      };

      const giftBatches = Array.isArray(response?.data?.giftBatches)
        ? response.data.giftBatches
        : [];

      return {
        ok: true,
        data: giftBatches
          .map((entry) => this.toGiftBatchRecord(entry))
          .filter((entry): entry is GiftBatchRecord => Boolean(entry)),
      };
    } catch {
      return { ok: false, source: 'giftBatches' };
    }
  }

  private async fetchOpportunities(): Promise<SourceResult<OpportunityRecord[]>> {
    try {
      const response = (await this.opportunityService.searchOpportunities({
        limit: 25,
        opportunityType: 'Grant',
      })) as {
        data?: {
          opportunities?: unknown[];
        };
      };

      const opportunities = Array.isArray(response?.data?.opportunities)
        ? response.data.opportunities
        : [];

      return {
        ok: true,
        data: opportunities
          .map((entry) => this.toOpportunityRecord(entry))
          .filter((entry): entry is OpportunityRecord => Boolean(entry)),
      };
    } catch {
      return { ok: false, source: 'opportunities' };
    }
  }

  private async fetchGiftStaging(): Promise<SourceResult<GiftStagingListItem[]>> {
    try {
      const response = await this.giftStagingService.listGiftStaging({
        limit: 50,
        sort: 'updatedAt:desc',
      });
      return { ok: true, data: response.data };
    } catch {
      return { ok: false, source: 'giftStaging' };
    }
  }

  private async fetchRecurringAgreements(): Promise<SourceResult<RecurringAgreementRecord[]>> {
    try {
      const response = (await this.recurringAgreementService.listAgreements({
        limit: 50,
      })) as {
        data?: {
          recurringAgreements?: unknown[];
        };
      };

      const agreements = Array.isArray(response?.data?.recurringAgreements)
        ? response.data.recurringAgreements
        : [];

      return {
        ok: true,
        data: agreements
          .map((entry) => this.toRecurringAgreementRecord(entry))
          .filter((entry): entry is RecurringAgreementRecord => Boolean(entry)),
      };
    } catch {
      return { ok: false, source: 'recurringAgreements' };
    }
  }

  private async fetchTasks(): Promise<SourceResult<TaskRecord[]>> {
    try {
      const response = (await this.taskService.listTasks({
        limit: 50,
        sort: 'dueAt:asc',
      })) as {
        data?: {
          tasks?: unknown[];
        };
      };

      const tasks = Array.isArray(response?.data?.tasks) ? response.data.tasks : [];

      return {
        ok: true,
        data: tasks
          .map((entry) => this.toTaskRecord(entry))
          .filter((entry): entry is TaskRecord => Boolean(entry)),
      };
    } catch {
      return { ok: false, source: 'tasks' };
    }
  }

  private buildAppealSignal(
    appeals: AppealRecord[],
    now: Date,
  ): AssistantPriorityCard | null {
    const recentAppeals = appeals.filter((appeal) => {
      const startDate = this.parseDate(appeal.startDate);
      if (!startDate) {
        return false;
      }

      const daysSinceStart = this.diffInDays(startDate, now);
      return daysSinceStart >= 0 && daysSinceStart < RECENT_WINDOW_DAYS;
    });

    const activeAppeal = recentAppeals.find((appeal) => this.hasAppealActivity(appeal, now));
    if (!activeAppeal) {
      return null;
    }

    return {
      id: `appeal-${activeAppeal.id}`,
      signal: 'appeal_recent_launch',
      priority: 'high',
      headline: `${activeAppeal.name ?? 'An appeal'} launched recently and is already generating donor activity.`,
      detail: `Started ${this.formatRelativeDate(activeAppeal.startDate, now)} and has early donor movement worth checking today.`,
      count: 1,
      action: {
        kind: 'local_view',
        label: 'Open appeals',
        view: 'appeals',
      },
      evidence: [
        {
          id: activeAppeal.id,
          label: activeAppeal.name ?? 'Recent appeal',
          meta: this.buildAppealMeta(activeAppeal),
        },
      ],
    };
  }

  private buildGiftBatchSignal(
    batches: GiftBatchRecord[],
    now: Date,
  ): AssistantPriorityCard | null {
    const openBatches = batches.filter((batch) => {
      const status = (batch.status ?? '').trim().toLowerCase();
      if (!OPEN_BATCH_STATUSES.has(status)) {
        return false;
      }
      const createdAt = this.parseDate(batch.createdAt);
      if (!createdAt) {
        return false;
      }
      const daysSinceCreated = this.diffInDays(createdAt, now);
      return daysSinceCreated >= 0 && daysSinceCreated < RECENT_WINDOW_DAYS;
    });

    if (openBatches.length === 0) {
      return null;
    }

    const topBatches = openBatches.slice(0, 3);

    return {
      id: 'gift-batches-open',
      signal: 'open_gift_batches',
      priority: 'high',
      headline:
        openBatches.length === 1
          ? 'A weekend response batch is waiting for review this morning.'
          : `${openBatches.length} response batches are waiting for review this morning.`,
      detail: 'Open recent batches are still sitting in the queue and should be checked before the day gets busy.',
      count: openBatches.length,
      action: {
        kind: 'local_view',
        label: 'Open staging queue',
        view: 'queue',
      },
      evidence: topBatches.map((batch) => ({
        id: batch.id,
        label: batch.name ?? 'Unnamed batch',
        meta: this.buildGiftBatchMeta(batch, now),
      })),
    };
  }

  private buildOpportunitySignal(
    opportunities: OpportunityRecord[],
    now: Date,
  ): AssistantPriorityCard | null {
    const todayKey = this.toDateKey(now);
    const dueOpportunities = opportunities.filter((opportunity) => {
      if (this.toDateKey(opportunity.closeDate) !== todayKey) {
        return false;
      }

      const normalizedStage = (opportunity.stage ?? '').trim().toLowerCase();
      return !CLOSED_OPPORTUNITY_STAGES.has(normalizedStage);
    });

    if (dueOpportunities.length === 0) {
      return null;
    }

    const topOpportunities = dueOpportunities.slice(0, 3);

    return {
      id: 'opportunity-deadlines',
      signal: 'opportunity_deadline_today',
      priority: 'high',
      headline:
        dueOpportunities.length === 1
          ? 'A grant application deadline is today and needs attention.'
          : `${dueOpportunities.length} grant application deadlines land today and need attention.`,
      detail:
        'At least one active funding opportunity has its close date today, so the grants pipeline should be checked early.',
      count: dueOpportunities.length,
      action: {
        kind: 'external_url',
        label: 'Open grants pipeline',
        url: '/objects/opportunities',
      },
      evidence: topOpportunities.map((opportunity) => ({
        id: opportunity.id,
        label: opportunity.name ?? 'Untitled opportunity',
        meta: this.buildOpportunityMeta(opportunity),
      })),
    };
  }

  private buildHighValueGiftSignal(
    stagingItems: GiftStagingListItem[],
    now: Date,
  ): AssistantPriorityCard | null {
    const highValueItems = stagingItems.filter((item) => {
      const amountMicros = typeof item.amountMicros === 'number' ? item.amountMicros : 0;
      if (amountMicros < HIGH_VALUE_GIFT_THRESHOLD_MICROS) {
        return false;
      }

      const processingStatus = (item.processingStatus ?? '').trim().toLowerCase();
      if (PROCESSED_STAGING_STATUSES.has(processingStatus)) {
        return false;
      }

      const activityDate = this.parseDate(item.updatedAt ?? item.createdAt ?? item.giftDate);
      if (!activityDate) {
        return false;
      }

      const daysSinceActivity = this.diffInDays(activityDate, now);
      return daysSinceActivity >= 0 && daysSinceActivity < RECENT_WINDOW_DAYS;
    });

    if (highValueItems.length === 0) {
      return null;
    }

    const topItems = highValueItems.slice(0, 3);

    return {
      id: 'high-value-staging',
      signal: 'high_value_staging_gifts',
      priority: 'high',
      headline:
        highValueItems.length === 1
          ? 'A high-value donor gift has arrived and needs logging or follow-up.'
          : `${highValueItems.length} high-value donor gifts have arrived and need logging or follow-up.`,
      detail:
        'Recent large gifts are still in the working queue, so they are worth reviewing before stewardship slips.',
      count: highValueItems.length,
      action: {
        kind: 'local_view',
        label: 'Open staging queue',
        view: 'queue',
      },
      evidence: topItems.map((item) => ({
        id: item.id,
        label: this.buildGiftStagingLabel(item),
        meta: this.buildGiftStagingMeta(item),
      })),
    };
  }

  private buildRecurringSignal(
    agreements: RecurringAgreementRecord[],
    now: Date,
  ): AssistantPriorityCard | null {
    const flaggedAgreements = agreements.filter((agreement) => {
      const status = (agreement.status ?? '').trim().toLowerCase();
      if (status === 'delinquent') {
        return true;
      }

      const nextExpectedAt = this.parseDate(agreement.nextExpectedAt);
      if (!nextExpectedAt) {
        return false;
      }

      return nextExpectedAt.getTime() < this.startOfDay(now).getTime();
    });

    if (flaggedAgreements.length === 0) {
      return null;
    }

    return {
      id: 'recurring-supporters',
      signal: 'recurring_supporters_needing_attention',
      priority: 'medium',
      headline:
        flaggedAgreements.length === 1
          ? 'A recurring supporter needs attention.'
          : `${flaggedAgreements.length} recurring supporters need attention.`,
      detail:
        'A small number of recurring agreements are overdue or already marked delinquent and should be checked today.',
      count: flaggedAgreements.length,
      action: {
        kind: 'local_view',
        label: 'Open recurring agreements',
        view: 'agreements',
      },
      evidence: flaggedAgreements.slice(0, 3).map((agreement) => ({
        id: agreement.id,
        label: `Agreement ${agreement.id.slice(0, 8)}`,
        meta: this.buildRecurringAgreementMeta(agreement, now),
      })),
    };
  }

  private buildTaskSignal(tasks: TaskRecord[], now: Date): AssistantPriorityCard | null {
    const startOfToday = this.startOfDay(now);
    const dueTasks = tasks.filter((task) => {
      const status = (task.status ?? '').trim().toLowerCase();
      if (CLOSED_TASK_STATUSES.has(status)) {
        return false;
      }

      const dueAt = this.parseDate(task.dueAt);
      if (!dueAt) {
        return false;
      }

      return dueAt.getTime() <= this.endOfDay(now).getTime();
    });

    if (dueTasks.length === 0) {
      return null;
    }

    const overdueCount = dueTasks.filter((task) => {
      const dueAt = this.parseDate(task.dueAt);
      if (!dueAt) {
        return false;
      }

      return dueAt.getTime() < startOfToday.getTime();
    }).length;

    return {
      id: 'due-tasks',
      signal: 'due_tasks',
      priority: overdueCount > 0 ? 'medium' : 'low',
      headline:
        overdueCount > 0
          ? `Today's stewardship tasks include ${overdueCount} overdue donor follow-ups.`
          : `You have ${dueTasks.length} stewardship task${dueTasks.length === 1 ? '' : 's'} due today.`,
      detail:
        overdueCount > 0
          ? `${dueTasks.length} open tasks are due today or earlier, so the task list should be checked before new work stacks up.`
          : 'Your task list has items due today that should be cleared alongside the fundraising queue.',
      count: dueTasks.length,
      action: {
        kind: 'external_url',
        label: 'Open tasks',
        url: '/tasks',
      },
      evidence: dueTasks.slice(0, 3).map((task) => ({
        id: task.id,
        label: task.title ?? 'Untitled task',
        meta: this.buildTaskMeta(task, now),
      })),
    };
  }

  private buildSummary(priorities: AssistantPriorityCard[]): string {
    if (priorities.length === 0) {
      return 'Your queue looks clear this morning. There are no urgent fundraising priorities surfaced from the current data.';
    }

    const topPriority = priorities[0];
    if (priorities.length === 1) {
      return topPriority.headline;
    }

    const remainingHeadlines = priorities
      .slice(1, 3)
      .map((priority) => priority.headline.replace(/\.$/, '').toLowerCase());

    if (remainingHeadlines.length === 1) {
      return `${topPriority.headline} Also, ${remainingHeadlines[0]}.`;
    }

    return `${topPriority.headline} Also, ${remainingHeadlines[0]}, and ${remainingHeadlines[1]}.`;
  }

  private toAppealRecord(entry: unknown): AppealRecord | null {
    if (!this.isPlainObject(entry) || typeof entry.id !== 'string') {
      return null;
    }

    const raisedAmount = this.isPlainObject(entry.raisedAmount) ? entry.raisedAmount : null;

    return {
      id: entry.id,
      name: typeof entry.name === 'string' ? entry.name : undefined,
      startDate: typeof entry.startDate === 'string' ? entry.startDate : null,
      giftCount: this.toNumber(entry.giftCount),
      donorCount: this.toNumber(entry.donorCount),
      raisedAmountValue: raisedAmount ? this.toNumber(raisedAmount.value) : null,
      lastGiftAt: typeof entry.lastGiftAt === 'string' ? entry.lastGiftAt : null,
    };
  }

  private toGiftBatchRecord(entry: unknown): GiftBatchRecord | null {
    if (!this.isPlainObject(entry) || typeof entry.id !== 'string') {
      return null;
    }

    return {
      id: entry.id,
      name: typeof entry.name === 'string' ? entry.name : undefined,
      status: typeof entry.status === 'string' ? entry.status : null,
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : null,
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
      totalCount: this.toNumber(entry.totalCount),
    };
  }

  private toRecurringAgreementRecord(entry: unknown): RecurringAgreementRecord | null {
    if (!this.isPlainObject(entry) || typeof entry.id !== 'string') {
      return null;
    }

    return {
      id: entry.id,
      status: typeof entry.status === 'string' ? entry.status : undefined,
      nextExpectedAt:
        typeof entry.nextExpectedAt === 'string' ? entry.nextExpectedAt : undefined,
      contactId: typeof entry.contactId === 'string' ? entry.contactId : undefined,
    };
  }

  private toOpportunityRecord(entry: unknown): OpportunityRecord | null {
    if (!this.isPlainObject(entry) || typeof entry.id !== 'string') {
      return null;
    }

    return {
      id: entry.id,
      name: typeof entry.name === 'string' ? entry.name : undefined,
      stage: typeof entry.stage === 'string' ? entry.stage : undefined,
      closeDate: typeof entry.closeDate === 'string' ? entry.closeDate : undefined,
      opportunityType:
        typeof entry.opportunityType === 'string' ? entry.opportunityType : undefined,
      companyName:
        typeof entry.companyName === 'string' ? entry.companyName : undefined,
    };
  }

  private toTaskRecord(entry: unknown): TaskRecord | null {
    if (!this.isPlainObject(entry) || typeof entry.id !== 'string') {
      return null;
    }

    return {
      id: entry.id,
      title: typeof entry.title === 'string' ? entry.title : undefined,
      dueAt: typeof entry.dueAt === 'string' ? entry.dueAt : null,
      status: typeof entry.status === 'string' ? entry.status : null,
    };
  }

  private hasAppealActivity(appeal: AppealRecord, now: Date): boolean {
    if ((appeal.giftCount ?? 0) > 0 || (appeal.donorCount ?? 0) > 0) {
      return true;
    }

    if ((appeal.raisedAmountValue ?? 0) > 0) {
      return true;
    }

    const lastGiftAt = this.parseDate(appeal.lastGiftAt);
    if (!lastGiftAt) {
      return false;
    }

    const daysSinceGift = this.diffInDays(lastGiftAt, now);
    return daysSinceGift >= 0 && daysSinceGift < RECENT_WINDOW_DAYS;
  }

  private buildAppealMeta(appeal: AppealRecord): string {
    const parts: string[] = [];
    if (appeal.startDate) {
      parts.push(`Started ${appeal.startDate}`);
    }
    if ((appeal.giftCount ?? 0) > 0) {
      parts.push(`${appeal.giftCount} gifts`);
    }
    if ((appeal.donorCount ?? 0) > 0) {
      parts.push(`${appeal.donorCount} donors`);
    }
    return parts.join(' · ');
  }

  private buildGiftBatchMeta(batch: GiftBatchRecord, now: Date): string {
    const parts: string[] = [];
    if (batch.status) {
      parts.push(batch.status);
    }
    if (batch.createdAt) {
      parts.push(`Created ${this.formatRelativeDate(batch.createdAt, now)}`);
    }
    if ((batch.totalCount ?? 0) > 0) {
      parts.push(`${batch.totalCount} records`);
    }
    return parts.join(' · ');
  }

  private buildOpportunityMeta(opportunity: OpportunityRecord): string {
    const parts: string[] = [];
    if (opportunity.companyName) {
      parts.push(opportunity.companyName);
    }
    if (opportunity.stage) {
      parts.push(opportunity.stage);
    }
    if (opportunity.closeDate) {
      parts.push(`Due ${opportunity.closeDate}`);
    }
    return parts.join(' · ');
  }

  private buildGiftStagingLabel(item: GiftStagingListItem): string {
    const donorName = [item.donorFirstName, item.donorLastName]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .join(' ');

    return donorName.length > 0 ? donorName : `Gift ${item.id.slice(0, 8)}`;
  }

  private buildGiftStagingMeta(item: GiftStagingListItem): string {
    const parts: string[] = [];
    const amount = typeof item.amountMicros === 'number' ? item.amountMicros / 1_000_000 : null;
    const currency = item.currencyCode ?? 'GBP';
    if (amount !== null) {
      parts.push(`${currency} ${amount.toFixed(2)}`);
    }
    if (item.giftDate) {
      parts.push(item.giftDate);
    }
    if (item.processingStatus) {
      parts.push(item.processingStatus);
    }
    return parts.join(' · ');
  }

  private buildRecurringAgreementMeta(
    agreement: RecurringAgreementRecord,
    now: Date,
  ): string {
    const parts: string[] = [];
    if (agreement.status) {
      parts.push(agreement.status);
    }
    if (agreement.nextExpectedAt) {
      parts.push(`Expected ${this.formatRelativeDate(agreement.nextExpectedAt, now)}`);
    }
    return parts.join(' · ');
  }

  private buildTaskMeta(task: TaskRecord, now: Date): string {
    const parts: string[] = [];
    if (task.dueAt) {
      parts.push(`Due ${this.formatRelativeDate(task.dueAt, now)}`);
    }
    if (task.status) {
      parts.push(task.status);
    }
    return parts.join(' · ');
  }

  private parseDate(value: string | null | undefined): Date | null {
    if (typeof value !== 'string' || value.trim().length === 0) {
      return null;
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private toDateKey(value: string | Date | null | undefined): string | null {
    const parsed =
      value instanceof Date
        ? new Date(value.getTime())
        : this.parseDate(value ?? undefined);
    if (!parsed) {
      return null;
    }

    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  private startOfDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }

  private endOfDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999);
  }

  private diffInDays(candidate: Date, now: Date): number {
    return Math.floor((this.startOfDay(now).getTime() - this.startOfDay(candidate).getTime()) / 86_400_000);
  }

  private formatRelativeDate(value: string | null | undefined, now: Date): string {
    const parsed = this.parseDate(value);
    if (!parsed) {
      return 'recently';
    }

    const diff = this.diffInDays(parsed, now);
    if (diff <= 0) {
      return 'today';
    }
    if (diff === 1) {
      return 'yesterday';
    }
    if (diff === 2) {
      return 'over the weekend';
    }
    return parsed.toISOString().slice(0, 10);
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number.parseFloat(value);
      return Number.isNaN(parsed) ? null : parsed;
    }

    return null;
  }

  private isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
