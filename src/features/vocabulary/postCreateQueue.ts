import { runPostCreatePipeline } from '@/src/services/vocabularyPostCreatePipeline';
import { getAllVocabulary } from '@/src/storage/vocabularyRepository';

const queue: string[] = [];
const queued = new Set<string>();
let processing = false;

/**
 * Enqueues post-create work (enrichment + images). Runs jobs one at a time; de-duplicates ids.
 */
export function enqueuePostCreateForItems(itemIds: readonly string[]): void {
  for (const id of itemIds) {
    if (queued.has(id)) continue;
    queued.add(id);
    queue.push(id);
  }
  void drain();
}

async function drain(): Promise<void> {
  if (processing) return;
  processing = true;
  try {
    while (queue.length > 0) {
      const id = queue.shift()!;
      queued.delete(id);
      try {
        await runPostCreatePipeline(id);
      } catch {
        // Continue with remaining jobs
      }
    }
  } finally {
    processing = false;
  }
}

/** Resume jobs that were interrupted (e.g. app killed mid-pipeline). */
export async function resumePendingPostCreateJobs(): Promise<void> {
  const all = await getAllVocabulary();
  const ids = all
    .filter((i) => i.enrichmentStatus === 'pending' || i.imageStatus === 'pending')
    .map((i) => i.id);
  enqueuePostCreateForItems(ids);
}
