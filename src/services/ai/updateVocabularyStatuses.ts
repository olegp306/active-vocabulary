import type { EnrichmentLifecycleStatus, ImageLifecycleStatus } from '@/src/domain/vocabularyItem';

export function describeEnrichmentStatus(status: EnrichmentLifecycleStatus): string {
  switch (status) {
    case 'idle':
      return 'Not enriched';
    case 'pending':
      return 'Enriching…';
    case 'success':
      return 'Enrichment ready';
    case 'partial':
      return 'Enrichment partial';
    case 'failed':
      return 'Enrichment failed';
    default:
      return '';
  }
}

export function describeImageStatus(status: ImageLifecycleStatus): string {
  switch (status) {
    case 'idle':
      return 'No AI images';
    case 'pending':
      return 'Generating images…';
    case 'success':
      return 'Images ready';
    case 'partial':
      return 'Some images missing';
    case 'failed':
      return 'Image generation failed';
    default:
      return '';
  }
}
